'use strict';
const config = require('../config/config');
const { Erreur } = require('./ui');

const decalage = (ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: config.fuseau, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(ms).map((x) => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
};

// "JJ/MM/AAAA" + "HH:MM" (heure du fuseau configuré) -> timestamp ms
function lireDate(date, heure) {
  const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date.trim());
  const h = /^(\d{1,2})[:hH](\d{2})$/.exec(heure.trim());
  if (!d || !h) throw new Erreur('Format attendu : date `JJ/MM/AAAA` et heure `HH:MM`.');
  const [j, m, a, hh, mm] = [+d[1], +d[2], +d[3], +h[1], +h[2]];
  const utc = Date.UTC(a, m - 1, j, hh, mm);
  const c = new Date(utc);
  if (c.getUTCDate() !== j || c.getUTCMonth() !== m - 1 || hh > 23 || mm > 59) throw new Erreur('Cette date ou cette heure n’existe pas.');
  return utc - decalage(utc - decalage(utc));
}
const champsDate = (ms) => {
  const f = (o) => new Intl.DateTimeFormat('fr-FR', { timeZone: config.fuseau, ...o }).format(ms);
  return { date: f({ day: '2-digit', month: '2-digit', year: 'numeric' }), heure: f({ hour: '2-digit', minute: '2-digit' }) };
};
const ts = (ms, style = 'F') => `<t:${Math.floor(ms / 1000)}:${style}>`;
module.exports = { lireDate, champsDate, ts };
