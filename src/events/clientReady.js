'use strict';
const { ActivityType } = require('discord.js');
const config = require('../config/config');
const scheduler = require('../systems/scheduler');

module.exports = {
  name: 'clientReady',
  once: true,
  async execute(client) {
    const guild = await client.guilds.fetch(process.env.GUILD_ID).catch(() => null);
    if (!guild) { console.error('❌ Serveur introuvable : vérifie GUILD_ID et invite le bot.'); process.exit(1); }
    await guild.members.fetch();
    await guild.commands.set([...client.commandes.values()].map((c) => c.data.toJSON()));
    client.user.setActivity(config.teamName, { type: ActivityType.Competing });
    scheduler.demarrer(guild);
    console.log(`✅ ${client.user.tag} connecté · ${client.commandes.size} commandes enregistrées sur ${guild.name}`);
  },
};
