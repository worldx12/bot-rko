'use strict';
const { SlashCommandBuilder, ChannelType } = require('discord.js');
const community = require('../systems/community');
const db = require('../database/db');
const { salon, log } = require('../systems/logs');
const { exiger } = require('../utils/permissions');
const { Erreur, embed, succes, prive } = require('../utils/ui');

const delais = new Map();
const freiner = (cle, ms) => { if (Date.now() - (delais.get(cle) || 0) < ms) throw new Erreur('Patiente un peu avant de recommencer.'); delais.set(cle, Date.now()); };

module.exports = [{
  data: new SlashCommandBuilder().setName('recrutement').setDescription('Ouvrir ou fermer les recrutements')
    .addStringOption((o) => o.setName('action').setDescription('Action').setRequired(true).addChoices({ name: 'ouvrir', value: 'ouvrir' }, { name: 'fermer', value: 'fermer' }, { name: 'statut', value: 'statut' })),
  async execute(i) {
    const a = i.options.getString('action');
    if (a === 'statut') return i.reply(prive(embed('📩 Recrutement', community.ouvert() ? '🟢 Ouvert — `/candidature`' : '🔴 Fermé')));
    exiger(i, 'manager');
    db.setSetting('recrutement', a === 'ouvrir');
    await i.deferReply({ flags: 64 });
    await log(i.guild, 'Recrutement', `${a === 'ouvrir' ? 'Ouvert' : 'Fermé'} par <@${i.user.id}>`);
    return i.editReply(succes(`Recrutements **${a === 'ouvrir' ? 'ouverts' : 'fermés'}**.`));
  },
}, {
  data: new SlashCommandBuilder().setName('candidature').setDescription('Postuler pour rejoindre la team'),
  async execute(i) { community.verifierCandidature(i.user.id); await i.showModal(community.formulaireCandidature()); },
}, {
  data: new SlashCommandBuilder().setName('suggestion').setDescription('Proposer une idée')
    .addStringOption((o) => o.setName('idee').setDescription('Ton idée').setRequired(true).setMaxLength(1000)),
  async execute(i) {
    freiner(`sugg:${i.user.id}`, 5 * 60_000);
    await i.deferReply({ flags: 64 });
    const m = await community.sondage(salon(i.guild, 'general') || i.channel, 'suggestion', i.options.getString('idee'), ['👍 Pour', '👎 Contre'], i.user.id);
    await i.editReply(succes(`Suggestion publiée : ${m.url}`));
  },
}, {
  data: (() => {
    const d = new SlashCommandBuilder().setName('sondage').setDescription('Créer un sondage')
      .addStringOption((o) => o.setName('question').setDescription('Question').setRequired(true).setMaxLength(500));
    for (let k = 1; k <= 5; k++) d.addStringOption((o) => o.setName(`choix${k}`).setDescription(`Choix ${k}`).setRequired(k <= 2).setMaxLength(60));
    return d;
  })(),
  async execute(i) {
    exiger(i, 'staff');
    const options = [1, 2, 3, 4, 5].map((k) => i.options.getString(`choix${k}`)).filter(Boolean);
    await i.deferReply({ flags: 64 });
    await community.sondage(i.channel, 'sondage', i.options.getString('question'), options, i.user.id);
    await i.editReply(succes('Sondage publié.'));
  },
}, {
  data: new SlashCommandBuilder().setName('giveaway').setDescription('Organiser un concours')
    .addSubcommand((s) => s.setName('lancer').setDescription('Lancer un giveaway')
      .addStringOption((o) => o.setName('lot').setDescription('Lot à gagner').setRequired(true).setMaxLength(200))
      .addIntegerOption((o) => o.setName('duree').setDescription('Durée en minutes').setRequired(true).setMinValue(1).setMaxValue(43200))
      .addIntegerOption((o) => o.setName('gagnants').setDescription('Nombre de gagnants').setMinValue(1).setMaxValue(20))
      .addChannelOption((o) => o.setName('salon').setDescription('Salon').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('terminer').setDescription('Tirer au sort maintenant').addIntegerOption((o) => o.setName('id').setDescription('Numéro').setRequired(true)))
    .addSubcommand((s) => s.setName('relancer').setDescription('Nouveau tirage').addIntegerOption((o) => o.setName('id').setDescription('Numéro').setRequired(true))),
  async execute(i) {
    exiger(i, 'manager');
    const s = i.options.getSubcommand();
    await i.deferReply({ flags: 64 });
    if (s === 'lancer') {
      const id = await community.creerGiveaway(i.options.getChannel('salon') || i.channel, i.options.getString('lot'), i.options.getInteger('gagnants') || 1, i.options.getInteger('duree'), i.user.id);
      return i.editReply(succes(`Giveaway #${id} lancé.`));
    }
    await community.terminer(i.guild, i.options.getInteger('id'), s === 'relancer');
    return i.editReply(succes('Tirage effectué.'));
  },
}];
