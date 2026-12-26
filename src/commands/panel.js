'use strict';
const { SlashCommandBuilder } = require('discord.js');
const { exiger } = require('../utils/permissions');
const { embed, menu, ligne, prive } = require('../utils/ui');

const CATEGORIES = {
  fortnite: { label: 'Gestion Fortnite', emoji: '🎮', niveau: 'staff', actions: [['ranks', 'Gérer les ranks'], ['joueurs', 'Voir les joueurs'], ['equipes', 'Gérer les équipes'], ['mates', 'Rechercher des mates']] },
  support: { label: 'Gestion support', emoji: '🎫', niveau: 'staff', actions: [['ouverts', 'Tickets ouverts'], ['fermes', 'Tickets fermés'], ['gerer', 'Gérer les tickets'], ['statstickets', 'Statistiques']] },
  planning: { label: 'Gestion planning', emoji: '📅', niveau: 'manager', actions: [['evcreer', 'Créer'], ['evmodifier', 'Modifier'], ['evsupprimer', 'Supprimer'], ['evliste', 'Prochains événements']] },
  annonces: { label: 'Gestion annonces', emoji: '📢', niveau: 'manager', actions: [['anpublier', 'Publier'], ['anmodifier', 'Modifier'], ['anliste', 'Voir les annonces']] },
  membres: { label: 'Gestion membres', emoji: '👥', niveau: 'staff', actions: [['membres', 'Voir les membres'], ['roles', 'Gérer les rôles'], ['stats', 'Statistiques'], ['recrutements', 'Recrutements']] },
  admin: { label: 'Administration', emoji: '⚙️', niveau: 'admin', actions: [['serveur', 'Serveur'], ['salons', 'Salons'], ['permissions', 'Permissions'], ['logs', 'Logs'], ['statsbot', 'Stats du bot']] },
};
const menuCategories = () => ligne(menu('panel:cat', '🧭 Choisis une catégorie', Object.entries(CATEGORIES).map(([value, c]) => ({ value, label: c.label, emoji: c.emoji }))));
const accueil = () => embed('⚡ PANEL DE CONTRÔLE', 'Ton centre de commandement. Choisis une catégorie ci-dessous.\n\n' + Object.values(CATEGORIES).map((c) => `${c.emoji} **${c.label}**`).join('\n'));

module.exports = {
  CATEGORIES, menuCategories, accueil,
  data: new SlashCommandBuilder().setName('panel').setDescription('Tableau de bord interactif de la team'),
  async execute(i) { exiger(i, 'staff'); await i.reply(prive(accueil(), [menuCategories()])); },
};
