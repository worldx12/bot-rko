'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const dossier = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data');
fs.mkdirSync(path.join(dossier, 'backups'), { recursive: true });
fs.mkdirSync(path.join(dossier, 'transcripts'), { recursive: true });

const db = new DatabaseSync(path.join(dossier, 'bot.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

const get = (sql, ...p) => db.prepare(sql).get(...p);
const all = (sql, ...p) => db.prepare(sql).all(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);
const insert = (sql, ...p) => Number(run(sql, ...p).lastInsertRowid);

const setting = (cle, defaut = null) => {
  const r = get('SELECT valeur FROM settings WHERE cle = ?', cle);
  return r ? JSON.parse(r.valeur) : defaut;
};
const setSetting = (cle, valeur) =>
  run('INSERT INTO settings(cle, valeur) VALUES(?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur', cle, JSON.stringify(valeur));

module.exports = { db, get, all, run, insert, setting, setSetting, dossier };
