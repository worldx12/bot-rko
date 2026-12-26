'use strict';
const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const config = require('../config/config');
const db = require('../database/db');
const { NIVEAUX } = require('../utils/permissions');
const { Erreur, embed, bouton, ligne, menu } = require('../utils/ui');
const { salon, log } = require('./logs');

const panneaux = {
  reglement: () => ({
    embeds: [embed('📜 RÈGLEMENT DE LA TEAM', 'Lis attentivement puis accepte pour accéder au serveur.')
      .addFields(config.reglement.map(([name, value]) => ({ name, value })))],
    components: [ligne(bouton('regle:accepter', "J'accepte le règlement", 'vert', '✅'))],
  }),
  tickets: () => ({
    embeds: [embed('🎫 SUPPORT DE LA TEAM', 'Bienvenue dans le support officiel de la team ! Sélectionne la raison de ton ticket et notre équipe te répondra rapidement.')],
    components: [ligne(menu('ticket:ouvrir', '📨 Choisis la raison de ton ticket',
      config.ticketTypes.map((t) => ({ label: t.nom, value: t.id, emoji: t.emoji, description: t.desc }))))],
  }),
  roles: () => ({
    embeds: [embed('🎭 TES RÔLES', 'Choisis tes notifications et ton rang Fortnite.\n*Pour changer un rang déjà défini : `/rank modifier`.*')],
    components: [
      ligne(bouton('role:notifications', 'Notifications', 'gris', '🔔'), bouton('role:annonces', 'Annonces', 'gris', '📢')),
      ligne(menu('role:rank', '🏅 Choisis ton rang', config.ranks.map((r) => ({ label: r.nom, value: r.id })))),
    ],
  }),
};

// Publie un panneau, ou met à jour celui qui existe déjà (jamais de doublon)
async function publier(guild, cle) {
  const c = salon(guild, cle);
  if (!c) throw new Erreur(`Salon « ${cle} » non configuré : lance \`/setup\`.`);
  const memo = db.setting('panneaux', {});
  const ancien = memo[cle]?.salon === c.id ? await c.messages.fetch(memo[cle].message).catch(() => null) : null;
  const msg = ancien ? await ancien.edit(panneaux[cle]()) : await c.send(panneaux[cle]());
  db.setSetting('panneaux', { ...memo, [cle]: { salon: c.id, message: msg.id } });
  return msg;
}

function permsSalon(guild, acces, roles, lectureSeule) {
  const voir = [P.ViewChannel, P.ReadMessageHistory];
  const staff = NIVEAUX.staff.map((k) => roles[k]).filter(Boolean);
  const membres = ['joueur', 'recrue', 'competitif'].map((k) => roles[k]).filter(Boolean);
  const tous = { id: guild.roles.everyone.id, allow: [], deny: [] };
  if (lectureSeule) tous.deny.push(P.SendMessages);
  const out = [tous, { id: guild.members.me.id, allow: [...voir, P.SendMessages, P.ManageChannels, P.Connect] }];
  if (acces === 'staff' || (acces === 'membres' && config.verrouillerAvantReglement)) {
    tous.deny.push(P.ViewChannel);
    for (const id of acces === 'staff' ? staff : [...staff, ...membres]) out.push({ id, allow: [...voir, P.Connect] });
  }
  if (lectureSeule) for (const id of staff) {
    const o = out.find((x) => x.id === id);
    if (o) o.allow.push(P.SendMessages); else out.push({ id, allow: [P.SendMessages] });
  }
  return out;
}

let enCours = false;
async function executer(guild) {
  if (enCours) throw new Erreur('Une configuration est déjà en cours.');
  if (!guild.members.me.permissions.has(P.Administrator)) throw new Erreur('J’ai besoin de la permission **Administrateur** pour configurer le serveur.');
  enCours = true;
  const bilan = { roles: 0, salons: 0, reutilises: 0 };
  try {
    await guild.roles.fetch();
    await guild.channels.fetch();
    const roles = db.setting('roles', {});
    // Ordre de création = hiérarchie (chaque nouveau rôle passe sous les précédents)
    const parId = (id) => config.roles.find((r) => r.id === id);
    const ordre = [
      ...['fondateur', 'cofondateur', 'responsable', 'administrateur', 'moderateur', 'manager'].map(parId),
      ...[...config.ranks].reverse(),
      ...['competitif', 'joueur', 'recrue', 'bots', 'notifications', 'annonces'].map(parId),
    ];
    for (const def of ordre) {
      let role = guild.roles.cache.get(roles[def.id]) || guild.roles.cache.find((r) => r.name === def.nom);
      if (role) bilan.reutilises++;
      else {
        role = await guild.roles.create({ name: def.nom, colors: { primaryColor: def.couleur }, hoist: !!def.separe,
          permissions: [...(def.perms || []).map((p) => P[p]), ...basePerms(guild)], reason: '/setup' });
        bilan.roles++;
      }
      roles[def.id] = role.id;
      db.setSetting('roles', roles);
    }

    const salons = db.setting('salons', {});
    const obtenir = async (def, type, parent, overwrites) => {
      let c = guild.channels.cache.get(salons[def.id]) ||
        guild.channels.cache.find((x) => x.type === type && x.name.toLowerCase() === def.nom.toLowerCase() && (!parent || x.parentId === parent));
      if (c) bilan.reutilises++;
      else {
        c = await guild.channels.create({ name: def.nom, type, parent, permissionOverwrites: overwrites, reason: '/setup' });
        bilan.salons++;
      }
      salons[def.id] = c.id;
      db.setSetting('salons', salons);
      return c;
    };
    for (const cat of config.structure) {
      const parent = await obtenir(cat, ChannelType.GuildCategory, null, permsSalon(guild, cat.acces, roles, false));
      for (const s of cat.salons) {
        const lectureSeule = ['cat_accueil', 'cat_support'].includes(cat.id) || s.id === 'resultats';
        await obtenir(s, s.vocal ? ChannelType.GuildVoice : ChannelType.GuildText, parent.id, permsSalon(guild, cat.acces, roles, lectureSeule));
      }
    }
    for (const cle of Object.keys(panneaux)) await publier(guild, cle);
    await guild.members.me.roles.add(roles.bots).catch(() => {});
    db.setSetting('configure', Date.now());
    await log(guild, 'Configuration', `Serveur configuré : ${bilan.roles} rôles et ${bilan.salons} salons créés.`);
    return bilan;
  } finally { enCours = false; }
}
// Les rôles créés reprennent les permissions de @everyone, pour ne rien retirer
const basePerms = (guild) => [guild.roles.everyone.permissions.bitfield];

module.exports = { executer, publier, panneaux, permsSalon };
