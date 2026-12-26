'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ranks = require('../systems/ranks');
const { salon } = require('../systems/logs');
const { peut, roleId } = require('../utils/permissions');
const { Erreur, embed, succes, prive, bouton, ligne, liste } = require('../utils/ui');

const optRank = (o, requis = true) => o.setName('rang').setDescription('Rang Fortnite').setRequired(requis).addChoices(...ranks.choix());

module.exports = [{
  data: new SlashCommandBuilder().setName('rank').setDescription('Gérer les rangs Fortnite')
    .addSubcommand((s) => s.setName('voir').setDescription('Consulter un rang').addUserOption((o) => o.setName('membre').setDescription('Membre')))
    .addSubcommand((s) => s.setName('choisir').setDescription('Choisir ton rang').addStringOption((o) => optRank(o)))
    .addSubcommand((s) => s.setName('modifier').setDescription('Modifier un rang (validation du staff requise)').addStringOption((o) => optRank(o))
      .addUserOption((o) => o.setName('membre').setDescription('Membre (staff uniquement)')))
    .addSubcommand((s) => s.setName('membres').setDescription('Membres d’un rang').addStringOption((o) => optRank(o))),
  async execute(i) {
    const sous = i.options.getSubcommand();
    const id = i.options.getString('rang');
    if (sous === 'voir') {
      const m = i.options.getMember('membre') || i.member;
      return i.reply(prive(embed('🏅 Rang', `<@${m.id}> : **${ranks.rankDe(m)?.nom || 'Non classé'}**`)));
    }
    if (sous === 'membres') {
      const role = i.guild.roles.cache.get(roleId(id));
      return i.reply(prive(embed(ranks.rank(id).nom, liste([...(role?.members.values() || [])].map((m) => `<@${m.id}>`), '*Aucun membre.*'))));
    }
    if (sous === 'choisir') {
      if (ranks.rankDe(i.member)) throw new Erreur('Tu as déjà un rang : utilise `/rank modifier`.');
      await ranks.definir(i.member, id);
      return i.reply(succes(`Ton rang est maintenant **${ranks.rank(id).nom}**.`));
    }
    const cible = i.options.getMember('membre') || i.member;
    if (peut(i.member, 'staff')) {
      await ranks.definir(cible, id);
      return i.reply(succes(`Rang de <@${cible.id}> : **${ranks.rank(id).nom}**.`));
    }
    if (cible.id !== i.user.id) throw new Erreur('Seul le staff peut modifier le rang d’un autre membre.');
    const c = salon(i.guild, 'staff');
    if (!c) throw new Erreur('Salon staff non configuré : lance `/setup`.');
    await c.send({ embeds: [embed('🏅 Demande de changement de rang', `<@${i.user.id}> : ${ranks.rankDe(i.member)?.nom || 'Non classé'} → **${ranks.rank(id).nom}**`)],
      components: [ligne(bouton(`rank:ok:${i.user.id}:${id}`, 'Accepter', 'vert'), bouton(`rank:non:${i.user.id}:${id}`, 'Refuser', 'rouge'))] });
    return i.reply(succes('Demande envoyée au staff.'));
  },
}, {
  data: new SlashCommandBuilder().setName('rankboard').setDescription('Membres classés par rang'),
  execute: (i) => i.reply({ embeds: [ranks.tableau(i.guild)] }),
}];
