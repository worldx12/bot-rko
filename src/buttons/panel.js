'use strict';
const { UserSelectMenuBuilder } = require('discord.js');
const config = require('../config/config');
const db = require('../database/db');
const { CATEGORIES, menuCategories } = require('../commands/panel');
const info = require('../commands/info');
const { demande } = require('../commands/setup');
const teams = require('../systems/teams');
const mates = require('../systems/mates');
const ranks = require('../systems/ranks');
const stats = require('../systems/stats');
const planning = require('../systems/planning');
const annonces = require('../systems/annonces');
const community = require('../systems/community');
const setup = require('../systems/setup');
const { sauvegarder } = require('../systems/scheduler');
const { exiger } = require('../utils/permissions');
const { ts } = require('../utils/time');
const { Erreur, embed, succes, menu, ligne, bouton, liste } = require('../utils/ui');

const vueTickets = (statut) => embed(statut === 'ouvert' ? '🎫 TICKETS OUVERTS' : '🔒 TICKETS FERMÉS', liste(
  db.all('SELECT * FROM tickets WHERE statut = ? ORDER BY id DESC LIMIT 30', statut).map((t) =>
    `**#${t.id}** ${t.type} · <@${t.auteur_id}> · ${statut === 'ouvert' ? `<#${t.salon_id}> · ${t.pris_par ? `pris par <@${t.pris_par}>` : '⏳ libre'}` : ts(t.ferme, 'R')}`), '*Aucun ticket.*'));
const choisirEvenement = (id, texte) => {
  const l = planning.aVenir();
  if (!l.length) throw new Erreur('Aucun événement à venir.');
  return ligne(menu(id, texte, l.map((e) => ({ label: `#${e.id} ${e.nom}`, value: String(e.id) }))));
};
const options = (o) => Object.entries(o).map(([value, label]) => ({ value, label }));

// Chaque action renvoie [embed, ...rangées]
const ACTIONS = {
  ranks: () => [embed('🏅 Gérer les ranks', 'Choisis un membre.'), ligne(new UserSelectMenuBuilder().setCustomId('panel:rankmembre'))],
  joueurs: (i) => [ranks.tableau(i.guild)],
  equipes: () => [teams.vueListe().setFooter({ text: 'Création et composition : /team' }),
    ligne(bouton('panel:auto:similaire', 'Former : niveaux similaires', 'vert'), bouton('panel:auto:equilibre', 'Former : équilibrées', 'bleu')),
    ...(teams.toutes().length ? [ligne(menu('panel:equipe', 'Gérer une équipe', teams.toutes().map((e) => ({ label: e.nom, value: String(e.id) }))))] : [])],
  mates: (i) => [mates.vue('🎮 JOUEURS DISPONIBLES', mates.chercher(i.user.id))],
  ouverts: () => [vueTickets('ouvert')],
  fermes: () => {
    const l = db.all("SELECT * FROM tickets WHERE transcription IS NOT NULL ORDER BY id DESC LIMIT 25");
    return [vueTickets('ferme'), ...(l.length ? [ligne(menu('panel:transcription', 'Télécharger une transcription', l.map((t) => ({ label: `Ticket #${t.id} — ${t.type}`, value: String(t.id) }))))] : [])];
  },
  gerer: () => {
    const l = db.all("SELECT * FROM tickets WHERE statut = 'ouvert' ORDER BY id LIMIT 25");
    if (!l.length) throw new Erreur('Aucun ticket ouvert.');
    return [embed('🛠️ Gérer les tickets'), ligne(menu('panel:ticket', 'Choisis un ticket', l.map((t) => ({ label: `#${t.id} — ${t.type}`, value: String(t.id) }))))];
  },
  statstickets: () => [stats.tickets()],
  evcreer: () => [embed('📅 Créer un événement', 'Choisis son type.'), ligne(menu('panel:evtype', 'Type', options(config.typesEvenement)))],
  evmodifier: () => [embed('✏️ Modifier un événement'), choisirEvenement('panel:evedit', 'Événement à modifier')],
  evsupprimer: () => [embed('🗑️ Supprimer un événement'), choisirEvenement('panel:evsuppr', 'Événement à supprimer')],
  evliste: () => [planning.vueListe()],
  anpublier: () => [embed('📢 Publier une annonce', 'Pour ajouter une image ou un lien, utilise `/annonce`.'),
    ligne(menu('panel:antype', 'Type d’annonce', Object.entries(config.typesAnnonce).map(([value, t]) => ({ value, label: t.titre }))))],
  anmodifier: () => {
    const l = annonces.recentes();
    if (!l.length) throw new Erreur('Aucune annonce publiée.');
    return [embed('✏️ Modifier une annonce'), ligne(menu('panel:anedit', 'Annonce', l.map((a) => ({ label: `#${a.id} ${a.titre}`, value: String(a.id) }))))];
  },
  anliste: (i) => [annonces.vueListe(i.guild)],
  membres: (i) => [embed('👥 MEMBRES', liste([...i.guild.members.cache.filter((m) => !m.user.bot).values()]
    .sort((a, b) => b.joinedTimestamp - a.joinedTimestamp).map((m) => `<@${m.id}> — ${ranks.rankDe(m)?.nom || 'Non classé'}`)))],
  roles: () => [embed('🎭 Gérer les rôles', 'Choisis un membre.'), ligne(new UserSelectMenuBuilder().setCustomId('panel:rolemembre'))],
  stats: (i) => [stats.serveur(i.guild)],
  recrutements: () => {
    const l = db.all("SELECT id FROM candidatures WHERE statut = 'attente' ORDER BY id LIMIT 25");
    return [community.enAttente(), ligne(bouton('panel:recrut', community.ouvert() ? 'Fermer les recrutements' : 'Ouvrir les recrutements', community.ouvert() ? 'rouge' : 'vert')),
      ...(l.length ? [ligne(menu('panel:candidature', 'Examiner une candidature', l.map((c) => ({ label: `Candidature #${c.id}`, value: String(c.id) }))))] : [])];
  },
  serveur: (i) => {
    const manquants = [...config.roles.filter((r) => !i.guild.roles.cache.has(db.setting('roles', {})[r.id])),
      ...config.structure.flatMap((c) => [c, ...c.salons]).filter((s) => !i.guild.channels.cache.has(db.setting('salons', {})[s.id]))].map((x) => x.nom);
    return [embed('⚙️ Configuration du serveur', manquants.length ? `Éléments manquants :\n${liste(manquants)}` : '✅ Tout est en place.'),
      ligne(bouton('panel:setup', 'Lancer /setup', 'vert'), bouton('panel:republier', 'Republier les panneaux', 'bleu'), bouton('panel:sauvegarde', 'Sauvegarder la base'))];
  },
  salons: () => [embed('📁 Configuration des salons', liste(config.structure.flatMap((c) => c.salons).map((s) => `**${s.nom}** → ${db.setting('salons', {})[s.id] ? `<#${db.setting('salons', {})[s.id]}>` : '—'}`))),
    ligne(menu('panel:fonction', 'Réassigner une fonction à un salon', ['bienvenue', 'reglement', 'annonces', 'planning', 'roles', 'general', 'mates', 'tickets', 'staff', 'logs'].map((v) => ({ value: v, label: v }))))],
  permissions: () => [embed('🔐 Permissions', 'Ajoute ou retire un rôle supplémentaire à un niveau d’accès.\n\n' + Object.entries({ admin: 'Administration', mod: 'Modération', manager: 'Gestion', staff: 'Staff' })
    .map(([k, v]) => `**${v}** : ${(db.setting('perms', {})[k] || []).map((r) => `<@&${r}>`).join(' ') || 'rôles par défaut'}`).join('\n')),
  ligne(menu('panel:niveau', 'Niveau à modifier', options({ admin: 'Administration', mod: 'Modération', manager: 'Gestion', staff: 'Staff' })))],
  logs: () => [info.find((c) => c.vueLogs).vueLogs()],
  statsbot: (i) => [stats.bot(i.client)],
};

const categorieDe = (action) => Object.values(CATEGORIES).find((c) => c.actions.some(([a]) => a === action));

module.exports = {
  async panel(i, action, arg) {
    exiger(i, 'staff');
    if (action === 'auto') { exiger(i, 'manager'); return i.reply(require('../commands/team').proposer(i.guild, i.user.id, 3, arg)); }
    if (action === 'setup') { exiger(i, 'admin'); return i.reply(demande()); }
    if (action === 'sauvegarde') { exiger(i, 'admin'); sauvegarder(); return i.reply(succes('Base sauvegardée dans `data/backups/`.')); }
    if (action === 'republier') {
      exiger(i, 'admin');
      await i.deferReply({ flags: 64 });
      for (const k of Object.keys(setup.panneaux)) await setup.publier(i.guild, k);
      return i.editReply(succes('Panneaux à jour.'));
    }
    if (action === 'recrut') {
      exiger(i, 'manager');
      db.setSetting('recrutement', !community.ouvert());
      return i.reply(succes(`Recrutements **${community.ouvert() ? 'ouverts' : 'fermés'}**.`));
    }
    const cat = categorieDe(action);
    if (!cat) throw new Erreur('Action inconnue.');
    exiger(i, cat.niveau);
    const [e, ...rangees] = ACTIONS[action](i);
    const sous = ligne(...cat.actions.map(([a, label]) => bouton(`panel:${a}`, label, a === action ? 'bleu' : 'gris')));
    return i.update({ embeds: [e], components: [menuCategories(), sous, ...rangees].slice(0, 5) });
  },
};
