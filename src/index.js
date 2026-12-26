'use strict';
const fs = require('node:fs');
const path = require('node:path');
const env = path.join(__dirname, '..', '.env');
if (fs.existsSync(env)) process.loadEnvFile(env);
for (const k of ['DISCORD_TOKEN', 'GUILD_ID']) if (!process.env[k]) { console.error(`❌ Variable ${k} manquante dans .env`); process.exit(1); }

const { Client, GatewayIntentBits: I } = require('discord.js');
const { commandes } = require('./interactions/router');
const { db } = require('./database/db');

const client = new Client({
  intents: [I.Guilds, I.GuildMembers, I.GuildModeration, I.GuildMessages, I.MessageContent],
  allowedMentions: { parse: [] },   // aucune mention involontaire (@everyone injecté, etc.)
});
client.commandes = commandes;

const dossier = path.join(__dirname, 'events');
for (const f of fs.readdirSync(dossier)) for (const ev of [require(path.join(dossier, f))].flat())
  client[ev.once ? 'once' : 'on'](ev.name, (...a) => Promise.resolve(ev.execute(...a)).catch((e) => console.error(`[${ev.name}]`, e)));

process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));
client.on('error', (e) => console.error('[client]', e));
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, async () => { await client.destroy(); db.close(); process.exit(0); });
client.login(process.env.DISCORD_TOKEN).catch((e) => { console.error('❌ Connexion impossible :', e.message); process.exit(1); });
