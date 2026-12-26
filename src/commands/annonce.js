'use strict';
const { SlashCommandBuilder, ChannelType } = require('discord.js');
const annonces = require('../systems/annonces');
const { salon } = require('../systems/logs');
const { exiger } = require('../utils/permissions');
const { Erreur } = require('../utils/ui');

const data = new SlashCommandBuilder().setName('annonce').setDescription('Publier une annonce');
for (const [nom, desc] of [['publier', 'Annonce classique'], ['recrutement', 'Annoncer un recrutement'], ['tournoi', 'Annoncer un tournoi'],
  ['evenement', 'Annoncer un événement'], ['important', 'Annonce importante'], ['maintenance', 'Annoncer une maintenance']]) {
  data.addSubcommand((s) => s.setName(nom).setDescription(desc)
    .addAttachmentOption((o) => o.setName('image').setDescription('Image'))
    .addStringOption((o) => o.setName('lien').setDescription('Lien https:// affiché en bouton'))
    .addStringOption((o) => o.setName('bouton').setDescription('Texte du bouton').setMaxLength(80))
    .addBooleanOption((o) => o.setName('mentionner').setDescription('Mentionner le rôle Annonces'))
    .addChannelOption((o) => o.setName('salon').setDescription('Salon (par défaut : annonces)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)));
}

module.exports = {
  data,
  async execute(i) {
    exiger(i, 'manager');
    const image = i.options.getAttachment('image');
    if (image && (!image.contentType?.startsWith('image/') || image.size > 8 * 1024 * 1024)) throw new Erreur('L’image doit faire moins de 8 Mo.');
    const cible = i.options.getChannel('salon') || salon(i.guild, 'annonces');
    if (!cible) throw new Erreur('Salon annonces non configuré : lance `/setup`.');
    const id = annonces.brouillon({ type: i.options.getSubcommand(), auteur: i.user.id, salon: cible.id, image: image?.url,
      lien: i.options.getString('lien'), bouton: i.options.getString('bouton'), mention: i.options.getBoolean('mentionner') });
    await i.showModal(annonces.formulaire(id));
  },
};
