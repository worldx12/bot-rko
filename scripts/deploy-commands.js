'use strict';
// Enregistrement manuel des commandes (le bot le fait aussi à chaque démarrage)
const path = require('node:path');
process.loadEnvFile(path.join(__dirname, '..', '.env'));
const { REST, Routes } = require('discord.js');
const { commandes } = require('../src/interactions/router');

new REST().setToken(process.env.DISCORD_TOKEN)
  .put(Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID), { body: commandes.map((c) => c.data.toJSON()) })
  .then((r) => console.log(`✅ ${r.length} commandes enregistrées.`))
  .catch((e) => { console.error(e); process.exit(1); });
