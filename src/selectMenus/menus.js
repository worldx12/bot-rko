'use strict';
const { ChannelSelectMenuBuilder, RoleSelectMenuBuilder, ChannelType, AttachmentBuilder } = require('discord.js');
const fs = require('node:fs');
const config = require('../config/config');
const db = require('../database/db');
const { CATEGORIES, menuCategories } = require('../commands/panel');
const { gerer } = require('../commands/planning');
const tickets = require('../systems/tickets');
const teams = require('../systems/teams');
const ranks = require('../systems/ranks');
const planning = require('../systems/planning');
const annonces = require('../systems/annonces');
const community = require('../systems/community');
const setup = require('../systems/setup');
const { log } = require('../systems/logs');
const { exiger, verifierRole, verifierHierarchie } = require('../utils/permissions');
const { Erreur, embed, succes, prive, menu, ligne, bouton } = require('../utils/ui');

module.exports = {
  async ticket(i, action, id) {
    if (action === 'membre') {
      await i.deferUpdate();
      await tickets.ajouter(i.member, id, i.values[0]);
      return i.editReply({ embeds: [embed('✅ Membre ajouté')], components: [] });
    }
    await i.deferReply({ flags: 64 });
    await i.message.edit({ components: setup.panneaux.tickets().components }).catch(() => {});   // réinitialise le menu
    const c = await tickets.ouvrir(i.guild, i.user, i.values[0]);
    return i.editReply(succes(`Ton ticket est prêt : <#${c.id}>`));
  },
  async role(i) {
    if (ranks.rankDe(i.member)) throw new Erreur('Tu as déjà un rang : utilise `/rank modifier`.');
    await i.deferReply({ flags: 64 });
    await ranks.definir(i.member, i.values[0]);
    return i.editReply(succes(`Rang défini : **${ranks.rank(i.values[0]).nom}**`));
  },
  async panel(i, action, arg) {
    exiger(i, 'staff');
    const v = i.values[0];
    const maj = (e, ...r) => i.update({ embeds: [e], components: [menuCategories(), ...r] });

    if (action === 'cat') {
      const c = CATEGORIES[v];
      exiger(i, c.niveau);
      return maj(embed(`${c.emoji} ${c.label}`, 'Choisis une action.'), ligne(...c.actions.map(([a, l]) => bouton(`panel:${a}`, l))));
    }
    // Ranks
    if (action === 'rankmembre') return maj(embed('🏅 Nouveau rang', `Pour <@${v}>`), ligne(menu(`panel:rankset:${v}`, 'Rang', config.ranks.map((r) => ({ value: r.id, label: r.nom })))));
    if (action === 'rankset') {
      await i.deferUpdate();
      await ranks.definir(await i.guild.members.fetch(arg), v);
      return i.editReply({ embeds: [embed('✅ Rang mis à jour', `<@${arg}> → ${ranks.rank(v).nom}`)], components: [menuCategories()] });
    }
    // Équipes
    if (action === 'equipe') return maj(teams.fiche(i.guild, v), ligne(menu(`panel:equipeact:${v}`, 'Action', [{ value: 'vocal', label: 'Créer / réparer le vocal' }, { value: 'supprimer', label: 'Supprimer l’équipe' }])));
    if (action === 'equipeact') {
      exiger(i, 'manager');
      await i.deferUpdate();
      const e = teams.equipe(arg);
      if (v === 'vocal') await teams.creerVocal(i.guild, e.id); else await teams.supprimer(i.guild, e.id);
      return i.editReply({ embeds: [embed('✅ Fait', `${e.nom} : ${v === 'vocal' ? 'vocal prêt' : 'supprimée'}`)], components: [menuCategories()] });
    }
    // Tickets
    if (action === 'ticket') {
      const t = tickets.ticket(v);
      return maj(embed(`🎫 Ticket #${t.id}`, `Salon : <#${t.salon_id}>\nAuteur : <@${t.auteur_id}>`),
        ligne(bouton(`ticket:prendre:${t.id}`, 'Prendre en charge', 'vert'), bouton(`ticket:ajouter:${t.id}`, 'Ajouter un membre', 'bleu'), bouton(`ticket:fermer:${t.id}`, 'Fermer', 'rouge')));
    }
    if (action === 'transcription') {
      const t = tickets.ticket(v, false);
      if (!t.transcription || !fs.existsSync(t.transcription)) throw new Erreur('Transcription introuvable.');
      return i.reply({ ...prive(embed(`📄 Ticket #${t.id}`)), files: [new AttachmentBuilder(t.transcription)] });
    }
    // Planning
    if (action === 'evtype') { exiger(i, 'manager'); return i.showModal(planning.formulaire(`plan:creer:${v}:${i.user.id}`)); }
    if (action === 'evedit') { const e = planning.evenement(v); gerer(i, e); return i.showModal(planning.formulaire(`plan:modifier:${e.id}::`, e)); }
    if (action === 'evsuppr') {
      exiger(i, 'manager');
      return maj(embed('🗑️ Confirmer la suppression', planning.evenement(v).nom, config.couleurs.alerte), ligne(bouton(`plan:supprimer:${v}`, 'Supprimer', 'rouge')));
    }
    // Annonces
    if (action === 'antype') {
      exiger(i, 'manager');
      const salon = db.setting('salons', {}).annonces;
      if (!salon) throw new Erreur('Lance d’abord `/setup`.');
      return i.showModal(annonces.formulaire(annonces.brouillon({ type: v, auteur: i.user.id, salon })));
    }
    if (action === 'anedit') { exiger(i, 'manager'); const a = annonces.annonce(v); return i.showModal(annonces.formulaire(a.id, a)); }
    // Recrutement
    if (action === 'candidature') return i.reply({ ...community.carteCandidature(v), flags: 64 });
    // Rôles
    if (action === 'rolemembre') {
      exiger(i, 'admin');
      return maj(embed('🎭 Rôle à ajouter ou retirer', `Membre : <@${v}>`), ligne(new RoleSelectMenuBuilder().setCustomId(`panel:roleset:${v}`)));
    }
    if (action === 'roleset') {
      exiger(i, 'admin');
      await i.deferUpdate();
      const role = i.guild.roles.cache.get(v), m = await i.guild.members.fetch(arg);
      verifierRole(i.member, role);
      if (m.id !== i.user.id) verifierHierarchie(i.member, m);
      const a = m.roles.cache.has(v);
      await m.roles[a ? 'remove' : 'add'](role);
      await log(i.guild, 'Rôles', `<@&${v}> ${a ? 'retiré de' : 'ajouté à'} <@${arg}> par <@${i.user.id}>`);
      return i.editReply({ embeds: [embed('✅ Rôle mis à jour', `<@&${v}> ${a ? 'retiré de' : 'ajouté à'} <@${arg}>`)], components: [menuCategories()] });
    }
    // Administration
    exiger(i, 'admin');
    if (action === 'fonction') return maj(embed('📁 Nouveau salon', `Fonction : **${v}**`), ligne(new ChannelSelectMenuBuilder().setCustomId(`panel:salonset:${v}`).addChannelTypes(ChannelType.GuildText)));
    if (action === 'salonset') { db.setSetting('salons', { ...db.setting('salons', {}), [arg]: v }); return maj(embed('✅ Salon enregistré', `**${arg}** → <#${v}>\nPense à « Republier les panneaux » si besoin.`)); }
    if (action === 'niveau') return maj(embed('🔐 Rôle à ajouter ou retirer', `Niveau : **${v}**`), ligne(new RoleSelectMenuBuilder().setCustomId(`panel:permset:${v}`)));
    if (action === 'permset') {
      // Seul un administrateur Discord peut élargir les accès
      if (!i.member.permissions.has('Administrator')) throw new Erreur('Réservé aux administrateurs Discord.');
      if (v === i.guild.id) throw new Erreur('Impossible avec @everyone.');
      const p = db.setting('perms', {});
      const l = p[arg] || [];
      db.setSetting('perms', { ...p, [arg]: l.includes(v) ? l.filter((x) => x !== v) : [...l, v] });
      await i.deferUpdate();
      await log(i.guild, 'Permissions', `Niveau ${arg} : <@&${v}> ${l.includes(v) ? 'retiré' : 'ajouté'} par <@${i.user.id}>`);
      return i.editReply({ embeds: [embed('✅ Permissions mises à jour')], components: [menuCategories()] });
    }
    throw new Erreur('Action inconnue.');
  },
};
