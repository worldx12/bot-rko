'use strict';
const { SlashCommandBuilder } = require('discord.js');
const planning = require('../systems/planning');
const config = require('../config/config');
const { exiger } = require('../utils/permissions');
const { succes, prive } = require('../utils/ui');

const types = Object.entries(config.typesEvenement).map(([value, name]) => ({ name, value }));
const type = (o, requis) => o.setName('type').setDescription('Type').setRequired(requis).addChoices(...types);
const ev = (o) => o.setName('evenement').setDescription('Événement').setRequired(true).setAutocomplete(true);
const resp = (o) => o.setName('responsable').setDescription('Responsable');
const gerer = (i, e) => { if (e.responsable_id !== i.user.id) exiger(i, 'manager'); };

module.exports = {
  gerer,
  data: new SlashCommandBuilder().setName('planning').setDescription('Planning de la team')
    .addSubcommand((s) => s.setName('voir').setDescription('Planning des 7 prochains jours'))
    .addSubcommand((s) => s.setName('list').setDescription('Prochains événements'))
    .addSubcommand((s) => s.setName('create').setDescription('Créer un événement').addStringOption((o) => type(o, true)).addUserOption(resp))
    .addSubcommand((s) => s.setName('edit').setDescription('Modifier un événement').addStringOption(ev).addStringOption((o) => type(o, false)).addUserOption(resp))
    .addSubcommand((s) => s.setName('delete').setDescription('Supprimer un événement').addStringOption(ev))
    .addSubcommand((s) => s.setName('join').setDescription('Participer').addStringOption(ev))
    .addSubcommand((s) => s.setName('leave').setDescription('Se retirer').addStringOption(ev)),
  autocomplete(i) {
    const q = i.options.getFocused().toLowerCase();
    return i.respond(planning.aVenir().filter((e) => `#${e.id} ${e.nom}`.toLowerCase().includes(q)).slice(0, 25).map((e) => ({ name: `#${e.id} ${e.nom}`.slice(0, 100), value: String(e.id) })));
  },
  async execute(i) {
    const s = i.options.getSubcommand();
    const id = i.options.getString('evenement');
    if (s === 'voir') return i.reply(prive(planning.vueListe('📅 PLANNING DE LA SEMAINE', 7)));
    if (s === 'list') return i.reply(prive(planning.vueListe('📅 PROCHAINS ÉVÉNEMENTS')));
    if (s === 'create') {
      exiger(i, 'manager');
      return i.showModal(planning.formulaire(`plan:creer:${i.options.getString('type')}:${i.options.getUser('responsable')?.id || i.user.id}`));
    }
    const e = planning.evenement(id);
    if (s === 'edit') {
      gerer(i, e);
      return i.showModal(planning.formulaire(`plan:modifier:${e.id}:${i.options.getString('type') || ''}:${i.options.getUser('responsable')?.id || ''}`, e));
    }
    await i.deferReply({ flags: 64 });
    if (s === 'delete') { gerer(i, e); await planning.supprimer(i.guild, e.id); return i.editReply(succes(`**${e.nom}** supprimé.`)); }
    if (s === 'join') planning.rejoindre(e.id, i.user.id);
    else planning.quitter(e.id, i.user.id);
    await planning.rafraichir(i.guild, e.id);
    return i.editReply(succes(s === 'join' ? `Tu participes à **${e.nom}**.` : `Tu ne participes plus à **${e.nom}**.`));
  },
};
