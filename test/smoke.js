'use strict';
// Test hors-ligne : faux serveur Discord + vrais gestionnaires du bot.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'botfn-'));
process.env.GUILD_ID = 'G';
const { Collection, PermissionsBitField, ChannelType } = require('discord.js');
const config = require('../src/config/config');
const { traiter, commandes } = require('../src/interactions/router');
const db = require('../src/database/db');

let seq = 100;
const nid = () => String(seq++);
const erreurs = [];
const verifierPayload = (p) => {
  if (!p || typeof p === 'string') return p;
  for (const e of p.embeds || []) e.toJSON?.();
  assert.ok((p.components || []).length <= 5, 'plus de 5 rangées');
  const ids = [];
  for (const r of p.components || []) for (const c of (r.toJSON?.() || r).components) if (c.custom_id) ids.push(c.custom_id);
  assert.equal(new Set(ids).size, ids.length, `customId en double : ${ids}`);
  for (const id of ids) assert.ok(id.length <= 100);
  return p;
};
const message = (salon, p) => {
  const m = { id: nid(), url: 'https://discord.com/x', createdTimestamp: Date.now(), author: { id: 'BOT', tag: 'bot', bot: true },
    content: p.content || '', embeds: (p.embeds || []).map((e) => e.data || e), attachments: new Collection(), components: p.components,
    edit: async (q) => { verifierPayload(q); return m; } };
  salon.historique.set(m.id, m);
  return m;
};
const guild = { id: 'G', name: 'Test', ownerId: 'owner', memberCount: 9, createdTimestamp: 0, iconURL: () => null };
guild.roles = { cache: new Collection() };
const role = (id, name, position, perms = 0n) => {
  const r = { id, name, position, guild, managed: false, editable: true, permissions: new PermissionsBitField(perms),
    comparePositionTo: (o) => r.position - o.position, get members() { return guild.members.cache.filter((m) => m.roles.cache.has(id)); } };
  guild.roles.cache.set(id, r);
  return r;
};
guild.roles.everyone = role('G', '@everyone', 0);
guild.roles.fetch = async () => {};
guild.roles.create = async (o) => role(nid(), o.name, 1, o.permissions.reduce((a, b) => a | b, 0n));
guild.channels = { cache: new Collection(), fetch: async () => {} };
guild.channels.create = async (o) => {
  const c = { id: nid(), name: o.name, type: o.type ?? ChannelType.GuildText, parentId: o.parent || null, historique: new Collection() };
  c.send = async (p) => message(c, verifierPayload(p));
  c.messages = { fetch: async (q) => (typeof q === 'string' ? c.historique.get(q) || Promise.reject(new Error('404')) : new Collection([...c.historique].reverse())) };
  c.permissionOverwrites = { edit: async () => {} };
  c.edit = async () => c;
  c.delete = async () => guild.channels.cache.delete(c.id);
  guild.channels.cache.set(c.id, c);
  return c;
};
guild.members = { cache: new Collection() };
const membre = (id, admin = false) => {
  const roles = new Collection();
  const m = { id, guild, displayName: id, joinedTimestamp: Date.now(), user: { id, username: id, bot: false, createdTimestamp: 0, displayAvatarURL: () => 'https://cdn.discordapp.com/x.png' },
    permissions: new PermissionsBitField(admin ? PermissionsBitField.All : 0n), displayAvatarURL: () => 'https://cdn.discordapp.com/x.png',
    send: async (p) => verifierPayload(p),
    roles: { cache: roles, highest: role(`h-${id}`, id, admin ? 90 : 1),
      add: async (x) => { for (const r of [x].flat()) roles.set(r.id || r, guild.roles.cache.get(r.id || r)); },
      remove: async (x) => { for (const r of [x].flat()) roles.delete(r.id || r); } } };
  guild.members.cache.set(id, m);
  return m;
};
guild.members.fetch = async (id) => guild.members.cache.get(id) || Promise.reject(new Error('inconnu'));
guild.members.me = membre('BOT', true);
guild.members.me.user.bot = true;
const admin = membre('admin', true);
const joueurs = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => membre(x));
const client = { commandes, ws: { ping: 20 }, uptime: 1000, users: { fetch: async (id) => guild.members.cache.get(id) } };

