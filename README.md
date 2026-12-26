# ⚡ Bot Discord — Team Fortnite

Bot tout-en-un en français : configuration du serveur, rangs, tickets, équipes, recherche de mates, annonces, règlement, planning et `/panel`.
Node.js · discord.js 14.29 · SQLite (intégré à Node, rien à compiler).

## 1. Prérequis
- **Node.js 22.13 ou plus récent** (`node -v`) — https://nodejs.org
- Un serveur Discord dont tu es propriétaire ou administrateur

## 2. Créer l'application Discord
1. https://discord.com/developers/applications → **New Application**.
2. **General Information** : copie l'**Application ID** (`CLIENT_ID`).
3. **Bot** → **Reset Token** : copie le token (`DISCORD_TOKEN`). Ne le partage jamais.
4. **Bot** → **Privileged Gateway Intents** : active **Server Members Intent** ET **Message Content Intent** (obligatoires, sinon le bot ne se connecte pas).

## 3. Inviter le bot
Remplace `TON_CLIENT_ID` puis ouvre l'adresse :

    https://discord.com/oauth2/authorize?client_id=TON_CLIENT_ID&scope=bot+applications.commands&permissions=8

`permissions=8` = **Administrateur**, nécessaire à `/setup` (création de rôles possédant des permissions de modération).

Ensuite, dans **Paramètres du serveur → Rôles**, place le rôle du bot **tout en haut**. Sans cela il ne peut ni attribuer les rôles existants ni modérer.

## 4. Installer et démarrer

    npm install
    cp .env.example .env      # Windows : copy .env.example .env
    # remplis .env (GUILD_ID : Paramètres > Avancés > Mode développeur, puis clic droit sur le serveur)
    npm start

Les commandes slash sont enregistrées à chaque démarrage (`npm run deploy` pour le faire à la main).

Pour un fonctionnement 24 h/24, héberge le dossier sur un VPS ou un hébergeur de bots avec **disque persistant**, par exemple avec PM2 :

    npm i -g pm2
    pm2 start npm --name fortnite-bot -- start
    pm2 save && pm2 startup

## 5. Première configuration
1. `/setup` → **Lancer**.
2. Donne-toi **👑 Fondateur**, attribue les rôles du staff et **🏆 Joueur compétitif** à tes joueurs (`/panel` → Membres → Gérer les rôles).
3. **Membres déjà présents :** ils doivent cliquer sur « J'accepte le règlement » pour voir les nouveaux salons réservés (désactivable : `verrouillerAvantReglement` dans la config).
4. Tes anciens salons ne sont pas modifiés. Si `@everyone` y a accès, ajuste-les toi-même.
5. Recommandé : Paramètres du serveur → Notifications → « Seulement les @mentions ».

## 6. Commandes
| Domaine | Commandes |
|---|---|
| Configuration | `/setup` `/panel` `/reglement` `/help` |
| Rangs | `/rank voir\|choisir\|modifier\|membres` `/rankboard` `/leaderboard` |
| Équipes | `/team create\|auto\|delete\|add\|remove\|info\|list\|rename\|voice` |
| Mates | `/mate search\|publish\|stop\|profile\|list\|invite` |
| Annonces | `/annonce publier\|recrutement\|tournoi\|evenement\|important\|maintenance` |
| Planning | `/planning voir\|list\|create\|edit\|delete\|join\|leave` |
| Communauté | `/recrutement` `/candidature` `/suggestion` `/sondage` `/giveaway lancer\|terminer\|relancer` |
| Infos | `/profil` `/stats` `/userinfo` `/serverinfo` `/avatar` `/logs` |
| Modération | `/clear` `/kick` `/ban` `/mute` `/unmute` |

Discord ne permet pas d'utiliser une commande « nue » quand elle a des sous-commandes : `/planning` devient `/planning voir` et `/annonce` devient `/annonce publier`.

## 7. Qui peut faire quoi
| Niveau | Rôles par défaut | Exemples |
|---|---|---|
| admin | Fondateur, Co-Fondateur, Responsable, Administrateur | `/setup`, `/ban`, administration |
| mod | admin + Modérateur | `/kick`, `/mute`, `/clear`, `/logs` |
| manager | admin + Manager | équipes, annonces, planning, giveaways, candidatures |
| staff | mod + manager | tickets, `/panel`, sondages, rangs |

## 8. Personnalisation
`src/config/config.js` : nom de la team, couleurs, fuseau, rangs, rôles, salons, raisons de tickets, règlement, rappels, anti-abus, suppression ou archivage des tickets.
Change `teamName` avant `/setup`. Après avoir modifié le règlement : redémarre puis `/reglement`.

## 9. Données
- `data/bot.db` : base SQLite · `data/transcripts/` : tickets · `data/backups/` : sauvegarde quotidienne (7 conservées).
- **Restaurer :** arrête le bot, supprime `bot.db-wal` et `bot.db-shm`, remplace `bot.db` par une sauvegarde, redémarre.
- Les transcriptions contiennent des messages privés : protège ce dossier. Les liens de pièces jointes Discord y expirent avec le temps.

## 10. Limites connues
- Un seul serveur par instance (`GUILD_ID`).
- Les rangs sont déclaratifs : aucune liaison avec les comptes Epic Games.
- `npm test` exécute les gestionnaires sur un **faux** serveur. Il ne remplace pas un essai sur Discord.

## 11. Dépannage
| Message | Solution |
|---|---|
| `Used disallowed intents` | Active les 2 intents (étape 2.4) |
| `Serveur introuvable` | Vérifie `GUILD_ID` et l'invitation |
| « Il me manque une permission » | Monte le rôle du bot |
| Image d'annonce refusée | 8 Mo maximum, format image |

## Structure
    src/commands/       commandes slash
    src/buttons/        boutons
    src/selectMenus/    menus déroulants
    src/modals/         formulaires
    src/interactions/   routeur (erreurs, anti-spam)
    src/events/         événements Discord
    src/systems/        logique métier
    src/database/       SQLite et schéma
    src/config/  src/utils/
