'use strict';
const db = require('../database/db');
const { embed } = require('../utils/ui');
const { ts } = require('../utils/time');
const ranks = require('./ranks');
const teams = require('./teams');
const mates = require('./mates');

const n = (sql, ...p) => db.get(sql, ...p).n;
const champs = (paires) => paires.map(([name, value]) => ({ name, value: String(value), inline: true }));
const serveur = (g) => {
  const humains = g.members.cache.filter((m) => !m.user.bot);
  return embed('📊 STATISTIQUES DU SERVEUR').addFields(champs([
    ['👥 Joueurs', humains.size], ['🤖 Bots', g.members.cache.size - humains.size], ['🏅 Classés', humains.filter((m) => ranks.rankDe(m)).size],
    ['🛡️ Équipes', teams.toutes().length], ['📅 Événements', n('SELECT COUNT(*) n FROM evenements')], ['🔎 Recherches actives', mates.actives().length],
    ['🎫 Tickets ouverts', n("SELECT COUNT(*) n FROM tickets WHERE statut='ouvert'")], ['🔒 Tickets fermés', n("SELECT COUNT(*) n FROM tickets WHERE statut='ferme'")],
    ['📢 Annonces', n('SELECT COUNT(*) n FROM annonces WHERE message_id IS NOT NULL')],
  ]));
};
const tickets = () => {
  const parType = db.all('SELECT type, COUNT(*) n FROM tickets GROUP BY type ORDER BY n DESC');
  const d = db.get('SELECT AVG(ferme - cree) m FROM tickets WHERE ferme IS NOT NULL').m;
  return embed('📈 STATISTIQUES DES TICKETS', parType.map((r) => `**${r.type}** : ${r.n}`).join('\n') || '*Aucun ticket.*')
    .addFields({ name: '⏱️ Durée moyenne', value: d ? `${Math.round(d / 60000)} min` : '—' });
};
const profil = (member) => {
  const id = member.id;
  return embed(`👤 ${member.displayName}`).setThumbnail(member.displayAvatarURL({ size: 256 })).addFields(champs([
    ['🏅 Rang', ranks.rankDe(member)?.nom || 'Non classé'], ['🛡️ Équipe', teams.equipeDe(id)?.nom || '—'],
    ['🎮 Pseudo Fortnite', mates.profil(id)?.pseudo || '—'],
    ['📅 Événements', n('SELECT COUNT(*) n FROM participants WHERE user_id = ?', id)],
    ['🎫 Tickets', n('SELECT COUNT(*) n FROM tickets WHERE auteur_id = ?', id)],
    ['📥 Arrivé', member.joinedTimestamp ? ts(member.joinedTimestamp, 'D') : '—'],
  ]));
};
const bot = (client) => embed('🤖 STATISTIQUES DU BOT').addFields(champs([
  ['Latence', `${Math.round(client.ws.ping)} ms`], ['En ligne depuis', ts(Date.now() - client.uptime, 'R')],
  ['Mémoire', `${Math.round(process.memoryUsage().rss / 1048576)} Mo`], ['Commandes', client.commandes.size],
  ['Entrées de logs', n('SELECT COUNT(*) n FROM logs')],
]));
module.exports = { serveur, tickets, profil, bot };
