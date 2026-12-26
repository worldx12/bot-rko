'use strict';
const config = require('../config/config');
const { salon, log } = require('../systems/logs');
const { roleId } = require('../utils/permissions');
const { embed } = require('../utils/ui');
const mates = require('../systems/mates');

const ici = (m) => m.guild?.id === process.env.GUILD_ID;
module.exports = [{
  name: 'guildMemberAdd',
  async execute(m) {
    if (!ici(m)) return;
    if (m.user.bot) return roleId('bots') && m.roles.add(roleId('bots')).catch(() => {});
    const regle = salon(m.guild, 'reglement');
    await salon(m.guild, 'bienvenue')?.send({ content: `<@${m.id}>`, allowedMentions: { users: [m.id] },
      embeds: [embed('👋 BIENVENUE', `Bienvenue <@${m.id}> chez **${config.teamName}** !\nAccepte le règlement${regle ? ` dans <#${regle.id}>` : ''} pour accéder au serveur.`).setThumbnail(m.displayAvatarURL())] }).catch(console.error);
    await log(m.guild, 'Arrivée', `<@${m.id}> (${m.user.username})`);
  },
}, {
  name: 'guildMemberRemove',
  async execute(m) {
    if (!ici(m)) return;
    await mates.cloturer(m.guild, m.id);
    await log(m.guild, 'Départ', `<@${m.id}> (${m.user.username})`);
  },
}, {
  name: 'messageDelete',
  async execute(m) {
    if (!ici(m) || m.partial || m.author.bot || salon(m.guild, 'logs')?.id === m.channelId) return;
    await log(m.guild, 'Message supprimé', `<@${m.author.id}> dans <#${m.channelId}> : ${m.content.slice(0, 500) || '(sans texte)'}`);
  },
}, {
  name: 'guildBanAdd',
  execute: async (b) => ici(b) && log(b.guild, 'Bannissement', `<@${b.user.id}> (${b.user.username})`),
}, {
  name: 'channelDelete',
  execute(c) {   // ticket supprimé à la main : on le clôt pour ne pas bloquer son auteur
    if (ici(c)) require('../database/db').run("UPDATE tickets SET statut = 'ferme', ferme = ? WHERE salon_id = ? AND statut = 'ouvert'", Date.now(), c.id);
  },
}];
