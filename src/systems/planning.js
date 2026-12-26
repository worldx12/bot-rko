'use strict';
const config = require('../config/config');
const db = require('../database/db');
const { lireDate, champsDate, ts } = require('../utils/time');
const { Erreur, embed, bouton, ligne, liste, modal } = require('../utils/ui');
const { salon } = require('./logs');

const evenement = (id) => {
  const e = db.get('SELECT * FROM evenements WHERE id = ?', Number(id));
  if (!e) throw new Erreur('Événement introuvable.');
  return e;
};
const participants = (id) => db.all('SELECT user_id FROM participants WHERE evenement_id = ?', id).map((r) => r.user_id);
const aVenir = () => db.all('SELECT * FROM evenements WHERE debut > ? ORDER BY debut LIMIT 25', Date.now() - 2 * 3_600_000);
const passes = (debut) => config.rappelsMinutes.filter((m) => debut - m * 60_000 <= Date.now());

const formulaire = (id, e) => {
  const d = e?.debut ? champsDate(e.debut) : {};
  return modal(id, e ? 'Modifier l’événement' : 'Nouvel événement', [
    ['nom', 'Nom', { valeur: e?.nom }],
    ['description', 'Description', { long: true, valeur: e?.description }],
    ['date', 'Date (JJ/MM/AAAA)', { valeur: d.date, aide: '15/01/2027', max: 10 }],
    ['heure', 'Heure (HH:MM)', { valeur: d.heure, aide: '20:30', max: 5 }],
    ['max', 'Nombre maximum de participants', { valeur: String(e?.max || 12), max: 3 }],
  ]);
};
function valider(c) {
  const debut = lireDate(c.date, c.heure);
  if (debut <= Date.now()) throw new Erreur('La date doit être dans le futur.');
  const max = Number(c.max);
  if (!Number.isInteger(max) || max < 1 || max > 100) throw new Erreur('Le maximum doit être un nombre entre 1 et 100.');
  return { nom: c.nom.trim(), description: c.description.trim(), debut, max };
}

function carte(e) {
  const p = participants(e.id);
  return {
    embeds: [embed(`${config.typesEvenement[e.type]} ・ ${e.nom}`, e.description).addFields(
      { name: '📅 Date', value: `${ts(e.debut)} (${ts(e.debut, 'R')})` },
      { name: '🎯 Responsable', value: `<@${e.responsable_id}>`, inline: true },
      { name: `👥 Participants ${p.length}/${e.max}`, value: p.slice(0, 40).map((u) => `<@${u}>`).join(', ') || '—' },
      { name: 'Identifiant', value: `#${e.id}`, inline: true })],
    components: [ligne(bouton(`plan:rejoindre:${e.id}`, 'Participer', 'vert', '✅'), bouton(`plan:quitter:${e.id}`, 'Quitter', 'gris', '🚪'))],
  };
}
const message = async (guild, e) => guild.channels.cache.get(e.salon_id)?.messages.fetch(e.message_id).catch(() => null);
const rafraichir = async (guild, id) => { const e = evenement(id); await (await message(guild, e))?.edit(carte(e)).catch(() => {}); };

async function creer(guild, champs, type, responsableId) {
  if (!config.typesEvenement[type]) throw new Erreur('Type inconnu.');
  const v = valider(champs);
  const c = salon(guild, 'planning');
  if (!c) throw new Erreur('Salon planning non configuré : lance `/setup`.');
  const id = db.insert('INSERT INTO evenements(nom, description, debut, type, max, responsable_id, rappels) VALUES(?,?,?,?,?,?,?)',
    v.nom, v.description, v.debut, type, v.max, responsableId, JSON.stringify(passes(v.debut)));
  try {
    const msg = await c.send(carte(evenement(id)));
    db.run('UPDATE evenements SET salon_id = ?, message_id = ? WHERE id = ?', c.id, msg.id, id);
  } catch (err) { db.run('DELETE FROM evenements WHERE id = ?', id); throw err; }
  return evenement(id);
}

async function modifier(guild, id, champs, type, responsableId) {
  const e = evenement(id);
  const v = valider(champs);
  if (v.max < participants(e.id).length) throw new Erreur('Il y a déjà plus de participants que ce maximum.');
  db.run('UPDATE evenements SET nom=?, description=?, debut=?, max=?, type=?, responsable_id=?, rappels=? WHERE id=?',
    v.nom, v.description, v.debut, v.max, type || e.type, responsableId || e.responsable_id,
    v.debut === e.debut ? e.rappels : JSON.stringify(passes(v.debut)), e.id);
  await rafraichir(guild, e.id);
  return evenement(e.id);
}

async function supprimer(guild, id) {
  const e = evenement(id);
  const msg = await message(guild, e);
  db.run('DELETE FROM evenements WHERE id = ?', e.id);
  await msg?.edit({ embeds: [embed(`🚫 Annulé ・ ${e.nom}`, 'Cet événement a été supprimé.', config.couleurs.erreur)], components: [] }).catch(() => {});
  return e;
}

function rejoindre(id, userId) {
  const e = evenement(id);
  if (e.debut <= Date.now()) throw new Erreur('Cet événement a déjà commencé.');
  const p = participants(e.id);
  if (p.includes(userId)) throw new Erreur('Tu participes déjà.');
  if (p.length >= e.max) throw new Erreur('L’événement est complet.');
  db.run('INSERT INTO participants(evenement_id, user_id) VALUES(?, ?)', e.id, userId);
}
function quitter(id, userId) {
  evenement(id);
  if (!db.run('DELETE FROM participants WHERE evenement_id = ? AND user_id = ?', Number(id), userId).changes) throw new Erreur('Tu ne participes pas à cet événement.');
}

async function rappels(guild) {
  for (const e of db.all('SELECT * FROM evenements WHERE debut > ?', Date.now())) {
    const faits = JSON.parse(e.rappels);
    if (!passes(e.debut).some((m) => !faits.includes(m))) continue;
    const c = guild.channels.cache.get(e.salon_id);
    if (!c) continue;
    const ids = [...new Set([e.responsable_id, ...participants(e.id)])].slice(0, 90);
    await c.send({ content: ids.map((u) => `<@${u}>`).join(' '), allowedMentions: { users: ids },
      embeds: [embed(`⏰ Rappel ・ ${e.nom}`, `Début ${ts(e.debut, 'R')} (${ts(e.debut)}).`, config.couleurs.alerte)] });
    db.run('UPDATE evenements SET rappels = ? WHERE id = ?', JSON.stringify(passes(e.debut)), e.id);
  }
}
const vueListe = (titre = '📅 PLANNING DE LA TEAM', jours) => embed(titre, liste(
  aVenir().filter((e) => !jours || e.debut < Date.now() + jours * 86_400_000).map((e) =>
    `${ts(e.debut, 'f')} — **#${e.id} ${e.nom}** · ${config.typesEvenement[e.type]} · ${participants(e.id).length}/${e.max}`), '*Aucun événement prévu.*'));

module.exports = { evenement, participants, aVenir, formulaire, valider, carte, creer, modifier, supprimer, rejoindre, quitter, rafraichir, rappels, vueListe };
