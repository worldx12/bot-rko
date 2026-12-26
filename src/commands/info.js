'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ranks = require('../systems/ranks');
const stats = require('../systems/stats');
const db = require('../database/db');
const { exiger } = require('../utils/permissions');
const { ts } = require('../utils/time');
const { embed, prive, liste } = require('../utils/ui');

const simple = (nom, desc) => new SlashCommandBuilder().setName(nom).setDescription(desc);
const avecMembre = (nom, desc) => simple(nom, desc).addUserOption((o) => o.setName('membre').setDescription('Membre'));
const vueLogs = () => embed('📋 DERNIERS LOGS', liste(db.all('SELECT * FROM logs ORDER BY id DESC LIMIT 20').map((l) => `${ts(l.cree, 'R')} **${l.type}** — ${l.texte}`), '*Aucun log.*'));

module.exports = [{
  data: simple('help', 'Toutes les commandes'),
  async execute(i) {
    const lignes = [...i.client.commandes.values()].map((c) => {
      const j = c.data.toJSON();
      const sous = (j.options || []).filter((o) => o.type === 1).map((o) => `\`${o.name}\``);
      return `**/${j.name}** — ${j.description}${sous.length ? `\n└ ${sous.join(' ')}` : ''}`;
    });
    await i.reply(prive(embed('📖 AIDE', liste(lignes))));
  },
}, {
  data: avecMembre('profil', 'Afficher un profil'),
  execute: (i) => i.reply({ embeds: [stats.profil(i.options.getMember('membre') || i.member)] }),
}, {
  data: simple('stats', 'Statistiques du serveur'),
  execute: (i) => i.reply({ embeds: [stats.serveur(i.guild)] }),
}, {
  data: simple('leaderboard', 'Classement des joueurs'),
  execute: (i) => i.reply({ embeds: [ranks.classement(i.guild)] }),
}, {
  data: avecMembre('userinfo', 'Consulter un membre'),
  async execute(i) {
    const u = i.options.getUser('membre') || i.user;
    const m = i.options.getMember('membre') || (u.id === i.user.id ? i.member : null);
    const e = embed(`🔍 ${u.username}`, `<@${u.id}>`).setThumbnail(u.displayAvatarURL({ size: 256 })).addFields(
      { name: 'Identifiant', value: u.id, inline: true }, { name: 'Compte créé', value: ts(u.createdTimestamp, 'D'), inline: true });
    if (m) e.addFields({ name: 'Arrivé', value: ts(m.joinedTimestamp, 'D'), inline: true },
      { name: 'Rôles', value: liste([m.roles.cache.filter((r) => r.id !== i.guild.id).map((r) => `<@&${r.id}>`).join(' ').slice(0, 1000)].filter(Boolean), '—') });
    await i.reply(prive(e));
  },
}, {
  data: simple('serverinfo', 'Informations du serveur'),
  async execute(i) {
    const g = i.guild;
    const e = embed(`🏰 ${g.name}`).addFields(
      { name: 'Propriétaire', value: `<@${g.ownerId}>`, inline: true }, { name: 'Membres', value: String(g.memberCount), inline: true },
      { name: 'Créé', value: ts(g.createdTimestamp, 'D'), inline: true }, { name: 'Salons', value: String(g.channels.cache.size), inline: true },
      { name: 'Rôles', value: String(g.roles.cache.size), inline: true }, { name: 'Boosts', value: String(g.premiumSubscriptionCount || 0), inline: true });
    if (g.iconURL()) e.setThumbnail(g.iconURL());
    await i.reply({ embeds: [e] });
  },
}, {
  data: avecMembre('avatar', 'Afficher un avatar'),
  async execute(i) {
    const u = i.options.getUser('membre') || i.user;
    await i.reply({ embeds: [embed(`🖼️ ${u.username}`).setImage(u.displayAvatarURL({ size: 1024 }))] });
  },
}, {
  vueLogs,
  data: simple('logs', 'Consulter les logs'),
  async execute(i) { exiger(i, 'mod'); await i.reply(prive(vueLogs())); },
}];