async function agir(member, type, o = {}) {
  const sorties = [];
  const capter = async (p) => { sorties.push(verifierPayload(p)); return p; };
  const opts = o.options || {};
  const i = { guild, guildId: 'G', member, user: member.user, client, customId: o.id, commandName: o.cmd, values: o.values,
    channel: o.channel, channelId: o.channel?.id, message: { edit: async () => {} }, deferred: false, replied: false,
    inGuild: () => true, isAutocomplete: () => false, isChatInputCommand: () => type === 'cmd', isButton: () => type === 'btn',
    isAnySelectMenu: () => type === 'sel', isModalSubmit: () => type === 'modal',
    options: { getSubcommand: () => o.sub, getString: (k) => opts[k] ?? null, getInteger: (k) => opts[k] ?? null, getBoolean: (k) => opts[k] ?? null,
      getMember: (k) => opts[k] ?? null, getUser: (k) => opts[k]?.user ?? null, getAttachment: () => null, getChannel: () => null },
    fields: { getTextInputValue: (k) => o.champs[k] },
    reply: async (p) => { i.replied = true; return capter(p); }, update: async (p) => { i.replied = true; return capter(p); },
    deferReply: async () => { i.deferred = true; }, deferUpdate: async () => { i.deferred = true; },
    editReply: capter, followUp: capter, showModal: async (m) => { m.toJSON(); sorties.push({ modal: m.data.custom_id }); } };
  if (type === 'cmd') await new Promise((r) => setTimeout(r, 1510));   // respecte l'anti-spam
  await traiter(i);
  const titres = sorties.map((s) => s?.embeds?.[0]?.data);
  const err = titres.find((t) => t?.title === '❌ Oups');
  if (err) erreurs.push(err.description);
  return { sorties, err: err?.description, modal: sorties.find((s) => s?.modal)?.modal };
}
const ok = (r, nom) => { assert.equal(r.err, undefined, `${nom} : ${r.err}`); console.log('  ✔', nom); return r; };
const ko = (r, nom) => { assert.ok(r.err, `${nom} aurait dû être refusé`); console.log('  ✔ refusé :', nom); };

