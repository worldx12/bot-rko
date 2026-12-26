'use strict';
const { randomInt } = require('node:crypto');
const config = require('../config/config');
const db = require('../database/db');
const { roleId } = require('../utils/permissions');
const { ts } = require('../utils/time');
const { Erreur, embed, bouton, ligne, couper, liste, modal } = require('../utils/ui');
const { salon, log } = require('./logs');

// ---------- Sondages et suggestions ----------
function carteSondage(id) {
  const s = db.get('SELECT * FROM sondages WHERE id = ?', Number(id));
  if (!s) throw new Erreur('Sondage introuvable.');
  const options = JSON.parse(s.options);
  const votes = db.all('SELECT choix, COUNT(*) n FROM votes WHERE sondage_id = ? GROUP BY choix', s.id);
  const total = votes.reduce((a, v) => a + v.n, 0);
  const lignes = options.map((o, i) => {
    const n = votes.find((v) => v.choix === i)?.n || 0;
    const p = total ? Math.round((n / total) * 100) : 0;
    return `**${o}**\n\`${'█'.repeat(Math.round(p / 10)).padEnd(10, '░')}\` ${p}% (${n})`;
  });
  const titre = s.type === 'suggestion' ? '💡 SUGGESTION' : '📊 SONDAGE';
  return {
    embeds: [embed(titre, `${s.question}\n\n${lignes.join('\n')}\n\nProposé par <@${s.auteur_id}>`)],
    components: [ligne(...options.map((o, i) => bouton(`vote:v:${s.id}:${i}`, couper(o, 80), 'bleu')))],
  };
}
async function sondage(channel, type, question, options, auteur) {
  const id = db.insert('INSERT INTO sondages(type, question, options, auteur_id) VALUES(?,?,?,?)', type, question, JSON.stringify(options), auteur);
  return channel.send(carteSondage(id));
}
const voter = (id, userId, choix) => {
  carteSondage(id);
  db.run('INSERT INTO votes(sondage_id, user_id, choix) VALUES(?,?,?) ON CONFLICT(sondage_id, user_id) DO UPDATE SET choix = excluded.choix', Number(id), userId, Number(choix));
  return carteSondage(id);
};

// ---------- Giveaways ----------
const giveaway = (id) => {
  const g = db.get('SELECT * FROM giveaways WHERE id = ?', Number(id));
  if (!g) throw new Erreur('Giveaway introuvable.');
  return g;
};
const entrees = (id) => db.all('SELECT user_id FROM giveaway_entrees WHERE giveaway_id = ?', id).map((r) => r.user_id);
const carteGiveaway = (g) => ({
  embeds: [embed(`🎁 GIVEAWAY #${g.id}`, `**${g.lot}**\n\n🏆 Gagnant(s) : ${g.gagnants}\n⏳ Fin : ${ts(g.fin, 'R')}\n👥 Participants : ${entrees(g.id).length}`)],
  components: [ligne(bouton(`give:entrer:${g.id}`, 'Participer', 'vert', '🎉'))],
});
async function creerGiveaway(channel, lot, gagnants, minutes, auteur) {
  const id = db.insert('INSERT INTO giveaways(lot, gagnants, fin, auteur_id, salon_id) VALUES(?,?,?,?,?)', lot, gagnants, Date.now() + minutes * 60_000, auteur, channel.id);
  const msg = await channel.send(carteGiveaway(giveaway(id)));
  db.run('UPDATE giveaways SET message_id = ? WHERE id = ?', msg.id, id);
  return id;
}
function entrer(id, userId) {
  const g = giveaway(id);
  if (g.termine || g.fin <= Date.now()) throw new Erreur('Ce giveaway est terminé.');
  if (!db.run('INSERT OR IGNORE INTO giveaway_entrees(giveaway_id, user_id) VALUES(?,?)', g.id, userId).changes) throw new Erreur('Tu participes déjà.');
  return g;
}
function tirer(ids, n) {
  const l = [...ids], out = [];
  while (l.length && out.length < n) out.push(l.splice(randomInt(l.length), 1)[0]);
  return out;
}
async function terminer(guild, id, relance = false) {
  const g = giveaway(id);
  if (g.termine && !relance) throw new Erreur('Giveaway déjà terminé.');
  if (!g.termine && relance) throw new Erreur('Ce giveaway n’est pas encore terminé.');
  db.run('UPDATE giveaways SET termine = 1 WHERE id = ?', g.id);
  const gagnants = tirer(entrees(g.id).filter((u) => guild.members.cache.has(u)), g.gagnants);
  const texte = gagnants.length ? `🎉 Félicitations ${gagnants.map((u) => `<@${u}>`).join(', ')} !` : 'Aucun participant.';
  const c = guild.channels.cache.get(g.salon_id);
  const msg = await c?.messages.fetch(g.message_id).catch(() => null);
  await msg?.edit({ embeds: [embed(`🎁 GIVEAWAY #${g.id} — terminé`, `**${g.lot}**\n\n${texte}`)], components: [] });
  await c?.send({ content: `${texte} Lot : **${g.lot}**`, allowedMentions: { users: gagnants } });
}

