'use strict';
const fs = require('node:fs');
const path = require('node:path');
const db = require('../database/db');
const planning = require('./planning');
const community = require('./community');
const mates = require('./mates');

// Sauvegarde cohérente de la base (7 copies conservées)
function sauvegarder() {
  const dir = path.join(db.dossier, 'backups');
  const fichier = path.join(dir, `bot-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  db.db.exec(`VACUUM INTO '${fichier.replace(/'/g, "''")}'`);
  for (const vieux of fs.readdirSync(dir).filter((f) => f.endsWith('.db')).sort().slice(0, -7)) fs.unlinkSync(path.join(dir, vieux));
  db.setSetting('derniere_sauvegarde', Date.now());
  return fichier;
}

let occupe = false;
async function tic(guild) {
  if (occupe) return;
  occupe = true;
  const essayer = async (f) => { try { await f(); } catch (e) { console.error('[planificateur]', e); } };
  try {
    await essayer(() => planning.rappels(guild));
    for (const g of db.all('SELECT id FROM giveaways WHERE termine = 0 AND fin <= ?', Date.now())) await essayer(() => community.terminer(guild, g.id));
    for (const r of db.all('SELECT user_id FROM recherches WHERE expire <= ?', Date.now())) await essayer(() => mates.cloturer(guild, r.user_id));
    await essayer(() => db.run('DELETE FROM annonces WHERE message_id IS NULL AND cree < ?', Date.now() - 86_400_000));
    await essayer(() => db.run('DELETE FROM logs WHERE cree < ?', Date.now() - 90 * 86_400_000));
    if (Date.now() - db.setting('derniere_sauvegarde', 0) > 86_400_000) await essayer(sauvegarder);
  } finally { occupe = false; }
}
const demarrer = (guild) => { tic(guild); return setInterval(() => tic(guild), 30_000); };
module.exports = { demarrer, tic, sauvegarder };
