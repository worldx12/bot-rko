'use strict';
const config = require('../config/config');
const db = require('../database/db');
const { roleId } = require('../utils/permissions');
const { lireDate, ts } = require('../utils/time');
const { Erreur, embed, lien, ligne, modal, liste } = require('../utils/ui');

const annonce = (id) => {
  const a = db.get('SELECT * FROM annonces WHERE id = ?', Number(id));
  if (!a) throw new Erreur('Annonce introuvable.');
  return a;
};
const urlValide = (u) => {
  if (!u) return null;
  try { if (new URL(u).protocol === 'https:' && u.length <= 512) return u; } catch { /* invalide */ }
  throw new Erreur('Le lien doit être une adresse `https://` valide.');
};
const brouillon = (d) => db.insert('INSERT INTO annonces(type, auteur_id, salon_id, image, lien, bouton, mention, cree) VALUES(?,?,?,?,?,?,?,?)',
  d.type, d.auteur, d.salon, d.image || null, urlValide(d.lien), d.bouton || null, d.mention ? 1 : 0, Date.now());

const formulaire = (id, a = {}) => modal(`annonce:${a.message_id ? 'modifier' : 'nouveau'}:${id}`, a.message_id ? 'Modifier l’annonce' : 'Nouvelle annonce', [
  ['titre', 'Titre', { valeur: a.titre }],
  ['description', 'Description', { long: true, max: 3500, valeur: a.description }],
  ['date', 'Date (facultatif)', { requis: false, valeur: a.date, aide: 'JJ/MM/AAAA HH:MM ou texte libre' }],
]);

const formaterDate = (d) => {
  const [j, h] = d.trim().split(/\s+/);
  try { return ts(lireDate(j, h || '')); } catch { return d; }
};
function rendre(a, nomImage) {
  const t = config.typesAnnonce[a.type];
  const e = embed(`${t.titre} ・ ${a.titre}`, `${a.description}\n\n— *L’équipe ${config.teamName}*`, t.couleur);
  if (a.date) e.addFields({ name: '📅 Date', value: formaterDate(a.date) });
  if (nomImage) e.setImage(`attachment://${nomImage}`);
  return { embeds: [e], components: a.lien ? [ligne(lien(a.lien, a.bouton || 'En savoir plus'))] : [] };
}

async function publier(guild, id, champs) {
  const a = { ...annonce(id), ...champs };
  if (a.message_id) throw new Erreur('Annonce déjà publiée.');
  const c = guild.channels.cache.get(a.salon_id);
  if (!c) throw new Erreur('Salon introuvable.');
  const nom = a.image ? `annonce-${a.id}.${(/\.(png|jpe?g|gif|webp)(\?|$)/i.exec(a.image)?.[1] || 'png').toLowerCase()}` : null;
  const role = a.mention ? roleId('annonces') : null;
  const msg = await c.send({
    ...rendre(a, nom), files: nom ? [{ attachment: a.image, name: nom }] : [],
    content: role ? `<@&${role}>` : undefined, allowedMentions: { roles: role ? [role] : [] },
  });
  db.run('UPDATE annonces SET titre=?, description=?, date=?, image=?, message_id=? WHERE id=?', a.titre, a.description, a.date || null, nom, msg.id, a.id);
  return msg;
}

async function modifier(guild, id, champs) {
  const a = { ...annonce(id), ...champs };
  const msg = await guild.channels.cache.get(a.salon_id)?.messages.fetch(a.message_id).catch(() => null);
  if (!msg) throw new Erreur('Le message de cette annonce n’existe plus.');
  await msg.edit(rendre(a, a.image));
  db.run('UPDATE annonces SET titre=?, description=?, date=? WHERE id=?', a.titre, a.description, a.date || null, a.id);
  return msg;
}
const recentes = () => db.all('SELECT * FROM annonces WHERE message_id IS NOT NULL ORDER BY id DESC LIMIT 25');
const vueListe = (guild) => embed('📢 DERNIÈRES ANNONCES', liste(recentes().map((a) =>
  `**#${a.id}** [${a.titre}](https://discord.com/channels/${guild.id}/${a.salon_id}/${a.message_id}) · ${ts(a.cree, 'd')}`), '*Aucune annonce.*'));
module.exports = { annonce, brouillon, formulaire, publier, modifier, recentes, vueListe, urlValide, rendre };
