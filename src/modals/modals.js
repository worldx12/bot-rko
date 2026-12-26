'use strict';
const mates = require('../systems/mates');
const annonces = require('../systems/annonces');
const planning = require('../systems/planning');
const community = require('../systems/community');
const { gerer } = require('../commands/planning');
const { log } = require('../systems/logs');
const { exiger } = require('../utils/permissions');
const { Erreur, succes } = require('../utils/ui');

const lire = (i, ...cles) => Object.fromEntries(cles.map((c) => [c, i.fields.getTextInputValue(c).trim()]));

module.exports = {
  async mate(i, action, rank, objectif, micro) {
    await i.deferReply({ flags: 64 });
    const msg = await mates.publier(i.guild, i.user.id, { ...lire(i, 'pseudo', 'mode', 'niveau', 'dispo'), rank, objectif, micro: micro === '1' });
    const reco = mates.chercher(i.user.id).slice(0, 5);
    const rep = succes(`Annonce publiée : ${msg.url}`);
    if (reco.length) rep.embeds.push(mates.vue('✨ JOUEURS RECOMMANDÉS', reco));
    return i.editReply(rep);
  },
  async annonce(i, action, id) {
    exiger(i, 'manager');
    await i.deferReply({ flags: 64 });
    const champs = lire(i, 'titre', 'description', 'date');
    const msg = action === 'nouveau' ? await annonces.publier(i.guild, id, champs) : await annonces.modifier(i.guild, id, champs);
    await log(i.guild, 'Annonce', `#${id} ${action === 'nouveau' ? 'publiée' : 'modifiée'} par <@${i.user.id}>`);
    return i.editReply(succes(`Annonce ${action === 'nouveau' ? 'publiée' : 'modifiée'} : ${msg.url}`));
  },
  async plan(i, action, a, b, c) {
    const champs = lire(i, 'nom', 'description', 'date', 'heure', 'max');
    await i.deferReply({ flags: 64 });
    let e;
    if (action === 'creer') { exiger(i, 'manager'); e = await planning.creer(i.guild, champs, a, b); }
    else { gerer(i, planning.evenement(a)); e = await planning.modifier(i.guild, a, champs, b, c); }
    await log(i.guild, 'Planning', `**${e.nom}** ${action === 'creer' ? 'créé' : 'modifié'} par <@${i.user.id}>`);
    return i.editReply(succes(`Événement **#${e.id} ${e.nom}** ${action === 'creer' ? 'créé' : 'modifié'}.`));
  },
  async cand(i) {
    await i.deferReply({ flags: 64 });
    const r = lire(i, 'pseudo', 'age', 'rank', 'dispo', 'motivation');
    if (!/^\d{1,2}$/.test(r.age) || +r.age < 13) throw new Erreur('Âge invalide (13 ans minimum, comme sur Discord).');
    await community.candidater(i.guild, i.user.id, { 'Pseudo Fortnite': r.pseudo, 'Âge': r.age, 'Rang / expérience': r.rank, 'Disponibilités': r.dispo, Motivation: r.motivation });
    return i.editReply(succes('Candidature envoyée. Tu recevras la réponse en message privé.'));
  },
};
