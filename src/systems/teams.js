'use strict';
const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const config = require('../config/config');
const db = require('../database/db');
const { rolesDuNiveau, roleId } = require('../utils/permissions');
const { Erreur, embed, liste } = require('../utils/ui');
const ranks = require('./ranks');

const toutes = () => db.all('SELECT * FROM equipes ORDER BY nom');
const membres = (id) => db.all('SELECT user_id FROM equipe_membres WHERE equipe_id = ?', id).map((r) => r.user_id);
const equipeDe = (userId) => db.get('SELECT e.* FROM equipes e JOIN equipe_membres m ON m.equipe_id = e.id WHERE m.user_id = ?', userId);
function equipe(ref) {
  const e = db.get('SELECT * FROM equipes WHERE id = ?', Number(ref) || -1) || db.get('SELECT * FROM equipes WHERE nom = ?', String(ref));
  if (!e) throw new Erreur('Équipe introuvable.');
  return e;
}
const nomValide = (nom, id = 0) => {
  const n = nom.trim();
  if (n.length < 2 || n.length > 32) throw new Erreur('Le nom doit faire entre 2 et 32 caractères.');
  if (db.get('SELECT 1 FROM equipes WHERE nom = ? AND id != ?', n, id)) throw new Erreur('Ce nom est déjà pris.');
  return n;
};

async function creerVocal(guild, id) {
  const e = equipe(id);
  const overwrites = [
    { id: guild.roles.everyone.id, deny: [P.ViewChannel, P.Connect] },
    { id: guild.members.me.id, allow: [P.ViewChannel, P.Connect, P.ManageChannels] },
    ...rolesDuNiveau('manager').filter((r) => guild.roles.cache.has(r)).map((r) => ({ id: r, allow: [P.ViewChannel, P.Connect] })),
    ...membres(e.id).filter((u) => guild.members.cache.has(u)).map((u) => ({ id: u, allow: [P.ViewChannel, P.Connect, P.Speak] })),
  ];
  let c = guild.channels.cache.get(e.vocal_id);
  if (c) await c.edit({ name: `🔊 ${e.nom}`, permissionOverwrites: overwrites });
  else {
    c = await guild.channels.create({ name: `🔊 ${e.nom}`, type: ChannelType.GuildVoice, parent: db.setting('salons', {}).cat_equipes, permissionOverwrites: overwrites });
    db.run('UPDATE equipes SET vocal_id = ? WHERE id = ?', c.id, e.id);
  }
  return c;
}
const majVocal = async (guild, id) => { if (guild.channels.cache.has(equipe(id).vocal_id)) await creerVocal(guild, id); };

function creer(nom, ids) {
  const n = nomValide(nom);
  if (!ids.length) throw new Erreur('Une équipe a besoin d’un capitaine.');
  for (const u of ids) if (equipeDe(u)) throw new Erreur(`<@${u}> est déjà dans l’équipe **${equipeDe(u).nom}**.`);
  const id = db.insert('INSERT INTO equipes(nom, capitaine_id) VALUES(?, ?)', n, ids[0]);
  for (const u of ids) db.run('INSERT INTO equipe_membres(equipe_id, user_id) VALUES(?, ?)', id, u);
  return id;
}

function ajouter(guild, ref, member, forcer = false) {
  const e = equipe(ref);
  if (member.user.bot) throw new Erreur('Un bot ne peut pas rejoindre une équipe.');
  if (equipeDe(member.id)) throw new Erreur(`Ce joueur est déjà dans **${equipeDe(member.id).nom}**.`);
  const ids = membres(e.id);
  if (ids.length >= config.equipes.tailleMax) throw new Erreur(`Équipe complète (${config.equipes.tailleMax} max).`);
  const niveaux = [...ids.map((u) => guild.members.cache.get(u)), member].filter(Boolean)
    .map((m) => ranks.niveau(ranks.rankDe(m)?.id)).filter((n) => n >= 0);
  if (!forcer && niveaux.length && Math.max(...niveaux) - Math.min(...niveaux) > config.equipes.ecartRankMax)
    throw new Erreur('Écart de rang trop important : l’équipe serait déséquilibrée. Utilise `forcer: True` pour passer outre.');
  db.run('INSERT INTO equipe_membres(equipe_id, user_id) VALUES(?, ?)', e.id, member.id);
  return e;
}

