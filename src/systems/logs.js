'use strict';
const db = require('../database/db');
const { embed, couper } = require('../utils/ui');

const salon = (guild, cle) => guild.channels.cache.get(db.setting('salons', {})[cle]);

async function log(guild, type, texte) {
  db.run('INSERT INTO logs(type, texte, cree) VALUES(?, ?, ?)', type, couper(texte, 1000), Date.now());
  await salon(guild, 'logs')?.send({ embeds: [embed(`📋 ${type}`, texte)] }).catch(() => {});
}
module.exports = { log, salon };
