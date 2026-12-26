'use strict';
const setup = require('../systems/setup');
const teams = require('../systems/teams');
const ranks = require('../systems/ranks');
const db = require('../database/db');
const { exiger, roleId } = require('../utils/permissions');
const { log } = require('../systems/logs');
const { Erreur, embed, succes } = require('../utils/ui');

const vider = (e) => ({ embeds: [e], components: [] });

module.exports = {
  async setup(i, action) {
    if (action === 'non') return i.update(vider(embed('Configuration annulée')));
    exiger(i, 'admin');
    await i.update(vider(embed('⏳ Configuration en cours…', 'Cela peut prendre une minute.')));
    const b = await setup.executer(i.guild);
    return i.editReply(vider(embed('✅ SERVEUR CONFIGURÉ', `**${b.roles}** rôles créés · **${b.salons}** salons créés · **${b.reutilises}** éléments réutilisés.\n\n➡️ Donne-toi le rôle **👑 Fondateur** et attribue les rôles à ton staff.`)));
  },
  async regle(i) {
    const role = roleId('joueur');
    if (!role) throw new Erreur('Rôle Joueur non configuré : lance `/setup`.');
    if (i.member.roles.cache.has(role)) return i.reply(succes('Tu as déjà accepté le règlement.'));
    await i.member.roles.add(role);
    return i.reply(succes('Règlement accepté, bienvenue dans la team ! 🎮'));
  },
  async role(i, cle) {
    const id = roleId(cle);
    if (!['notifications', 'annonces'].includes(cle) || !id) throw new Erreur('Rôle non configuré.');
    const a = i.member.roles.cache.has(id);
    await i.member.roles[a ? 'remove' : 'add'](id);
    return i.reply(succes(`Rôle <@&${id}> ${a ? 'retiré' : 'ajouté'}.`));
  },
  async rank(i, action, userId, rankId) {
    exiger(i, 'staff');
    await i.deferUpdate();
    if (action === 'ok') await ranks.definir(await i.guild.members.fetch(userId), rankId);
    await i.editReply(vider(embed('🏅 Demande de rang', `<@${userId}> → ${ranks.rank(rankId).nom}\n${action === 'ok' ? '✅ Acceptée' : '❌ Refusée'} par <@${i.user.id}>`)));
  },
  async team(i) {
    exiger(i, 'manager');
    const groupes = db.setting(`proposition:${i.user.id}`);
    if (!groupes) throw new Erreur('Proposition expirée.');
    db.setSetting(`proposition:${i.user.id}`, null);
    await i.update(vider(embed('⏳ Création des équipes…')));
    const faites = [], ignorees = [];
    let n = 1;
    for (const ids of groupes) {
      while (db.get('SELECT 1 FROM equipes WHERE nom = ?', `Escouade ${n}`)) n++;
      try {
        const id = teams.creer(`Escouade ${n}`, ids);
        await teams.creerVocal(i.guild, id);
        faites.push(`Escouade ${n}`);
      } catch (e) { ignorees.push(e.message); }
    }
    await log(i.guild, 'Équipes', `Équipes auto : ${faites.join(', ') || 'aucune'} (par <@${i.user.id}>)`);
    await i.editReply(vider(embed('✅ Équipes créées', [faites.join(', '), ...ignorees].filter(Boolean).join('\n'))));
  },
};