function retirer(ref, userId) {
  const e = equipe(ref);
  if (!db.run('DELETE FROM equipe_membres WHERE equipe_id = ? AND user_id = ?', e.id, userId).changes) throw new Erreur('Ce joueur n’est pas dans l’équipe.');
  if (e.capitaine_id === userId && membres(e.id).length) db.run('UPDATE equipes SET capitaine_id = ? WHERE id = ?', membres(e.id)[0], e.id);
  return e;
}

async function supprimer(guild, ref) {
  const e = equipe(ref);
  await guild.channels.cache.get(e.vocal_id)?.delete().catch(() => {});
  db.run('DELETE FROM equipes WHERE id = ?', e.id);
  return e;
}
const renommer = (ref, nom) => { const e = equipe(ref); db.run('UPDATE equipes SET nom = ? WHERE id = ?', nomValide(nom, e.id), e.id); return e; };

// Fonction pure. joueurs : [{ id, niveau }]
function composer(joueurs, taille, mode = 'similaire', ecartMax = config.equipes.ecartRankMax) {
  const tries = [...joueurs].sort((a, b) => b.niveau - a.niveau);
  if (mode === 'equilibre') {
    const nb = Math.floor(tries.length / taille);
    const equipes = Array.from({ length: nb }, () => []);
    tries.slice(0, nb * taille).forEach((j, i) => {
      const tour = Math.floor(i / nb), pos = i % nb;     // draft en serpentin
      equipes[tour % 2 ? nb - 1 - pos : pos].push(j);
    });
    return { equipes, restants: tries.slice(nb * taille) };
  }
  const equipes = [], restants = [];
  let i = 0;
  while (i < tries.length) {
    const groupe = [tries[i]];
    while (groupe.length < taille && tries[i + groupe.length] && tries[i].niveau - tries[i + groupe.length].niveau <= ecartMax)
      groupe.push(tries[i + groupe.length]);
    if (groupe.length === taille) equipes.push(groupe); else restants.push(...groupe);
    i += groupe.length;
  }
  return { equipes, restants };
}

const joueursLibres = (guild) => [...guild.members.cache.values()]
  .filter((m) => !m.user.bot && m.roles.cache.has(roleId('competitif')) && ranks.rankDe(m) && !equipeDe(m.id))
  .map((m) => ({ id: m.id, niveau: ranks.niveau(ranks.rankDe(m).id) }));

const mention = (guild, u) => `<@${u}> — ${(guild.members.cache.get(u) && ranks.rankDe(guild.members.cache.get(u))?.nom) || 'Non classé'}`;
function fiche(guild, ref) {
  const e = equipe(ref);
  return embed(`🛡️ ${e.nom}`, liste(membres(e.id).map((u) => `${u === e.capitaine_id ? '👑' : '🎮'} ${mention(guild, u)}`)))
    .addFields({ name: 'Vocal', value: e.vocal_id ? `<#${e.vocal_id}>` : '—' });
}
const vueListe = () => embed('🛡️ ÉQUIPES DE LA TEAM', liste(toutes().map((e) => `**${e.nom}** — capitaine <@${e.capitaine_id}> · ${membres(e.id).length} joueur(s)`), '*Aucune équipe.*'));

module.exports = { toutes, membres, equipe, equipeDe, creer, ajouter, retirer, supprimer, renommer, creerVocal, majVocal, composer, joueursLibres, fiche, vueListe, mention };