(async () => {
  ok(await agir(admin, 'btn', { id: 'setup:oui' }), 'setup');
  const [nr, nc] = [guild.roles.cache.size, guild.channels.cache.size];
  ok(await agir(admin, 'btn', { id: 'setup:oui' }), 'setup relancé');
  assert.deepEqual([guild.roles.cache.size, guild.channels.cache.size], [nr, nc], 'doublons');
  ko(await agir(joueurs[0], 'btn', { id: 'setup:oui' }), 'setup par un joueur');
  for (const j of joueurs) await agir(j, 'btn', { id: 'regle:accepter' });
  const ids = db.setting('roles');
  for (const [k, j] of joueurs.entries()) {
    await j.roles.add(ids.competitif);
    ok(await agir(j, 'sel', { id: 'role:rank', values: [config.ranks[k < 3 ? 2 : 6].id] }), `rang de ${j.id}`);
  }
  ok(await agir(joueurs[0], 'cmd', { cmd: 'rank', sub: 'modifier', options: { rang: 'unreal' } }), 'demande de rang');
  ok(await agir(admin, 'btn', { id: `rank:ok:a:or` }), 'validation de rang');

  // Tickets
  ok(await agir(joueurs[0], 'sel', { id: 'ticket:ouvrir', values: ['question'] }), 'ticket ouvert');
  ko(await agir(joueurs[0], 'sel', { id: 'ticket:ouvrir', values: ['autre'] }), 'second ticket');
  const t = db.get('SELECT * FROM tickets');
  ko(await agir(joueurs[1], 'btn', { id: `ticket:fermer:${t.id}` }), 'fermeture par un tiers');
  ok(await agir(admin, 'btn', { id: `ticket:prendre:${t.id}` }), 'prise en charge');
  ok(await agir(admin, 'sel', { id: `ticket:membre:${t.id}`, values: ['b'] }), 'ajout au ticket');
  ok(await agir(joueurs[0], 'btn', { id: `ticket:confirmer:${t.id}` }), 'fermeture');
  assert.ok(fs.existsSync(db.get('SELECT transcription FROM tickets').transcription));
  assert.ok(!guild.channels.cache.has(t.salon_id));

  // Équipes
  for (const mode of ['similaire', 'equilibre']) ok(await agir(admin, 'cmd', { cmd: 'team', sub: 'auto', options: { taille: 3, mode } }), `proposition ${mode}`);
  ok(await agir(admin, 'cmd', { cmd: 'team', sub: 'auto', options: { taille: 3, mode: 'similaire' } }), 'proposition');
  ok(await agir(admin, 'btn', { id: 'team:auto' }), 'création des équipes');
  assert.equal(db.all('SELECT * FROM equipes').length, 2);
  const eq = String(db.get('SELECT id FROM equipes').id);
  for (const sub of ['info', 'voice', 'list']) ok(await agir(admin, 'cmd', { cmd: 'team', sub, options: { equipe: eq } }), `team ${sub}`);
  ok(await agir(admin, 'cmd', { cmd: 'team', sub: 'rename', options: { equipe: eq, nom: 'Alpha' } }), 'team rename');
  ko(await agir(joueurs[5], 'cmd', { cmd: 'team', sub: 'delete', options: { equipe: eq } }), 'suppression par un joueur');
  ok(await agir(admin, 'cmd', { cmd: 'team', sub: 'delete', options: { equipe: eq } }), 'team delete');
  ok(await agir(admin, 'cmd', { cmd: 'team', sub: 'create', options: { nom: 'Bravo', capitaine: admin } }), 'team create');
  const bravo = String(db.get("SELECT id FROM equipes WHERE nom='Bravo'").id);
  const libre = joueurs.find((j) => !db.get('SELECT 1 FROM equipe_membres WHERE user_id=?', j.id));
  ok(await agir(admin, 'cmd', { cmd: 'team', sub: 'add', options: { equipe: bravo, joueur: libre } }), 'team add');
  ok(await agir(admin, 'cmd', { cmd: 'team', sub: 'remove', options: { equipe: bravo, joueur: libre } }), 'team remove');

  // Mates
  ok(await agir(joueurs[0], 'modal', { id: 'mate:publier:or:ranked:1', champs: { pseudo: 'A', mode: 'Build', niveau: 'ok', dispo: 'soir' } }), 'mate publish');
  ok(await agir(joueurs[1], 'btn', { id: 'mate:rejoindre:a', channel: guild.channels.cache.get(db.setting('salons').mates) }), 'mate rejoindre');
  for (const sub of ['search', 'list', 'profile']) ok(await agir(joueurs[0], 'cmd', { cmd: 'mate', sub }), `mate ${sub}`);
  ok(await agir(joueurs[0], 'cmd', { cmd: 'mate', sub: 'invite', options: { joueur: joueurs[1] } }), 'mate invite');
  ok(await agir(joueurs[1], 'btn', { id: 'mate:ok:a:b' }), 'invitation acceptée');
  ok(await agir(joueurs[0], 'cmd', { cmd: 'mate', sub: 'stop' }), 'mate stop');

  // Annonces
  const m = await agir(admin, 'cmd', { cmd: 'annonce', sub: 'tournoi', options: { lien: 'https://exemple.fr' } });
  ok(await agir(admin, 'modal', { id: m.modal, champs: { titre: 'Cup', description: 'Go', date: '15/03/2027 20:00' } }), 'annonce publiée');
  const an = db.get('SELECT id FROM annonces').id;
  ok(await agir(admin, 'modal', { id: `annonce:modifier:${an}`, champs: { titre: 'Cup 2', description: 'Go', date: '' } }), 'annonce modifiée');
  ko(await agir(admin, 'cmd', { cmd: 'annonce', sub: 'publier', options: { lien: 'javascript:alert(1)' } }), 'lien dangereux');

  // Planning
  const champs = { nom: 'Scrim', description: 'x', date: '15/06/2027', heure: '20:30', max: '1' };
  ok(await agir(admin, 'modal', { id: 'plan:creer:scrim:admin', champs }), 'événement créé');
  const ev = db.get('SELECT * FROM evenements');
  assert.equal(new Date(ev.debut).toISOString(), '2027-06-15T18:30:00.000Z', 'fuseau Europe/Paris');
  ok(await agir(joueurs[0], 'btn', { id: `plan:rejoindre:${ev.id}` }), 'participer');
  ko(await agir(joueurs[1], 'btn', { id: `plan:rejoindre:${ev.id}` }), 'événement complet');
  ok(await agir(joueurs[0], 'btn', { id: `plan:quitter:${ev.id}` }), 'quitter');
  ok(await agir(admin, 'modal', { id: `plan:modifier:${ev.id}::`, champs: { ...champs, max: '5' } }), 'événement modifié');
  db.run('UPDATE evenements SET debut = ?, rappels = ?', Date.now() + 10 * 60_000, '[]');
  await require('../src/systems/scheduler').tic(guild);
  assert.deepEqual(JSON.parse(db.get('SELECT rappels FROM evenements').rappels), [1440, 60, 15]);
  console.log('  ✔ rappels + sauvegarde');

  // Communauté
  const general = guild.channels.cache.get(db.setting('salons').general);
  ok(await agir(joueurs[0], 'cmd', { cmd: 'suggestion', options: { idee: 'Idée' } }), 'suggestion');
  ok(await agir(admin, 'cmd', { cmd: 'sondage', channel: general, options: { question: 'Q', choix1: 'a', choix2: 'b' } }), 'sondage');
  ok(await agir(joueurs[0], 'btn', { id: 'vote:v:1:0' }), 'vote');
  ok(await agir(admin, 'cmd', { cmd: 'giveaway', sub: 'lancer', channel: general, options: { lot: 'Skin', duree: 5 } }), 'giveaway');
  ok(await agir(joueurs[0], 'btn', { id: 'give:entrer:1' }), 'participation');
  ok(await agir(admin, 'cmd', { cmd: 'giveaway', sub: 'terminer', options: { id: 1 } }), 'tirage');
  ko(await agir(joueurs[1], 'cmd', { cmd: 'candidature' }), 'candidature fermée');
  ok(await agir(admin, 'cmd', { cmd: 'recrutement', options: { action: 'ouvrir' } }), 'recrutement ouvert');
  ok(await agir(joueurs[1], 'modal', { id: 'cand:envoyer', champs: { pseudo: 'B', age: '18', rank: 'or', dispo: 'soir', motivation: 'oui' } }), 'candidature');
  ok(await agir(admin, 'btn', { id: 'cand:ok:1' }), 'candidature acceptée');

  // Infos
  for (const cmd of ['help', 'profil', 'stats', 'leaderboard', 'userinfo', 'serverinfo', 'avatar', 'logs', 'rankboard', 'panel', 'reglement']) ok(await agir(admin, 'cmd', { cmd }), `/${cmd}`);
  for (const sub of ['voir', 'list']) ok(await agir(admin, 'cmd', { cmd: 'planning', sub }), `planning ${sub}`);

  // Panel : toutes les actions
  await agir(joueurs[2], 'sel', { id: 'ticket:ouvrir', values: ['autre'] });
  const { CATEGORIES } = require('../src/commands/panel');
  for (const [k, c] of Object.entries(CATEGORIES)) {
    ok(await agir(admin, 'sel', { id: 'panel:cat', values: [k] }), `panel ${k}`);
    for (const [a] of c.actions) ok(await agir(admin, 'btn', { id: `panel:${a}` }), `panel → ${a}`);
  }
  ko(await agir(joueurs[0], 'btn', { id: 'panel:logs' }), 'panel par un joueur');
  console.log(`\n✅ Tous les tests passent (${erreurs.length} refus attendus).`);
  process.exit(0);
})().catch((e) => { console.error('❌', e.message); process.exit(1); });
