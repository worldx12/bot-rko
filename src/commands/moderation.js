'use strict';
const { SlashCommandBuilder } = require('discord.js');
const { exiger, verifierHierarchie } = require('../utils/permissions');
const { log } = require('../systems/logs');
const { Erreur, embed, succes } = require('../utils/ui');
const config = require('../config/config');

const raison = (o) => o.setName('raison').setDescription('Raison').setMaxLength(400);
const cmd = (nom, desc) => new SlashCommandBuilder().setName(nom).setDescription(desc);
const avecMembre = (nom, desc) => cmd(nom, desc).addUserOption((o) => o.setName('membre').setDescription('Membre').setRequired(true));

async function sanction(i, niveau, verbe, action, { absentOk = false } = {}) {
  exiger(i, niveau);
  const u = i.options.getUser('membre');
  await i.deferReply({ flags: 64 });
  const m = await i.guild.members.fetch(u.id).catch(() => null);
  if (!m && !absentOk) throw new Erreur('Ce membre n’est pas sur le serveur.');
  verifierHierarchie(i.member, m, i.guild.members.me);
  const motif = i.options.getString('raison') || 'Aucune raison précisée';
  const prevenir = () => m?.send({ embeds: [embed(`⚖️ Sanction — ${i.guild.name}`, `Tu as été **${verbe}**.\nRaison : ${motif}`, config.couleurs.alerte)] }).catch(() => {});
  await prevenir();
  await action(m, u, `${motif} — par ${i.user.username}`);
  await log(i.guild, 'Modération', `<@${u.id}> **${verbe}** par <@${i.user.id}> : ${motif}`);
  await i.editReply(succes(`<@${u.id}> a été **${verbe}**.`));
}

module.exports = [{
  data: cmd('clear', 'Supprimer des messages').addIntegerOption((o) => o.setName('nombre').setDescription('1 à 100').setRequired(true).setMinValue(1).setMaxValue(100))
    .addUserOption((o) => o.setName('membre').setDescription('Seulement ses messages')),
  async execute(i) {
    exiger(i, 'mod');
    await i.deferReply({ flags: 64 });
    const u = i.options.getUser('membre');
    let cibles = i.options.getInteger('nombre');
    if (u) cibles = [...(await i.channel.messages.fetch({ limit: 100 })).filter((m) => m.author.id === u.id).values()].slice(0, cibles);
    const n = (await i.channel.bulkDelete(cibles, true)).size;
    await log(i.guild, 'Modération', `${n} message(s) supprimés dans <#${i.channel.id}> par <@${i.user.id}>`);
    await i.editReply(succes(`${n} message(s) supprimés (les messages de plus de 14 jours sont ignorés par Discord).`));
  },
}, {
  data: avecMembre('kick', 'Expulser un membre').addStringOption(raison),
  execute: (i) => sanction(i, 'mod', 'expulsé', (m, u, r) => m.kick(r)),
}, {
  data: avecMembre('ban', 'Bannir un membre').addStringOption(raison)
    .addIntegerOption((o) => o.setName('jours').setDescription('Supprimer ses messages (jours)').setMinValue(0).setMaxValue(7)),
  execute: (i) => sanction(i, 'admin', 'banni', (m, u, r) => i.guild.members.ban(u.id, { reason: r, deleteMessageSeconds: (i.options.getInteger('jours') || 0) * 86400 }), { absentOk: true }),
}, {
  data: avecMembre('mute', 'Rendre un membre muet')
    .addIntegerOption((o) => o.setName('duree').setDescription('Durée').setRequired(true).addChoices(
      { name: '5 minutes', value: 5 }, { name: '1 heure', value: 60 }, { name: '1 jour', value: 1440 }, { name: '7 jours', value: 10080 }, { name: '28 jours', value: 40320 }))
    .addStringOption(raison),
  execute: (i) => sanction(i, 'mod', 'réduit au silence', (m, u, r) => m.timeout(i.options.getInteger('duree') * 60_000, r)),
}, {
  data: avecMembre('unmute', 'Retirer un mute').addStringOption(raison),
  execute: (i) => sanction(i, 'mod', 'libéré du mute', (m, u, r) => m.timeout(null, r)),
}];
