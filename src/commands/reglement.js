'use strict';
const { SlashCommandBuilder } = require('discord.js');
const setup = require('../systems/setup');
const { exiger } = require('../utils/permissions');
const { succes } = require('../utils/ui');

module.exports = [{
  data: new SlashCommandBuilder().setName('reglement').setDescription('Publier ou mettre à jour le règlement'),
  async execute(i) {
    exiger(i, 'admin');
    await i.deferReply({ flags: 64 });
    const m = await setup.publier(i.guild, 'reglement');
    await i.editReply(succes(`Règlement publié : ${m.url}`));
  },
}];
