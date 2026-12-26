'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { Collection, MessageFlags } = require('discord.js');
const config = require('../config/config');
const { Erreur, echec } = require('../utils/ui');

const fichiers = (dossier) => fs.readdirSync(path.join(__dirname, '..', dossier)).filter((f) => f.endsWith('.js'))
  .map((f) => require(path.join(__dirname, '..', dossier, f)));

const commandes = new Collection();
for (const module_ of fichiers('commands')) for (const c of [module_].flat()) commandes.set(c.data.name, c);

// customId = "espace:action:arguments…" : aucun état en mémoire, tout survit aux redémarrages
const composants = { buttons: {}, selectMenus: {}, modals: {} };
for (const dossier of Object.keys(composants)) for (const m of fichiers(dossier)) Object.assign(composants[dossier], m);

const recents = new Map();
async function traiter(i) {
  // Discord refuse le drapeau « éphémère » lors d'une modification de réponse : on le retire
  const editer = i.editReply?.bind(i);
  if (editer) i.editReply = ({ flags, ...reste }) => editer(reste);
  try {
    if (i.guildId && i.guildId !== process.env.GUILD_ID) return;
    if (i.isAutocomplete()) return await commandes.get(i.commandName)?.autocomplete(i);
    if (i.isChatInputCommand()) {
      if (!i.inGuild()) throw new Erreur('Cette commande s’utilise sur le serveur.');
      if (Date.now() - (recents.get(i.user.id) || 0) < 1500) throw new Erreur('Doucement ! Attends une seconde.');
      recents.set(i.user.id, Date.now());
      return await commandes.get(i.commandName)?.execute(i);
    }
    const type = i.isButton() ? 'buttons' : i.isAnySelectMenu() ? 'selectMenus' : i.isModalSubmit() ? 'modals' : null;
    if (!type) return;
    const [espace, ...args] = i.customId.split(':');
    // Hors serveur, seuls les boutons d'invitation sont acceptés
    if (!i.inGuild() && !(espace === 'mate' && ['ok', 'non'].includes(args[0]))) return;
    const h = composants[type][espace];
    if (!h) throw new Erreur('Ce composant n’est plus disponible.');
    return await h(i, ...args);
  } catch (e) {
    const attendue = e instanceof Erreur;
    if (!attendue) console.error('[interaction]', i.commandName || i.customId, e);
    const rep = echec(attendue ? e.message : e.code === 50013 ? 'Il me manque une permission Discord (vérifie la place de mon rôle).' : 'Une erreur est survenue. Elle a été enregistrée.');
    rep.embeds[0].setColor(config.couleurs.erreur);
    const envoi = i.deferred || i.replied ? i.followUp({ ...rep, flags: MessageFlags.Ephemeral }) : i.reply?.(rep);
    await envoi?.catch(() => {});
  }
}
module.exports = { traiter, commandes, composants };
