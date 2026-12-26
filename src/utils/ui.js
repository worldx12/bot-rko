'use strict';
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
  ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, MessageFlags } = require('discord.js');
const config = require('../config/config');

class Erreur extends Error {}   // erreur "métier" : son message est montré à l'utilisateur

const couper = (t, n) => (t && t.length > n ? t.slice(0, n - 1) + '…' : t || '');
const embed = (titre, description, couleur = config.couleurs.principal) => {
  const e = new EmbedBuilder().setColor(couleur).setFooter({ text: `⚡ ${config.teamName}` }).setTimestamp();
  if (titre) e.setTitle(couper(titre, 256));
  if (description) e.setDescription(couper(description, 4096));
  return e;
};
const prive = (e, composants = []) => ({ embeds: [e], components: composants, flags: MessageFlags.Ephemeral });
const succes = (t) => prive(embed('✅ Succès', t, config.couleurs.succes));
const echec = (t) => prive(embed('❌ Oups', t, config.couleurs.erreur));

const STYLES = { bleu: ButtonStyle.Primary, gris: ButtonStyle.Secondary, vert: ButtonStyle.Success, rouge: ButtonStyle.Danger };
const bouton = (id, label, style = 'gris', emoji) => {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(STYLES[style]);
  if (emoji) b.setEmoji(emoji);
  return b;
};
const lien = (url, label) => new ButtonBuilder().setURL(url).setLabel(couper(label, 80)).setStyle(ButtonStyle.Link);
const ligne = (...c) => new ActionRowBuilder().addComponents(...c);
const menu = (id, placeholder, options) => new StringSelectMenuBuilder().setCustomId(id).setPlaceholder(placeholder)
  .addOptions(options.slice(0, 25).map((o) => ({ ...o, label: couper(o.label, 100), description: o.description ? couper(o.description, 100) : undefined })));

// champs : [id, label, { long, requis, max, valeur, aide }]
const modal = (id, titre, champs) => new ModalBuilder().setCustomId(id).setTitle(couper(titre, 45)).addLabelComponents(
  champs.map(([cid, label, o = {}]) => {
    const i = new TextInputBuilder().setCustomId(cid)
      .setStyle(o.long ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(o.requis !== false).setMaxLength(o.max || (o.long ? 1000 : 100));
    if (o.valeur) i.setValue(o.valeur);
    if (o.aide) i.setPlaceholder(couper(o.aide, 100));
    return new LabelBuilder().setLabel(couper(label, 45)).setTextInputComponent(i);
  }));

// Découpe une liste de lignes pour tenir dans une description d'embed
const liste = (lignes, vide = '*Rien à afficher.*') => {
  if (!lignes.length) return vide;
  let out = '';
  for (let k = 0; k < lignes.length; k++) {
    if (out.length + lignes[k].length > 3900) return `${out}\n… et ${lignes.length - k} de plus`;
    out += (out ? '\n' : '') + lignes[k];
  }
  return out;
};

module.exports = { Erreur, couper, embed, prive, succes, echec, bouton, lien, ligne, menu, modal, liste };
