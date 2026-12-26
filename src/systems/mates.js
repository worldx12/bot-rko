'use strict';
const config = require('../config/config');
const db = require('../database/db');
const { Erreur, embed, bouton, ligne, liste } = require('../utils/ui');
const ranks = require('./ranks');
const { salon } = require('./logs');

const OBJECTIFS = { fun: '🎉 Fun', ranked: '📈 Ranked', competitif: '🏆 Compétitif' };
const profil = (u) => db.get('SELECT * FROM profils WHERE user_id = ?', u);
const actives = () => db.all('SELECT r.*, p.pseudo, p.rank, p.mode, p.niveau, p.objectif, p.dispo, p.micro FROM recherches r JOIN profils p ON p.user_id = r.user_id WHERE r.expire > ?', Date.now());

const score = (a, b) => {
  const na = ranks.niveau(a.rank), nb = ranks.niveau(b.rank);
  return (na < 0 || nb < 0 ? 0 : 10 - 2 * Math.abs(na - nb)) + (a.objectif === b.objectif ? 5 : 0)
    + (a.mode && b.mode && a.mode.toLowerCase() === b.mode.toLowerCase() ? 3 : 0) + (a.micro === b.micro ? 1 : 0);
};
// Recherches actives, les plus proches du joueur en premier
function chercher(userId, { rank, objectif } = {}) {
  const moi = profil(userId);
  return actives().filter((r) => r.user_id !== userId && (!rank || r.rank === rank) && (!objectif || r.objectif === objectif))
    .sort((a, b) => (moi ? score(moi, b) - score(moi, a) : 0));
}
const resume = (r) => `<@${r.user_id}> — ${ranks.rank(r.rank)?.nom || 'Non classé'} · ${OBJECTIFS[r.objectif] || '—'} · ${r.mode || '—'} · ${r.micro ? '🎙️' : '🔇'}`;
const vue = (titre, rs) => embed(titre, liste(rs.map(resume), '*Aucun joueur disponible pour le moment.*'));

const fiche = (p, userId) => embed('🎮 PROFIL JOUEUR', `<@${userId}>`).addFields(
  [['Pseudo Fortnite', p.pseudo], ['Rang', ranks.rank(p.rank)?.nom], ['Mode préféré', p.mode], ['Niveau', p.niveau],
    ['Objectif', OBJECTIFS[p.objectif]], ['Disponibilités', p.dispo], ['Micro', p.micro == null ? null : p.micro ? 'Oui 🎙️' : 'Non 🔇']]
    .map(([name, v]) => ({ name, value: v || '—', inline: name !== 'Disponibilités' })));

async function cloturer(guild, userId) {
  const r = db.get('SELECT * FROM recherches WHERE user_id = ?', userId);
  if (!r) return false;
  db.run('DELETE FROM recherches WHERE user_id = ?', userId);
  const m = await guild.channels.cache.get(r.salon_id)?.messages.fetch(r.message_id).catch(() => null);
  await m?.edit({ embeds: [embed('⏹️ Recherche terminée', `<@${userId}> ne cherche plus de mates.`)], components: [] }).catch(() => {});
  return true;
}

async function publier(guild, userId, p) {
  db.run(`INSERT INTO profils(user_id, pseudo, rank, mode, niveau, objectif, dispo, micro) VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET pseudo=excluded.pseudo, rank=excluded.rank, mode=excluded.mode, niveau=excluded.niveau, objectif=excluded.objectif, dispo=excluded.dispo, micro=excluded.micro`,
  userId, p.pseudo, p.rank, p.mode, p.niveau, p.objectif, p.dispo, p.micro ? 1 : 0);
  const c = salon(guild, 'mates');
  if (!c) throw new Erreur('Salon recherche-mates non configuré : lance `/setup`.');
  await cloturer(guild, userId);
  const msg = await c.send({
    embeds: [fiche(profil(userId), userId).setTitle('🔎 RECHERCHE DE MATES')],
    components: [ligne(bouton(`mate:rejoindre:${userId}`, 'Rejoindre', 'vert', '🎮'), bouton(`mate:fin:${userId}`, 'Terminer', 'gris', '⏹️'))],
  });
  db.run('INSERT INTO recherches(user_id, salon_id, message_id, expire) VALUES(?,?,?,?)', userId, c.id, msg.id, Date.now() + config.mates.dureeAnnonceH * 3_600_000);
  return msg;
}

function rejoindre(authorId, userId) {
  if (authorId === userId) throw new Erreur('C’est ta propre annonce !');
  const r = db.get('SELECT * FROM recherches WHERE user_id = ? AND expire > ?', authorId, Date.now());
  if (!r) throw new Erreur('Cette recherche est terminée.');
  const l = JSON.parse(r.interesses);
  if (l.includes(userId)) throw new Erreur('Tu as déjà rejoint cette recherche.');
  db.run('UPDATE recherches SET interesses = ? WHERE user_id = ?', JSON.stringify([...l, userId]), authorId);
}

const delais = new Map();
function antiSpamInvitation(userId) {
  if (Date.now() - (delais.get(userId) || 0) < config.mates.delaiInvitationMs) throw new Erreur('Attends un peu avant d’envoyer une autre invitation.');
  delais.set(userId, Date.now());
}
module.exports = { OBJECTIFS, profil, chercher, score, vue, fiche, publier, cloturer, rejoindre, actives, antiSpamInvitation };
