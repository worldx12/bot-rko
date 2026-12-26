'use strict';
const { UserSelectMenuBuilder } = require('discord.js');
const tickets = require('../systems/tickets');
const mates = require('../systems/mates');
const planning = require('../systems/planning');
const community = require('../systems/community');
const { exiger, peut } = require('../utils/permissions');
const { Erreur, embed, succes, prive, bouton, ligne } = require('../utils/ui');

module.exports = {
  async ticket(i, action, id) {
    if (action === 'fermer') {
      if (!tickets.peutFermer(i.member, tickets.ticket(id))) throw new Erreur('Tu ne peux pas fermer ce ticket.');
      return i.reply(prive(embed('🔒 Fermer le ticket ?', 'Une transcription sera générée.'),
        [ligne(bouton(`ticket:confirmer:${id}`, 'Confirmer la fermeture', 'rouge'), bouton('ticket:annuler', 'Annuler'))]));
    }
    if (action === 'annuler') return i.update({ embeds: [embed('Fermeture annulée')], components: [] });
    if (action === 'confirmer') {
      await i.update({ embeds: [embed('⏳ Fermeture et transcription…')], components: [] });
      return tickets.fermer(i.member, id);
    }
    if (action === 'prendre') {
      tickets.prendre(i.member, id);
      const annonce = { embeds: [embed('🙋 Ticket pris en charge', `<@${i.user.id}> s’occupe de ta demande.`)] };
      const salonTicket = tickets.ticket(id).salon_id;
      if (i.channelId === salonTicket) return i.reply(annonce);
      await i.guild.channels.cache.get(salonTicket)?.send(annonce);     // depuis le /panel
      return i.reply(succes('Ticket pris en charge.'));
    }
    if (!peut(i.member, 'staff')) throw new Erreur('Seul le staff peut ajouter un membre.');
    return i.reply(prive(embed('➕ Ajouter un membre'), [ligne(new UserSelectMenuBuilder().setCustomId(`ticket:membre:${id}`).setPlaceholder('Choisis un membre'))]));
  },
  async mate(i, action, a, b) {
    if (action === 'rejoindre') {
      mates.rejoindre(a, i.user.id);
      await i.reply(succes('Demande envoyée ! Le joueur est prévenu.'));
      return i.channel.send({ content: `🎮 <@${a}>, <@${i.user.id}> veut jouer avec toi !`, allowedMentions: { users: [a, i.user.id] } });
    }
    if (action === 'fin') {
      if (i.user.id !== a && !peut(i.member, 'mod')) throw new Erreur('Ce n’est pas ton annonce.');
      await i.deferReply({ flags: 64 });
      await mates.cloturer(i.guild, a);
      return i.editReply(succes('Recherche terminée.'));
    }
    // Invitation (message privé ou salon) : a = invitant, b = invité
    if (i.user.id !== b) throw new Erreur('Cette invitation ne t’est pas destinée.');
    await i.update({ embeds: [embed('🎮 Invitation', `<@${a}> — ${action === 'ok' ? '✅ Acceptée' : '❌ Refusée'}`)], components: [] });
    const invitant = await i.client.users.fetch(a).catch(() => null);
    return invitant?.send({ embeds: [embed('🎮 Réponse à ton invitation', `<@${b}> (${i.user.username}) a **${action === 'ok' ? 'accepté' : 'refusé'}**.`)] }).catch(() => {});
  },
  async plan(i, action, id) {
    await i.deferReply({ flags: 64 });
    if (action === 'supprimer') {
      exiger(i, 'manager');
      const e = await planning.supprimer(i.guild, id);
      return i.editReply(succes(`**${e.nom}** supprimé.`));
    }
    if (action === 'rejoindre') planning.rejoindre(id, i.user.id);
    else planning.quitter(id, i.user.id);
    await planning.rafraichir(i.guild, id);
    return i.editReply(succes(action === 'rejoindre' ? 'Inscription enregistrée.' : 'Tu es désinscrit.'));
  },
  async vote(i, action, id, choix) { return i.update(community.voter(id, i.user.id, choix)); },
  async give(i, action, id) {
    const g = community.entrer(id, i.user.id);
    return i.update(community.carteGiveaway(g));
  },
  async cand(i, action, id) {
    exiger(i, 'manager');
    await i.deferUpdate();
    await community.traiter(i.guild, id, action === 'ok', i.user.id);
    await i.editReply(community.carteCandidature(id));
  },
};
