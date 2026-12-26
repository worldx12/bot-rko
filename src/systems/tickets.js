'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { ChannelType, PermissionFlagsBits: P, AttachmentBuilder } = require('discord.js');
const config = require('../config/config');
const db = require('../database/db');
const { peut, rolesDuNiveau } = require('../utils/permissions');
const { Erreur, embed, bouton, ligne } = require('../utils/ui');
const { salon, log } = require('./logs');

const typeDe = (id) => config.ticketTypes.find((t) => t.id === id);
const enCreation = new Set();
const ACCES = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks];

function ticket(id, ouvert = true) {
  const t = db.get('SELECT * FROM tickets WHERE id = ?', Number(id));
  if (!t || (ouvert && t.statut !== 'ouvert')) throw new Erreur('Ce ticket est introuvable ou déjà fermé.');
  return t;
}

function verifierAbus(userId, guild) {
  const ouvert = db.get("SELECT * FROM tickets WHERE auteur_id = ? AND statut = 'ouvert'", userId);
  if (ouvert) {
    if (guild.channels.cache.has(ouvert.salon_id)) throw new Erreur(`Tu as déjà un ticket ouvert : <#${ouvert.salon_id}>`);
    db.run("UPDATE tickets SET statut = 'ferme', ferme = ? WHERE id = ?", Date.now(), ouvert.id);   // salon supprimé à la main
  }
  const jour = db.all('SELECT cree FROM tickets WHERE auteur_id = ? AND cree > ? ORDER BY cree DESC', userId, Date.now() - 86_400_000);
  if (jour.length >= config.tickets.maxParJour) throw new Erreur('Limite quotidienne de tickets atteinte.');
  if (jour[0] && Date.now() - jour[0].cree < config.tickets.delaiEntreTickets) throw new Erreur('Patiente quelques minutes avant d’ouvrir un nouveau ticket.');
}

async function ouvrir(guild, user, typeId) {
  const type = typeDe(typeId);
  if (!type) throw new Erreur('Raison inconnue.');
  if (enCreation.has(user.id)) throw new Erreur('Ton ticket est en cours de création.');
  enCreation.add(user.id);
  let id;
  try {
    verifierAbus(user.id, guild);
    id = db.insert('INSERT INTO tickets(auteur_id, type, cree) VALUES(?, ?, ?)', user.id, typeId, Date.now());
    const staff = rolesDuNiveau('staff').filter((r) => guild.roles.cache.has(r));
    const nom = `${type.emoji}・${typeId}-${String(id).padStart(4, '0')}`;
    const c = await guild.channels.create({
      name: nom, type: ChannelType.GuildText, parent: db.setting('salons', {}).cat_tickets,
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
        { id: user.id, allow: ACCES },
        { id: guild.members.me.id, allow: [...ACCES, P.ManageChannels] },
        ...staff.map((r) => ({ id: r, allow: ACCES })),
      ],
    });
    db.run('UPDATE tickets SET salon_id = ? WHERE id = ?', c.id, id);
    await c.send({
      content: `<@${user.id}>`, allowedMentions: { users: [user.id] },
      embeds: [embed(`${type.emoji} ${type.nom.toUpperCase()} — Ticket #${id}`, `Salut <@${user.id}> !\n${type.aide}\n\nUn membre du staff va te répondre.`)],
      components: [ligne(bouton(`ticket:fermer:${id}`, 'Fermer le ticket', 'rouge', '🔒'),
        bouton(`ticket:prendre:${id}`, 'Prendre en charge', 'vert', '🙋'), bouton(`ticket:ajouter:${id}`, 'Ajouter un membre', 'bleu', '➕'))],
    });
    await log(guild, 'Ticket ouvert', `#${id} (${type.nom}) par <@${user.id}> — <#${c.id}>`);
    return c;
  } catch (e) {
    if (id && !db.get('SELECT salon_id FROM tickets WHERE id = ?', id)?.salon_id) db.run('DELETE FROM tickets WHERE id = ?', id);
    throw e;
  } finally { enCreation.delete(user.id); }
}

const peutFermer = (member, t) => member.id === t.auteur_id || peut(member, 'staff');