// ---------- Recrutement / candidatures ----------
const ouvert = () => db.setting('recrutement', false);
function verifierCandidature(userId) {
  if (!ouvert()) throw new Erreur('Les recrutements sont actuellement fermés.');
  if (db.get("SELECT 1 FROM candidatures WHERE user_id = ? AND statut = 'attente'", userId)) throw new Erreur('Ta candidature est déjà en cours d’examen.');
  const d = db.get('SELECT cree FROM candidatures WHERE user_id = ? ORDER BY cree DESC', userId);
  if (d && Date.now() - d.cree < 7 * 86_400_000) throw new Erreur('Tu pourras repostuler 7 jours après ta dernière candidature.');
}
const formulaireCandidature = () => modal('cand:envoyer', 'Candidature', [
  ['pseudo', 'Pseudo Fortnite'], ['age', 'Âge', { max: 2 }], ['rank', 'Rang et expérience', { long: true, max: 500 }],
  ['dispo', 'Disponibilités', { max: 200 }], ['motivation', 'Pourquoi nous rejoindre ?', { long: true }],
]);
const carteCandidature = (id) => {
  const c = db.get('SELECT * FROM candidatures WHERE id = ?', Number(id));
  if (!c) throw new Erreur('Candidature introuvable.');
  const r = JSON.parse(c.reponses);
  const etat = { attente: '⏳ En attente', acceptee: '✅ Acceptée', refusee: '❌ Refusée' }[c.statut];
  return {
    embeds: [embed(`📩 CANDIDATURE #${c.id}`, `<@${c.user_id}> — ${etat}${c.traite_par ? ` par <@${c.traite_par}>` : ''}`)
      .addFields(Object.entries(r).map(([name, value]) => ({ name, value: couper(value, 1000) })))],
    components: c.statut === 'attente' ? [ligne(bouton(`cand:ok:${c.id}`, 'Accepter', 'vert'), bouton(`cand:non:${c.id}`, 'Refuser', 'rouge'))] : [],
  };
};
async function candidater(guild, userId, reponses) {
  verifierCandidature(userId);
  const c = salon(guild, 'staff');
  if (!c) throw new Erreur('Salon staff non configuré : lance `/setup`.');
  const id = db.insert('INSERT INTO candidatures(user_id, reponses, cree) VALUES(?,?,?)', userId, JSON.stringify(reponses), Date.now());
  await c.send(carteCandidature(id));
}
async function traiter(guild, id, accepte, par) {
  if (!db.run("UPDATE candidatures SET statut = ?, traite_par = ? WHERE id = ? AND statut = 'attente'", accepte ? 'acceptee' : 'refusee', par, Number(id)).changes)
    throw new Erreur('Candidature déjà traitée.');
  const { user_id: u } = db.get('SELECT user_id FROM candidatures WHERE id = ?', Number(id));
  const m = await guild.members.fetch(u).catch(() => null);
  if (accepte && m && roleId('recrue')) await m.roles.add(roleId('recrue'));
  await m?.send({ embeds: [embed('📩 Ta candidature', accepte ? `Bienvenue chez **${config.teamName}** ! Tu es maintenant Recrue.` : 'Ta candidature n’a pas été retenue cette fois. Merci à toi !')] }).catch(() => {});
  await log(guild, 'Recrutement', `Candidature #${id} de <@${u}> ${accepte ? 'acceptée' : 'refusée'} par <@${par}>.`);
}
const enAttente = () => embed('📩 CANDIDATURES EN ATTENTE', `Recrutements : **${ouvert() ? 'ouverts 🟢' : 'fermés 🔴'}**\n\n` + liste(
  db.all("SELECT * FROM candidatures WHERE statut = 'attente' ORDER BY id").map((c) => `#${c.id} — <@${c.user_id}> · ${ts(c.cree, 'R')}`), '*Aucune.*'));

module.exports = { sondage, voter, carteSondage, giveaway, creerGiveaway, carteGiveaway, entrer, terminer, tirer, ouvert, verifierCandidature, formulaireCandidature, candidater, traiter, carteCandidature, enAttente };
