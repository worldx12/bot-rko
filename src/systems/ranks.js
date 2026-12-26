'use strict';
const config = require('../config/config');
const db = require('../database/db');
const { roleId } = require('../utils/permissions');
const { Erreur, embed, liste } = require('../utils/ui');

const rank = (id) => config.ranks.find((r) => r.id === id);
const niveau = (id) => config.ranks.findIndex((r) => r.id === id);   // -1 = non classé
const choix = () => config.ranks.map((r) => ({ name: r.nom, value: r.id }));
const rankDe = (member) => [...config.ranks].reverse().find((r) => member.roles.cache.has(roleId(r.id))) || null;

async function definir(member, id) {
  const cible = roleId(id);
  if (!rank(id) || !member.guild.roles.cache.has(cible)) throw new Erreur('Rôle de rang introuvable : lance `/setup`.');
  const anciens = config.ranks.map((r) => roleId(r.id)).filter((x) => x && x !== cible && member.roles.cache.has(x));
  if (anciens.length) await member.roles.remove(anciens);
  await member.roles.add(cible);
  db.run('INSERT INTO profils(user_id, rank) VALUES(?, ?) ON CONFLICT(user_id) DO UPDATE SET rank = excluded.rank', member.id, id);
}

function tableau(guild) {
  const e = embed('🏅 RANKBOARD', 'Les joueurs de la team, classés par rang.');
  for (const r of [...config.ranks].reverse()) {
    const role = guild.roles.cache.get(roleId(r.id));
    const membres = role ? [...role.members.values()] : [];
    const texte = membres.slice(0, 20).map((m) => `<@${m.id}>`).join(', ') + (membres.length > 20 ? ` +${membres.length - 20}` : '');
    e.addFields({ name: `${r.nom} — ${membres.length}`, value: texte || '—' });
  }
  return e;
}

// Classement : rang, puis nombre d'événements terminés auxquels le joueur était inscrit
function classement(guild) {
  const part = new Map(db.all(`SELECT p.user_id, COUNT(*) n FROM participants p JOIN evenements e ON e.id = p.evenement_id
    WHERE e.debut < ? GROUP BY p.user_id`, Date.now()).map((r) => [r.user_id, r.n]));
  const joueurs = [...guild.members.cache.values()].filter((m) => !m.user.bot)
    .map((m) => ({ id: m.id, rank: rankDe(m), n: part.get(m.id) || 0 })).filter((j) => j.rank || j.n)
    .sort((a, b) => niveau(b.rank?.id) - niveau(a.rank?.id) || b.n - a.n);
  return embed('🏆 LEADERBOARD', liste(joueurs.slice(0, 20).map((j, i) =>
    `${['🥇', '🥈', '🥉'][i] || `\`${i + 1}.\``} <@${j.id}> — ${j.rank?.nom || 'Non classé'} · ${j.n} événement(s)`), '*Aucun joueur classé.*'));
}
module.exports = { rank, niveau, choix, rankDe, definir, tableau, classement };
