'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { exiger } = require('../utils/permissions');
const { embed, bouton, ligne, prive } = require('../utils/ui');

const demande = () => prive(embed('⚙️ CONFIGURATION AUTOMATIQUE', 'Je vais créer les **rôles**, **catégories**, **salons** et publier les panneaux (règlement, tickets, rôles).\nLes éléments existants sont réutilisés : aucun doublon.\n\nConfirmer ?'),
  [ligne(bouton('setup:oui', 'Lancer', 'vert', '🚀'), bouton('setup:non', 'Annuler', 'gris'))]);

module.exports = {
  demande,
  data: new SlashCommandBuilder().setName('setup').setDescription('Configurer automatiquement le serveur').setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(i) { exiger(i, 'admin'); await i.reply(demande()); },
};