function prendre(member, id) {
  if (!peut(member, 'staff')) throw new Erreur('Seul le staff peut prendre en charge un ticket.');
  ticket(id);
  if (!db.run('UPDATE tickets SET pris_par = ? WHERE id = ? AND pris_par IS NULL', member.id, Number(id)).changes)
    throw new Erreur(`Déjà pris en charge par <@${ticket(id).pris_par}>.`);
}

async function ajouter(member, id, cibleId) {
  if (!peut(member, 'staff')) throw new Erreur('Seul le staff peut ajouter un membre.');
  const c = member.guild.channels.cache.get(ticket(id).salon_id);
  if (!c) throw new Erreur('Salon du ticket introuvable.');
  await c.permissionOverwrites.edit(cibleId, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true });
  await c.send({ content: `➕ <@${cibleId}> a été ajouté au ticket par <@${member.id}>.`, allowedMentions: { users: [cibleId] } });
}

const html = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function transcrire(c, t) {
  const messages = [];
  let before;
  for (;;) {
    const lot = await c.messages.fetch({ limit: 100, before });
    messages.push(...lot.values());
    if (lot.size < 100 || messages.length >= 5000) break;
    before = lot.last().id;
  }
  const corps = messages.reverse().map((m) => {
    const extra = [...m.embeds.map((e) => `[Embed] ${e.title || ''} ${e.description || ''}`), ...[...m.attachments.values()].map((a) => `[Pièce jointe] ${a.name} ${a.url}`)];
    return `<div class="m"><b>${html(m.author.tag)}</b> <small>${new Date(m.createdTimestamp).toLocaleString('fr-FR', { timeZone: config.fuseau })}</small><p>${html([m.content, ...extra].filter(Boolean).join('\n'))}</p></div>`;
  }).join('\n');
  return `<!doctype html><meta charset="utf-8"><title>Ticket #${t.id}</title><style>body{background:#14121f;color:#eee;font:15px sans-serif;max-width:800px;margin:auto;padding:20px}.m{border-bottom:1px solid #332b55;padding:8px 0}p{white-space:pre-wrap;margin:4px 0}small{color:#999}</style><h1>Ticket #${t.id} — ${html(typeDe(t.type)?.nom || t.type)}</h1>\n${corps}`;
}

async function fermer(member, id) {
  const t = ticket(id);
  if (!peutFermer(member, t)) throw new Erreur('Tu ne peux pas fermer ce ticket.');
  if (!db.run("UPDATE tickets SET statut = 'ferme', ferme_par = ?, ferme = ? WHERE id = ? AND statut = 'ouvert'", member.id, Date.now(), t.id).changes)
    throw new Erreur('Fermeture déjà en cours.');
  const guild = member.guild;
  const c = guild.channels.cache.get(t.salon_id);
  if (!c) return;
  try {
    const contenu = await transcrire(c, t);
    const fichier = path.join(db.dossier, 'transcripts', `ticket-${t.id}.html`);
    fs.writeFileSync(fichier, contenu);
    db.run('UPDATE tickets SET transcription = ? WHERE id = ?', fichier, t.id);
    await salon(guild, 'logs')?.send({
      embeds: [embed(`🔒 Ticket #${t.id} fermé`, `**Raison :** ${typeDe(t.type)?.nom}\n**Auteur :** <@${t.auteur_id}>\n**Pris en charge :** ${t.pris_par ? `<@${t.pris_par}>` : '—'}\n**Fermé par :** <@${member.id}>`)],
      files: [new AttachmentBuilder(fichier)],
    });
  } catch (e) {   // on ne supprime jamais un salon sans transcription
    db.run("UPDATE tickets SET statut = 'ouvert', ferme_par = NULL, ferme = NULL WHERE id = ?", t.id);
    throw e;
  }
  db.run('INSERT INTO logs(type, texte, cree) VALUES(?, ?, ?)', 'Ticket fermé', `#${t.id} par <@${member.id}>`, Date.now());
  if (config.tickets.aLaFermeture === 'archiver') {
    await c.permissionOverwrites.edit(t.auteur_id, { ViewChannel: false });
    await c.setName(`🔒・ferme-${t.id}`);
    await c.send({ embeds: [embed('🔒 Ticket archivé')] });
  } else await c.delete(`Ticket #${t.id} fermé`);
}
module.exports = { ticket, ouvrir, prendre, ajouter, fermer, peutFermer, typeDe, verifierAbus };
