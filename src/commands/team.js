'use strict';
const { SlashCommandBuilder } = require('discord.js');
const teams = require('../systems/teams');
const { exiger } = require('../utils/permissions');
const { log } = require('../systems/logs');
const { Erreur, embed, succes, prive, bouton, ligne } = require('../utils/ui');
const db = require('../database/db');
const config = require('../config/config');

const eq = (o) => o.setName('equipe').setDescription('Équipe').setRequired(true).setAutocomplete(true);
const joueur = (o, nom = 'joueur', requis = true) => o.setName(nom).setDescription('Joueur').setRequired(requis);

function proposer(guild, userId, taille, mode) {
  const { equipes, restants } = teams.composer(teams.joueursLibres(guild), taille, mode);
  if (!equipes.length) throw new Erreur('Pas assez de joueurs compatibles (rôle 🏆 Joueur compétitif, rang défini, sans équipe).');
  const visibles = equipes.slice(0, 8);
  db.setSetting(`proposition:${userId}`, visibles.map((e) => e.map((j) => j.id)));
  const e = embed('⚖️ PROPOSITION D’ÉQUIPES', `Mode : **${mode}**${restants.length ? `\nNon placés : ${restants.length} joueur(s)` : ''}`);
  visibles.forEach((g, k) => e.addFields({ name: `Équipe ${k + 1}`, value: g.map((j) => teams.mention(guild, j.id)).join('\n') }));
  return prive(e, [ligne(bouton('team:auto', 'Créer ces équipes', 'vert', '✅'))]);
}

module.exports = {
  proposer,
  data: new SlashCommandBuilder().setName('team').setDescription('Gérer les équipes')
    .addSubcommand((s) => s.setName('create').setDescription('Créer une équipe').addStringOption((o) => o.setName('nom').setDescription('Nom').setRequired(true).setMaxLength(32))
      .addUserOption((o) => joueur(o, 'capitaine')))
    .addSubcommand((s) => s.setName('auto').setDescription('Former des équipes selon les rôles et rangs')
      .addIntegerOption((o) => o.setName('taille').setDescription('Joueurs par équipe').setRequired(true).setMinValue(2).setMaxValue(4))
      .addStringOption((o) => o.setName('mode').setDescription('Méthode').setRequired(true).addChoices({ name: 'Niveaux similaires', value: 'similaire' }, { name: 'Équipes équilibrées entre elles', value: 'equilibre' })))
    .addSubcommand((s) => s.setName('delete').setDescription('Supprimer une équipe').addStringOption(eq))
    .addSubcommand((s) => s.setName('add').setDescription('Ajouter un joueur').addStringOption(eq).addUserOption((o) => joueur(o))
      .addBooleanOption((o) => o.setName('forcer').setDescription('Ignorer l’écart de rang')))
    .addSubcommand((s) => s.setName('remove').setDescription('Retirer un joueur').addStringOption(eq).addUserOption((o) => joueur(o)))
    .addSubcommand((s) => s.setName('info').setDescription('Informations sur une équipe').addStringOption(eq))
    .addSubcommand((s) => s.setName('list').setDescription('Toutes les équipes'))
    .addSubcommand((s) => s.setName('rename').setDescription('Renommer').addStringOption(eq).addStringOption((o) => o.setName('nom').setDescription('Nouveau nom').setRequired(true).setMaxLength(32)))
    .addSubcommand((s) => s.setName('voice').setDescription('Créer le salon vocal privé').addStringOption(eq)),
  autocomplete(i) {
    const q = i.options.getFocused().toLowerCase();
    return i.respond(teams.toutes().filter((e) => e.nom.toLowerCase().includes(q)).slice(0, 25).map((e) => ({ name: e.nom, value: String(e.id) })));
  },
  async execute(i) {
    const s = i.options.getSubcommand();
    const ref = i.options.getString('equipe');
    if (s === 'list') return i.reply({ embeds: [teams.vueListe()] });
    if (s === 'info') return i.reply({ embeds: [teams.fiche(i.guild, ref)] });
    // Le capitaine peut gérer le vocal de sa propre équipe
    if (!(s === 'voice' && teams.equipe(ref).capitaine_id === i.user.id)) exiger(i, 'manager');
    if (s === 'auto') return i.reply(proposer(i.guild, i.user.id, i.options.getInteger('taille'), i.options.getString('mode')));
    await i.deferReply({ flags: 64 });
    let texte;
    if (s === 'create') {
      const cap = i.options.getMember('capitaine');
      if (!cap || cap.user.bot) throw new Erreur('Capitaine invalide.');
      const id = teams.creer(i.options.getString('nom'), [cap.id]);
      const c = await teams.creerVocal(i.guild, id);
      texte = `Équipe **${teams.equipe(id).nom}** créée avec son vocal <#${c.id}>.`;
    } else if (s === 'add') {
      const m = i.options.getMember('joueur');
      if (!m) throw new Erreur('Ce joueur n’est pas sur le serveur.');
      const e = teams.ajouter(i.guild, ref, m, i.options.getBoolean('forcer'));
      await teams.majVocal(i.guild, e.id);
      texte = `<@${m.id}> a rejoint **${e.nom}** (${teams.membres(e.id).length}/${config.equipes.tailleMax}).`;
    } else if (s === 'remove') {
      const u = i.options.getUser('joueur');
      const e = teams.retirer(ref, u.id);
      if (!teams.membres(e.id).length) { await teams.supprimer(i.guild, e.id); texte = `**${e.nom}** n’avait plus de joueur : équipe supprimée.`; }
      else { await teams.majVocal(i.guild, e.id); texte = `<@${u.id}> retiré de **${e.nom}**.`; }
    } else if (s === 'delete') texte = `Équipe **${(await teams.supprimer(i.guild, ref)).nom}** supprimée.`;
    else if (s === 'rename') { const e = teams.renommer(ref, i.options.getString('nom')); await teams.majVocal(i.guild, e.id); texte = `**${e.nom}** devient **${teams.equipe(e.id).nom}**.`; }
    else if (s === 'voice') texte = `Salon vocal prêt : <#${(await teams.creerVocal(i.guild, ref)).id}>`;
    await log(i.guild, 'Équipes', `${texte} (par <@${i.user.id}>)`);
    return i.editReply(succes(texte));
  },
};
