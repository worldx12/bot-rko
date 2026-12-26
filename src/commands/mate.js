'use strict';
const { SlashCommandBuilder } = require('discord.js');
const mates = require('../systems/mates');
const ranks = require('../systems/ranks');
const { salon } = require('../systems/logs');
const { Erreur, embed, succes, prive, bouton, ligne, modal } = require('../utils/ui');

const objectifs = Object.entries(mates.OBJECTIFS).map(([value, name]) => ({ name, value }));
const rang = (o, requis) => o.setName('rang').setDescription('Rang Fortnite').setRequired(requis).addChoices(...ranks.choix());
const obj = (o, requis) => o.setName('objectif').setDescription('Objectif').setRequired(requis).addChoices(...objectifs);

module.exports = {
  data: new SlashCommandBuilder().setName('mate').setDescription('Trouver des coéquipiers')
    .addSubcommand((s) => s.setName('search').setDescription('Rechercher des joueurs').addStringOption((o) => rang(o, false)).addStringOption((o) => obj(o, false)))
    .addSubcommand((s) => s.setName('publish').setDescription('Publier une annonce de recherche').addStringOption((o) => rang(o, true)).addStringOption((o) => obj(o, true))
      .addBooleanOption((o) => o.setName('micro').setDescription('As-tu un micro ?').setRequired(true)))
    .addSubcommand((s) => s.setName('stop').setDescription('Arrêter ta recherche'))
    .addSubcommand((s) => s.setName('profile').setDescription('Profil de joueur').addUserOption((o) => o.setName('membre').setDescription('Membre')))
    .addSubcommand((s) => s.setName('list').setDescription('Joueurs disponibles'))
    .addSubcommand((s) => s.setName('invite').setDescription('Inviter un joueur').addUserOption((o) => o.setName('joueur').setDescription('Joueur').setRequired(true))),
  async execute(i) {
    const s = i.options.getSubcommand();
    if (s === 'search') return i.reply(prive(mates.vue('🔎 JOUEURS COMPATIBLES', mates.chercher(i.user.id, { rank: i.options.getString('rang'), objectif: i.options.getString('objectif') }))));
    if (s === 'list') return i.reply(prive(mates.vue('🎮 JOUEURS DISPONIBLES', mates.actives())));
    if (s === 'profile') {
      const u = i.options.getUser('membre') || i.user;
      const p = mates.profil(u.id);
      if (!p) throw new Erreur('Aucun profil : il se crée avec `/mate publish`.');
      return i.reply(prive(mates.fiche(p, u.id)));
    }
    if (s === 'publish') {
      const p = mates.profil(i.user.id) || {};
      const micro = i.options.getBoolean('micro') ? 1 : 0;
      return i.showModal(modal(`mate:publier:${i.options.getString('rang')}:${i.options.getString('objectif')}:${micro}`, 'Recherche de mates', [
        ['pseudo', 'Pseudo Fortnite', { valeur: p.pseudo, max: 32 }], ['mode', 'Mode de jeu préféré', { valeur: p.mode, aide: 'Build, Zéro Build, Reload…', max: 40 }],
        ['niveau', 'Ton niveau', { valeur: p.niveau, aide: 'Débutant, intermédiaire, confirmé…', max: 60 }], ['dispo', 'Tes disponibilités', { valeur: p.dispo, max: 200 }],
      ]));
    }
    if (s === 'stop') {
      await i.deferReply({ flags: 64 });
      if (!(await mates.cloturer(i.guild, i.user.id))) throw new Erreur('Tu n’as pas de recherche en cours.');
      return i.editReply(succes('Recherche arrêtée.'));
    }
    const cible = i.options.getMember('joueur');
    if (!cible || cible.user.bot || cible.id === i.user.id) throw new Erreur('Joueur invalide.');
    mates.antiSpamInvitation(i.user.id);
    await i.deferReply({ flags: 64 });
    const message = {
      embeds: [embed('🎮 INVITATION À JOUER', `<@${i.user.id}> (${i.user.username}) t’invite à jouer sur **Fortnite** !`)],
      components: [ligne(bouton(`mate:ok:${i.user.id}:${cible.id}`, 'Accepter', 'vert'), bouton(`mate:non:${i.user.id}:${cible.id}`, 'Refuser', 'rouge'))],
    };
    try { await cible.send(message); } catch {
      const c = salon(i.guild, 'mates');
      if (!c) throw new Erreur('Les messages privés de ce joueur sont fermés.');
      await c.send({ ...message, content: `<@${cible.id}>`, allowedMentions: { users: [cible.id] } });
    }
    return i.editReply(succes(`Invitation envoyée à <@${cible.id}>.`));
  },
};
