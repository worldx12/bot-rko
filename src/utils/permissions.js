'use strict';
const { PermissionFlagsBits } = require('discord.js');
const { setting } = require('../database/db');
const { Erreur } = require('./ui');

const NIVEAUX = {
  admin: ['fondateur', 'cofondateur', 'responsable', 'administrateur'],
  mod: ['fondateur', 'cofondateur', 'responsable', 'administrateur', 'moderateur'],
  manager: ['fondateur', 'cofondateur', 'responsable', 'administrateur', 'manager'],
  staff: ['fondateur', 'cofondateur', 'responsable', 'administrateur', 'moderateur', 'manager'],
};
const roleId = (cle) => setting('roles', {})[cle];
// Rôles donnant un niveau = rôles créés par /setup + rôles ajoutés depuis /panel
const rolesDuNiveau = (niveau) => [...new Set([...NIVEAUX[niveau].map(roleId), ...(setting('perms', {})[niveau] || [])].filter(Boolean))];

const peut = (member, niveau) =>
  member.permissions.has(PermissionFlagsBits.Administrator) || rolesDuNiveau(niveau).some((id) => member.roles.cache.has(id));

const exiger = (interaction, niveau) => {
  if (!peut(interaction.member, niveau)) throw new Erreur(`Accès refusé : réservé au niveau **${niveau}**.`);
};

// Empêche d'agir sur quelqu'un de même rang ou supérieur
const verifierHierarchie = (auteur, cible, moi) => {
  if (!cible) return;
  const g = auteur.guild;
  if (cible.id === auteur.id) throw new Erreur('Tu ne peux pas te cibler toi-même.');
  if (cible.id === g.ownerId) throw new Erreur('Impossible d’agir sur le propriétaire du serveur.');
  if (auteur.id !== g.ownerId && auteur.roles.highest.comparePositionTo(cible.roles.highest) <= 0)
    throw new Erreur('Ce membre a un rôle égal ou supérieur au tien.');
  if (moi && moi.roles.highest.comparePositionTo(cible.roles.highest) <= 0)
    throw new Erreur('Mon rôle est trop bas : place le rôle du bot au-dessus de celui de ce membre.');
};

// Rôle attribuable par un humain via le panel (bloque l'escalade de privilèges)
const DANGEREUSES = ['Administrator', 'ManageGuild', 'ManageRoles', 'ManageChannels', 'ManageWebhooks', 'BanMembers', 'KickMembers', 'ModerateMembers', 'ManageMessages', 'MentionEveryone'];
const verifierRole = (auteur, role) => {
  if (role.managed || role.id === role.guild.id) throw new Erreur('Ce rôle ne peut pas être attribué.');
  if (!role.editable) throw new Erreur('Ce rôle est au-dessus du mien : monte le rôle du bot.');
  if (auteur.id === role.guild.ownerId) return;
  if (auteur.roles.highest.comparePositionTo(role) <= 0) throw new Erreur('Tu ne peux gérer que des rôles inférieurs au tien.');
  if (!auteur.permissions.has(PermissionFlagsBits.Administrator) && DANGEREUSES.some((p) => role.permissions.has(PermissionFlagsBits[p])))
    throw new Erreur('Seul un administrateur peut attribuer un rôle avec des permissions sensibles.');
};

module.exports = { peut, exiger, rolesDuNiveau, roleId, verifierHierarchie, verifierRole, NIVEAUX };
