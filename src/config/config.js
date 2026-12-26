'use strict';
// Tout ce fichier est modifiable. Redémarre le bot après un changement.
module.exports = {
  teamName: 'TEAM FORTNITE',            // Signature affichée sur tous les embeds
  fuseau: 'Europe/Paris',
  couleurs: { principal: 0x7b2ff7, succes: 0x2ecc71, erreur: 0xed4245, alerte: 0xf5a623, info: 0x00d4ff },

  // Si true : les salons hors ACCUEIL ne sont visibles qu'après acceptation du règlement.
  verrouillerAvantReglement: true,

  tickets: {
    aLaFermeture: 'supprimer',          // 'supprimer' ou 'archiver'
    delaiEntreTickets: 5 * 60_000,      // anti-abus : délai entre deux créations
    maxParJour: 5,
  },
  equipes: { tailleMax: 6, ecartRankMax: 2 },
  mates: { dureeAnnonceH: 24, delaiInvitationMs: 60_000 },
  rappelsMinutes: [1440, 60, 15],

  ranks: [
    { id: 'bronze',  nom: '🥉 Bronze',   couleur: 0xcd7f32 },
    { id: 'argent',  nom: '🥈 Argent',   couleur: 0xc0c0c0 },
    { id: 'or',      nom: '🥇 Or',       couleur: 0xffd700 },
    { id: 'platine', nom: '💠 Platine',  couleur: 0x4fd1c5 },
    { id: 'diamant', nom: '💎 Diamant',  couleur: 0x3b9cff },
    { id: 'elite',   nom: '🔷 Élite',    couleur: 0x2952e3 },
    { id: 'champion',nom: '👑 Champion', couleur: 0xff5e3a },
    { id: 'unreal',  nom: '🌌 Unreal',   couleur: 0x9b30ff },
  ],

  // Ordre = hiérarchie (du plus haut au plus bas). Les noms de permissions sont ceux de discord.js.
  roles: [
    { id: 'fondateur',   nom: '👑 Fondateur',     couleur: 0xff0044, perms: ['Administrator'], separe: true },
    { id: 'cofondateur', nom: '⚜️ Co-Fondateur',  couleur: 0xff6a00, perms: ['Administrator'], separe: true },
    { id: 'responsable', nom: '🛡️ Responsable',   couleur: 0xf5a623, separe: true, perms: ['ManageGuild','ManageChannels','ManageRoles','ManageMessages','KickMembers','BanMembers','ModerateMembers','ViewAuditLog','MentionEveryone'] },
    { id: 'administrateur', nom: '🔨 Administrateur', couleur: 0xe74c3c, separe: true, perms: ['ManageChannels','ManageRoles','ManageMessages','KickMembers','BanMembers','ModerateMembers','ViewAuditLog'] },
    { id: 'moderateur',  nom: '🔧 Modérateur',    couleur: 0x2ecc71, separe: true, perms: ['ManageMessages','KickMembers','ModerateMembers','MuteMembers','MoveMembers'] },
    { id: 'manager',     nom: '🎯 Manager',       couleur: 0x1abc9c, separe: true, perms: ['ManageEvents','MoveMembers'] },
    { id: 'competitif',  nom: '🏆 Joueur compétitif', couleur: 0xf1c40f },
    { id: 'joueur',      nom: '🎮 Joueur',        couleur: 0x5865f2 },
    { id: 'recrue',      nom: '🤝 Recrue',        couleur: 0x95a5a6 },
    { id: 'bots',        nom: '🤖 Bots',          couleur: 0x607d8b },
    { id: 'notifications', nom: '🔔 Notifications', couleur: 0 },
    { id: 'annonces',    nom: '📢 Annonces',      couleur: 0 },
  ],

  // acces : 'public' (tout le monde, lecture seule), 'membres', 'staff'
  structure: [
    { id: 'cat_accueil', nom: '📌・ACCUEIL', acces: 'public', salons: [
      { id: 'bienvenue', nom: '👋・bienvenue' }, { id: 'reglement', nom: '📜・règlement' },
      { id: 'annonces', nom: '📢・annonces' }, { id: 'planning', nom: '📅・planning' }, { id: 'roles', nom: '🎭・rôles' } ] },
    { id: 'cat_commu', nom: '💬・COMMUNAUTÉ', acces: 'membres', salons: [
      { id: 'general', nom: '💬・général' }, { id: 'mates', nom: '🎮・recherche-mates' }, { id: 'clips', nom: '📸・clips' } ] },
    { id: 'cat_compet', nom: '🏆・COMPÉTITION', acces: 'membres', salons: [
      { id: 'competition', nom: '🏆・compétition' }, { id: 'resultats', nom: '📊・résultats' } ] },
    { id: 'cat_support', nom: '🎫・SUPPORT', acces: 'public', salons: [ { id: 'tickets', nom: '🎫・tickets' } ] },
    { id: 'cat_tickets', nom: '📨・TICKETS OUVERTS', acces: 'staff', salons: [] },
    { id: 'cat_staff', nom: '🔒・STAFF', acces: 'staff', salons: [ { id: 'staff', nom: '🔒・staff' }, { id: 'logs', nom: '📋・logs' } ] },
    { id: 'cat_vocal', nom: '🔊・VOCAUX', acces: 'membres', salons: [ { id: 'vocal_general', nom: '🔊 Général', vocal: true } ] },
    { id: 'cat_equipes', nom: '🛡️・ÉQUIPES', acces: 'staff', salons: [] },
  ],

  ticketTypes: [
    { id: 'recrutement', emoji: '📩', nom: 'Recrutement', desc: 'Rejoindre la team', aide: 'Indique ton pseudo Fortnite, ton âge, ton rang, ton expérience et tes disponibilités.' },
    { id: 'mates', emoji: '🎮', nom: 'Recherche de mates', desc: 'Trouver un coéquipier', aide: 'Précise ton mode de jeu, ton rang et tes horaires.' },
    { id: 'competition', emoji: '🏆', nom: 'Compétition', desc: 'Participer aux tournois', aide: 'Quel tournoi ? Quelle équipe ? Quelle date ?' },
    { id: 'partenariat', emoji: '🤝', nom: 'Partenariat', desc: 'Proposer une collaboration', aide: 'Présente ta structure, ta communauté et ta proposition.' },
    { id: 'signalement', emoji: '⚠️', nom: 'Signalement', desc: 'Signaler un problème', aide: 'Décris les faits, les personnes concernées et ajoute tes preuves (captures).' },
    { id: 'question', emoji: '❓', nom: 'Question', desc: 'Poser une question', aide: 'Pose ta question le plus précisément possible.' },
    { id: 'assistance', emoji: '🛠️', nom: 'Assistance', desc: "Demander de l'aide", aide: 'Explique ce qui bloque et ce que tu as déjà essayé.' },
    { id: 'autre', emoji: '💼', nom: 'Autre', desc: 'Autre demande', aide: 'Détaille ta demande.' },
  ],

  typesEvenement: {
    entrainement: '🏋️ Entraînement', scrim: '⚔️ Scrim', tournoi: '🏆 Tournoi', ranked: '📈 Ranked',
    reunion: '🗣️ Réunion', recrutement: '📩 Recrutement', communautaire: '🎉 Événement communautaire',
  },
  typesAnnonce: {
    publier: { titre: '📢 ANNONCE', couleur: 0x7b2ff7 }, recrutement: { titre: '📩 RECRUTEMENT', couleur: 0x2ecc71 },
    tournoi: { titre: '🏆 TOURNOI', couleur: 0xffd700 }, evenement: { titre: '🎉 ÉVÉNEMENT', couleur: 0x00d4ff },
    important: { titre: '🚨 ANNONCE IMPORTANTE', couleur: 0xed4245 }, maintenance: { titre: '🛠️ MAINTENANCE', couleur: 0xf5a623 },
  },
  reglement: [
    ['1. Respect des membres', 'Courtoisie obligatoire. Aucune insulte, discrimination ou provocation.'],
    ['2. Respect du staff', 'Les décisions du staff sont à respecter. En cas de désaccord, ouvre un ticket.'],
    ['3. Interdiction du harcèlement', 'Harcèlement, menaces et divulgation d’informations privées : tolérance zéro.'],
    ['4. Interdiction du spam', 'Pas de flood, de mentions abusives ni de publicité non autorisée.'],
    ['5. Respect des règles Fortnite', 'Triche, teaming interdit et partage de comptes sont proscrits (règles Epic Games).'],
    ['6. Comportement en vocal', 'Pas de cris ni de bruits parasites. Pas d’enregistrement sans accord.'],
    ['7. Utilisation des salons', 'Chaque salon a son usage : respecte-le. Pas de contenu choquant.'],
    ['8. Sanctions', 'Avertissement, mute, expulsion ou bannissement selon la gravité des faits.'],
  ],
};
