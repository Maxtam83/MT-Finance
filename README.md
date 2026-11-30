# MT Finance

Application web de gestion de finances personnelles et de patrimoine : interface complète sur ordinateur, PWA synthétique sur mobile.

**Lot 1 (socle) :** base de données, chiffrement AES-256-GCM, authentification sur liste blanche, administration des accès, compte joint à double validation et dissoluble par chacun, protections de sécurité et manifeste PWA.

**Lot 2 (référentiel) :** [comptes, tags et moteur de règles](#comptes-tags-et-règles). Les transactions arriveront avec l'import : jusque-là, aucune règle n'a d'opération passée à mettre à jour. Les sections Import et Investissements sont des pages d'attente.

- Mise en production : [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md)
- Sécurité et risques connus : [Sécurité](#sécurité)
- Règles pour contribuer : [Conventions de développement](#conventions-de-développement)

## Stack

| Domaine | Choix |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript 6 strict |
| Interface | Tailwind CSS 4, shadcn/ui (Base UI), Atomic Design, thèmes sombre et clair |
| Données | Prisma 7, SQLite en local, Turso (libSQL) en production |
| Authentification | Better-Auth : GitHub, Google (facultatif), passkeys |
| Validation | Zod 4 (variables d'environnement et Server Actions) |
| Qualité | Vitest, Testing Library, ESLint |

## Prérequis

- **Node.js 24.x** et npm ([nodejs.org](https://nodejs.org))
- **git**
- Un compte **GitHub** ou **Google**, pour créer l'accès de connexion

Aucun serveur de base de données n'est à installer : en local, la base est le fichier `dev.db`.

## Initialiser le projet

Les commandes sont écrites pour PowerShell.

### 1. Récupérer le code et les dépendances

```powershell
git clone https://github.com/Maxtam83/MT-Finance.git
```

```powershell
cd MT-Finance
```

```powershell
npm install
```

`npm install` génère aussi le client Prisma.

### 2. Créer le fichier `.env`

```powershell
Copy-Item .env.example .env
```

Générez **deux** valeurs différentes, pour `ENCRYPTION_KEY` et `BETTER_AUTH_SECRET`, en lançant deux fois :

```powershell
npm run key:generate
```

### 3. Créer l'accès de connexion de développement

Configurez au moins l'un des deux fournisseurs. Laissez vides les variables de celui que vous n'utilisez pas.

#### GitHub

Sur GitHub : **Settings → Developer settings → OAuth Apps → New OAuth App**.

| Champ | Valeur |
|---|---|
| Homepage URL | `http://localhost:3000` |
| Authorization callback URL | `http://localhost:3000/api/auth/callback/github` |

Copiez le *Client ID* dans `GITHUB_CLIENT_ID`, puis générez un *client secret* pour `GITHUB_CLIENT_SECRET`.

#### Google

Dans la console Google Cloud, ouvrez [Google Auth Platform → Clients](https://console.developers.google.com/auth/clients).

1. Créez un client de type **Web application** (« Application Web »).
2. Dans **Authorized redirect URIs** (« URI de redirection autorisés »), ajoutez exactement :

   ```text
   http://localhost:3000/api/auth/callback/google
   ```

   Ne la placez pas dans **Authorized JavaScript origins** (« Origines JavaScript autorisées ») : l'application n'en a pas besoin.
3. Copiez l'identifiant dans `GOOGLE_CLIENT_ID` et le secret dans `GOOGLE_CLIENT_SECRET`. Google n'affiche le secret qu'à la création du client.
4. Redémarrez `npm run dev` après avoir modifié `.env`.

Selon Google, un changement de ces réglages peut mettre **de 5 minutes à quelques heures** à s'appliquer. L'application ne demande que l'adresse email et le profil : dans ce cas, un projet au statut « Testing » n'impose pas de déclarer des utilisateurs de test.

### 4. Définir l'administrateur

`ADMIN_EMAIL` doit être l'adresse que le fournisseur transmet à l'application. Avec **GitHub** :

- si votre profil GitHub affiche un **email public**, c'est celui-là ;
- sinon, c'est votre **email principal**.

Avec **Google**, c'est l'adresse du compte Google utilisé pour vous connecter. Dans tous les cas, l'adresse doit être vérifiée chez le fournisseur.

### 5. Créer la base locale et lancer l'application

```powershell
npm run db:setup
```

```powershell
npm run dev
```

Ouvrez <http://localhost:3000>. Utilisez bien `localhost` (et non `127.0.0.1` ou une adresse IP) : la connexion et les passkeys sont liées à `BETTER_AUTH_URL`. Si vous changez de port, adaptez cette variable et l'application GitHub.

### Après une mise à jour du code

Relancez `npm install` puis `npm run db:setup` : les nouvelles migrations sont appliquées à votre base locale sans effacer ses données.

### Premier accès

1. Connectez-vous avec GitHub ou Google : le compte `ADMIN_EMAIL` reçoit le rôle `ADMIN`.
2. Dans **Administration**, autorisez les adresses des autres personnes.
3. Dans les **Paramètres** (roue crantée), ajoutez si vous le souhaitez une passkey pour les connexions suivantes.
4. Créez vos comptes dans **Comptes**, puis vos tags et vos règles dans **Règles & Tags**.

## Variables d'environnement

Elles sont validées au démarrage : l'application refuse de démarrer si une valeur manque ou est mal formée.

| Variable | Obligatoire | Rôle |
|---|---|---|
| `DATABASE_URL` | oui | `file:./dev.db` en local, `libsql://…` en production |
| `DATABASE_AUTH_TOKEN` | si base distante | Token Turso |
| `ENCRYPTION_KEY` | oui | 64 caractères hexadécimaux (clé AES-256) |
| `ADMIN_EMAIL` | oui | Email de l'unique administrateur |
| `BETTER_AUTH_SECRET` | oui | 32 caractères au minimum |
| `BETTER_AUTH_URL` | oui | URL publique, en `https` hors machine locale |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | au moins un fournisseur | Connexion GitHub |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | facultatif | Connexion Google (URI de redirection : `<BETTER_AUTH_URL>/api/auth/callback/google`) |

## Commandes

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` puis `npm run start` | Version de production en local |
| `npm run typecheck` | Génère les types de routes puis lance `tsc --noEmit` |
| `npm run lint` | ESLint, dont les règles de commentaires et de découpage atomique |
| `npm test` | Tous les tests, avec une couverture obligatoire de 100 % |
| `npm run test:watch` | Tests relancés à chaque modification |
| `npm run db:setup` | Applique les migrations à la base locale et génère le client |
| `npm run db:migrate` | Crée une migration après une modification du schéma |
| `npm run db:generate` | Régénère le client Prisma |
| `npm run db:studio` | Explore la base locale |
| `npm run db:deploy:turso:check` | Liste les migrations en attente sur Turso |
| `npm run db:deploy:turso` | Applique les migrations sur Turso |
| `npm run key:generate` | Génère un secret aléatoire de 32 octets |

## Tests

| Dossier | Contenu |
|---|---|
| `tests/unit/` | Logique pure, chiffrement, validation, configuration |
| `tests/integration/` | Authentification, contrôles d'accès, Server Actions, comptes, tags, moteur de règles, compte joint, migrations, sur des bases SQLite jetables |
| `tests/ui/` | Composants, gabarits et pages (Testing Library, jsdom) |

Les réponses de GitHub sont simulées : aucun test n'appelle un service externe et aucun identifiant réel n'est nécessaire. Le rapport détaillé est écrit dans `coverage/`.

## Base de données

La base locale (`dev.db`) **n'est jamais versionnée** : `.gitignore` exclut les fichiers `*.db`, `*.sqlite` et leurs fichiers annexes. Seuls le schéma et les migrations SQL le sont.

Pour modifier le schéma :

1. Modifiez `prisma/schema.prisma`.
2. Créez la migration, puis régénérez le client :

   ```powershell
   npm run db:migrate
   ```

   ```powershell
   npm run db:generate
   ```

3. Relisez le SQL créé dans `prisma/migrations/`, puis commitez-le avec le schéma.
4. Pour la production, suivez la section « Mettre à jour » de la [documentation de mise en production](docs/DEPLOIEMENT.md#8-mettre-à-jour).

Ne modifiez jamais une migration déjà appliquée : créez-en une nouvelle. Le CLI Prisma ne travaille que sur la base locale (voir `prisma.config.ts`).

Pour repartir d'une base vide, arrêtez le serveur, supprimez `dev.db` (**les données locales sont perdues**), puis relancez `npm run db:setup`.

## Structure

```text
prisma/                 schéma et migrations SQL
scripts/
  db-deploy.ts          point d'entrée de l'envoi vers Turso
  lib/migrations.ts     logique d'application des migrations
src/
  app/                  pages : (auth)/login, (app)/ protégée, API d'authentification, manifeste
  actions/              Server Actions
  components/           atoms/, molecules/, organisms/, templates/
  hooks/                hooks React
  providers/            fournisseurs de contexte (thème, messages de confirmation)
  lib/                  env, crypto, prisma, money, accounts/, tags/, rules/, auth/, joint-accounts/,
                        passkeys/, security/, validations/
  proxy.ts              politique de sécurité du contenu des pages
  instrumentation.ts    validation de l'environnement au démarrage
tests/                  unit/, integration/, ui/, helpers/
docs/                   documentation de mise en production
```

## Comptes, tags et règles

### Comptes (`/comptes`)

| Réglage | Détail |
|---|---|
| Nom | Obligatoire, 80 caractères au plus, chiffré en base |
| Type | Courant, Professionnel, Épargne, PEA, PEE ou Cryptoactifs |
| Périmètre | Personnel ou Professionnel (il servira à la bascule du futur tableau de bord) |
| Solde initial | En euros, négatif possible. Obligatoire pour les comptes courant, professionnel et d'épargne. Enregistré en centimes, jusqu'à 21 474 836,47 € |
| Date de départ | Entre 1970 et aujourd'hui |

- **Identifiant :** copié depuis le menu du compte ; il n'est affiché que si le navigateur refuse la copie. C'est une simple référence : le connaître ne donne aucun accès, et l'administrateur n'en fait rien.
- **Droits :** seul le propriétaire modifie, archive ou supprime le compte. La personne invitée d'un compte joint y gère les [opérations](#saisie-et-historique) et peut le quitter.
- **Liste :** une ligne par compte, avec le nom, le type, « Personnel » ou « Joint » (le partage, et non le périmètre) et le solde actuel. Sur mobile, le type (en abrégé : « Courant », « Pro », « Crypto ») et le partage passent sous le nom, et le solde est centré en hauteur. Une demande envoyée est signalée « Demande en attente ».
- **Historique :** toucher la ligne ouvre `/comptes/[id]`, qui rappelle aussi le périmètre, la personne avec qui le compte est partagé et le référent des tags.
- **Menu « … » :** il ne propose que ce qui est possible.

| Situation | Actions |
|---|---|
| Propriétaire | Modifier les informations, copier l'identifiant, transformer en compte joint, archiver, supprimer |
| Demande en attente | « Transformer » devient « Annuler la demande de partage » |
| Compte joint, propriétaire | « Transformer » devient « Arrêter le partage » ; la suppression est grisée |
| Compte joint, membre | Copier l'identifiant, quitter le compte joint |
| Compte archivé | « Archiver » devient « Réactiver » ; pas de partage |
- **Archivage :** le compte passe à `isActive = false`, sans rien effacer, et peut être réactivé. Les demandes de partage en attente sont annulées. **Les futurs calculs devront ignorer les comptes archivés.**
- **Suppression définitive :** la personne saisit le nom du compte. Elle est refusée tant que le compte est partagé : le propriétaire arrête d'abord le partage. Elle efface aussi les transactions, les positions, les valorisations, les demandes de partage et les règles visant ce compte.

### Tags (`/regles-tags`, onglet Tags)

Un tag a un nom (unique pour vous, sans tenir compte des majuscules), une couleur `#rrggbb` et une nature :

| Nature | Usage |
|---|---|
| Essentiel (`ESSENTIAL`) | Dépenses contraintes : loyer, courses, factures |
| Plaisir (`PLEASURE`) | Dépenses libres : sorties, loisirs, restaurants |
| Professionnel (`PRO`) | Activité indépendante |
| Revenu (`INCOME`) | Salaires, factures encaissées, remboursements |

Supprimer un tag retire seulement l'étiquette : les transactions et les règles sont conservées, sans recalcul immédiat. Une règle qui n'avait que ce tag est marquée **Sans effet**.

### Moteur de règles (`/regles-tags`, onglet Règles)

Une règle cherche un **mot-clé** (2 à 100 caractères) dans le libellé bancaire, sur tous les comptes ou sur un seul, puis pose un **tag**, un **libellé de substitution**, ou les deux.

- **Recherche :** texte littéral (jamais une expression régulière), sans tenir compte des majuscules, des accents ni des espaces répétées : `peage` reconnaît `PÉAGE`.
- **Priorité :** la règle la plus haute est la plus prioritaire ; une nouvelle règle se place en bas. Chaque action vient de la première règle qui la définit : une règle peut renommer pendant qu'une autre pose le tag.
- **Corrections manuelles :** une transaction marquée `isManualEdit` n'est jamais modifiée.

Chaque changement s'applique aussitôt au passé, comptes archivés compris, et annonce le nombre de transactions réellement modifiées :

| Changement | Transactions recalculées |
|---|---|
| Création | Celles que la règle reconnaît |
| Modification | Celles que reconnaît l'ancienne ou la nouvelle version |
| Suppression | Celles qu'elle reconnaissait |
| Déplacement (flèches ou gestes) | Celles que reconnaît la règle déplacée : les autres gardent le même ordre entre elles |

**Recalculer** signifie appliquer toutes vos règles : une transaction qu'aucune ne reconnaît plus perd son tag et son libellé de substitution. Corriger un mot-clé trop large répare ainsi l'historique. Le libellé bancaire d'origine n'est jamais modifié.

Dans la liste, une règle affiche son mot-clé, puis son effet : tag, nouveau libellé et compte, ce dernier seulement si la règle en vise un. Un tag n'affiche que ses usages réels. À partir de 768 px, les actions sont à droite ; sur mobile, elles sont remplacées par des [gestes](#gestes-sur-mobile).

Les libellés et les mots-clés étant chiffrés, la base ne peut pas les chercher : le serveur déchiffre et compare les transactions par lots de 500.

> **Convention du moteur.** Tant que `isManualEdit` vaut `false`, le tag et le libellé de substitution d'une opération viennent uniquement des règles, qui peuvent les réécrire. La saisie manuelle la respecte ; **l'import devra** :
> - catégoriser les nouvelles opérations avec `findRuleOutcome` (`src/lib/rules/engine.ts`) et le référent du compte ;
> - comparer chaque ligne à `importHash`, **opérations masquées comprises** (la contrainte d'unicité refuse sinon le doublon) ;
> - rapprocher les saisies `MANUAL` au lieu de les dupliquer.

## Saisie et historique

### Saisir une opération

| Appareil | Accès |
|---|---|
| Mobile | Bouton « + » en bas à droite, sur toutes les pages. Depuis un compte, il est choisi d'avance |
| Ordinateur | « Nouvelle opération », sur le Dashboard et sur la page d'un compte |

- Le montant se saisit positif : le type (Dépense, Revenu / Entrée, Virement interne) donne le signe.
- La date vaut aujourd'hui et ne peut pas être future. Seuls les comptes actifs sont proposés.
- L'opération est créée en `MANUAL`, affichée « En attente relevé ».
- **Sans tag choisi**, les règles du référent s'appliquent au libellé. **Avec un tag choisi**, l'opération est verrouillée (`isManualEdit`) et les règles ne la touchent pas.

### Virement interne

Avec un compte crédité, deux mouvements miroirs sont créés (`-X` et `+X`, type `INTERNAL_TRANSFER`), reliés par `transferId`. Sans lui, seul le débit est créé. **Les futurs totaux devront exclure ce type.**

| Action sur un mouvement lié | Effet |
|---|---|
| Montant ou date | Reporté sur l'autre mouvement |
| Tag ou libellé | Propre à chaque côté |
| Passage en dépense ou revenu | Après accord, l'autre mouvement est retiré (masqué s'il vient d'un relevé) |
| Suppression ou masquage | Les deux mouvements suivent |

Tout ce qui touche l'autre mouvement exige un **accès en écriture aux deux comptes** (membre, compte non archivé). Si l'autre compte a été supprimé, le mouvement restant redevient indépendant.

### Historique (`/comptes/[id]`)

- **Solde actuel :** solde initial, plus les opérations `CONFIRMED`, `RECONCILED` et `MANUAL` datées à partir du jour de départ, hors opérations masquées. Une opération antérieure est signalée « hors solde ».
- **Lignes :** libellé de substitution en titre et libellé d'origine en dessous, sinon le libellé d'origine seul.
- **Recherche et filtres :** dates, tag, statut (Toutes, Saisies manuelles non rapprochées, Virements internes, Masquées) et texte. La recherche s'exécute sur le serveur après déchiffrement, sans tenir compte des majuscules ni des accents. Elle passe par une Server Action : **le texte cherché n'apparaît jamais dans l'adresse**.
- Les lignes s'affichent par 50, jusqu'à 5 000.
- Un compte archivé se consulte sans pouvoir être modifié.

### Modifier, supprimer

- Modifiables : montant, date, type, libellé de substitution et tag. **Le libellé d'origine (`rawLabel`) n'est jamais réécrit.**
- Changer le tag ou le libellé verrouille l'opération. Changer le montant, la date ou le type ne la verrouille pas.
- Une opération modifiée entretemps (autre membre, règle) refuse l'enregistrement : il faut la rouvrir.
- Une opération importée (`importHash`) peut être **masquée** (`hiddenAt`) : hors solde et hors historique, restaurable par le filtre « Masquées », et jamais recréée par un nouvel import. La restauration lui réapplique les règles si elle n'est pas verrouillée. Elle peut aussi être supprimée définitivement.

## Interface

### Découpage atomique

| Couche | Rôle | Peut importer |
|---|---|---|
| `atoms/` | Éléments de base (dont les composants shadcn/ui) | des atomes |
| `molecules/` | Petits assemblages à une seule fonction | atomes, molécules |
| `organisms/` | Sections complètes | atomes, molécules, organismes |
| `templates/` | Structure d'une page | toutes les couches précédentes |

Les pages de `src/app/` lisent les données et composent organismes et gabarits. ESLint bloque tout import vers une couche supérieure. `components.json` place les nouveaux composants shadcn dans `atoms/`.

### Fenêtres et écrans

**Règle :** une action qui demande une saisie ou une confirmation ne déplie jamais de section dans la page. Elle utilise `ActionDialog` (`molecules/action-dialog.tsx`), ou `ConfirmAction` pour une simple confirmation.

| Appareil | Présentation | Fermeture |
|---|---|---|
| Ordinateur (768 px et plus) | Fenêtre centrée par-dessus la page | Croix, Annuler, Échap ou clic à côté |
| Mobile | Écran plein, comme une nouvelle page, sans l'en-tête ni la barre de navigation | « Retour », Annuler, bouton ou geste « retour » du téléphone |

- Après un succès, la fenêtre se ferme et une confirmation s'affiche. Après un refus, elle reste ouverte avec le message et la saisie.
- La liste n'étant plus visible, **le titre ou la description nomme l'élément visé** (compte, tag, règle, passkey, adresse).
- Pour le « retour », une entrée est ajoutée à l'historique à l'ouverture, sans changer d'adresse (`hooks/use-history-dialog.ts`). Un écran n'a donc pas d'adresse propre : recharger la page le referme.
- Restent dans la page : les formulaires toujours visibles (nouvelle passkey, nouvel email autorisé), la liste repliable des comptes archivés et les actions en un clic.

### Gestes sur mobile

En dessous de 768 px, les lignes des règles et des tags n'ont plus de boutons (`molecules/gesture-row.tsx`) :

| Geste | Règles | Tags |
|---|---|---|
| Toucher | Ouvre la modification | Ouvre la modification |
| Glisser vers la gauche | Découvre « Supprimer » en rouge | Découvre « Supprimer » en rouge |
| Garder le doigt appuyé (0,45 s) | Passe en mode déplacement | Rien : les tags suivent l'ordre alphabétique |

- **Supprimer demande toujours confirmation :** le glissement ne fait que découvrir le bouton. Une seule ligne reste découverte à la fois.
- **Mode déplacement :** la ligne maintenue suit aussitôt le doigt, et la page défile près des bords. Ensuite, chaque ligne a une poignée ; le reste de la ligne continue de faire défiler la page. Le nouveau rang est enregistré au lâcher.
- **Barre du mode :** elle remplace la navigation, avec **Monter**, **Descendre** (pour la règle touchée) et **Terminé**. Le « retour » du téléphone quitte aussi le mode.
- **Sans geste :** l'écran de modification contient le bouton de suppression. Un bouton « Réorganiser les règles », réservé au clavier et aux lecteurs d'écran, ouvre le mode déplacement.
- À partir de 768 px, les boutons restent à droite de chaque ligne : cliquer sur une ligne n'ouvre rien et glisser ne supprime pas.

#### Déplacer une règle sur ordinateur

- **Maintenir le clic** (0,45 s) sur une règle, hors de ses boutons, ouvre le même mode déplacement : la règle suit la souris.
- La molette fonctionne pendant le glissement. Près du haut ou du bas de la fenêtre, la page défile seule, **d'autant plus vite que le pointeur est près du bord** (sur mobile aussi).
- Chaque règle a ensuite une poignée à la place de ses boutons. La barre flotte en bas, au centre. **Échap** ou **Terminé** quitte le mode.
- Les flèches de chaque ligne déplacent toujours d'un rang, notamment au clavier.

Les opérations d'un compte suivent les mêmes gestes (toucher, glisser), sans déplacement. Le bouton « + » de saisie s'efface pendant le déplacement des règles.

Les gestes sont écrits sans bibliothèque (`hooks/use-row-gestures.ts`, `hooks/use-drag-reorder.ts`, calculs dans `lib/reorder.ts`) et reposent sur les « Pointer Events ». Le défilement vertical reste géré par le navigateur.

### Design system

Il reprend l'identité de [maxime-tamarin.fr](https://maxime-tamarin.fr) ; tous les réglages sont dans `src/app/globals.css`.

| Élément | Valeur |
|---|---|
| Fond et surface (sombre) | `#06090d`, `#0c1218` |
| Accents | bleu `#0476fb` / `#1085ec`, ardoise `#37555f` |
| Police | Inter, hébergée avec l'application |
| Style | panneaux en verre (`glass`), halos, boutons en pilule, titres très gras, dégradé (`text-gradient`) |

Le thème **sombre** est celui du site et s'affiche par défaut. Le thème **clair** en est dérivé : le site n'en propose pas, et le bleu y est assombri pour rester lisible.

### Paramètres du compte

La page `/parametres` regroupe les réglages du compte connecté : les passkeys (liste, ajout, renommage, suppression) et les sessions (déconnexion des autres appareils). Elle s'ouvre par une **roue crantée** placée près du compte, et non par une rubrique du menu :

| Écran | Roue crantée | Email et rôle |
|---|---|---|
| Ordinateur (768 px et plus) | En bas du menu latéral, à côté du bouton de thème | Juste au-dessus de la roue |
| Mobile | Dans l'en-tête, à côté du bouton de thème | En tête de la page Paramètres |

### Logo et animation d'ouverture

| Élément | Fichier |
|---|---|
| Tracés, couleurs et traits de plume | `src/lib/brand-logo.ts` |
| Lettres communes aux deux logos | `src/components/atoms/logo-parts.tsx` |
| Logo fixe (titre de connexion, navigation) | `src/components/atoms/brand-mark.tsx` |
| Logo animé (ouverture) | `src/components/atoms/animated-brand-mark.tsx` |
| Favicon | `src/app/icon.svg` |
| Icône Apple et icônes de la PWA | `src/app/apple-icon.png`, `public/icons/` |

Sur l'écran de connexion, le logo remplace les lettres « MT » devant « Finance ». Les lecteurs d'écran lisent « MT Finance ».

Les icônes PNG montrent le logo sur le fond sombre `#06090d`. Après un changement de logo, remplacez `src/app/icon.svg`, les tracés de `brand-logo.ts` et **toutes** les icônes. La version « maskable » doit garder une marge, car les téléphones en rognent les bords. Un test vérifie que les tracés et les couleurs de l'application sont ceux de `icon.svg`.

À l'ouverture, `SplashScreen` anime le logo pendant 2 secondes (styles dans `src/app/globals.css`) :

| Début | Étape |
|---|---|
| 0,00 s | Le « M » se construit : montant gauche, diagonale, montant droit |
| 0,40 s | Le « T » est tracé comme à la plume (boucle, hampe, puis barre), et une lueur s'allume derrière le logo |
| 1,08 s | « Finance » se dévoile |
| 1,24 s | Un reflet balaie le logo |
| 1,65 s | L'ensemble s'avance et s'efface |

Le « T » est découvert par un masque : deux traits épais, les « traits de plume », suivent son centre. Si vous les modifiez dans `brand-logo.ts`, ajustez les longueurs `splash-pen-*` de `globals.css`. Les tests vérifient ces longueurs et la durée de 2 secondes, mais **pas** que la plume est assez large pour découvrir toute la lettre : contrôlez-le à l'écran.

L'animation :

- se joue à chaque chargement complet (ouverture, actualisation, retour après connexion), mais pas en changeant de page dans l'application ;
- fonctionne en CSS et SVG, sans JavaScript ni bibliothèque, et sans bloquer les clics ;
- est désactivée si le système demande de **réduire les animations**.

## Sécurité

### Accès

- **Inscription fermée :** seuls `ADMIN_EMAIL` et les adresses de `AllowedEmail` peuvent créer un compte. L'email doit être vérifié par le fournisseur.
- La liste blanche est revérifiée **à chaque nouvelle session** (OAuth ou passkey) et **à chaque requête protégée**. Retirer une adresse ferme ses sessions et annule ses demandes de compte joint.
- Chaque page et Server Action protégée appelle `requireAuth()` ou `requireAdmin()` (`src/lib/auth/guards.ts`). Un layout ou le masquage d'un lien ne suffisent pas.
- L'administrateur gère uniquement la liste blanche : il n'a aucun pouvoir sur les comptes ni sur leur partage.
- Les jetons OAuth sont chiffrés en base avec une clé liée à `BETTER_AUTH_SECRET`.
- En-têtes HTTP : `X-Frame-Options`, `X-Content-Type-Options` et `Referrer-Policy` (`next.config.ts`), complétés par une [politique de sécurité du contenu](#politique-de-sécurité-du-contenu).

### Passkeys

| Risque | Protection |
|---|---|
| Voir ou supprimer la passkey d'une autre personne | La liste et la suppression filtrent sur l'identité tirée de la session ; les routes de Better-Auth contrôlent aussi le propriétaire (testé) |
| Exposer les données de la clé dans la page | La page ne reçoit ni la clé publique ni les identifiants de la clé et du gestionnaire : seulement le nom, le gestionnaire reconnu, la date et la synchronisation |
| Suppression par erreur | Confirmation obligatoire. La connexion OAuth reste disponible |

L'ajout exige une connexion récente. La suppression ne l'exige pas, pour révoquer sans délai la passkey d'un appareil perdu.

Pour savoir laquelle révoquer, chaque passkey affiche :

| Repère | Origine |
|---|---|
| **Nom** | Saisi à l'ajout, modifiable ensuite. Sans saisie : le navigateur et le système qui ont lancé l'ajout (« Chrome sur Windows »), qui ne sont pas forcément l'appareil gardant la passkey, par exemple après un ajout par QR code depuis un téléphone |
| **Gestionnaire** | Windows Hello, Apple, Google, 1Password…, s'il est reconnu (`src/lib/passkeys/providers.ts`). L'information est déclarée par l'appareil, sans preuve |
| **Date et synchronisation** | Enregistrées par le serveur à l'ajout |

Le nom choisi à l'ajout sert aussi de libellé dans le gestionnaire de mots de passe. Un renommage ultérieur ne change que le nom dans l'application.

Un nom est limité à 60 caractères, sans caractère de contrôle, y compris sur les routes de Better-Auth appelées directement. Seule la personne propriétaire le voit.

### Appareil perdu ou volé

1. Supprimez sa **passkey** dans les Paramètres.
2. S'il peut avoir gardé un compte **GitHub ou Google** ouvert, fermez cette session chez le fournisseur et sécurisez le compte.
3. Dans les Paramètres, utilisez **Déconnecter les autres appareils**.

L'ordre compte : un appareil déconnecté en premier pourrait se reconnecter avec ce qui n'a pas encore été révoqué.

| Risque | Protection |
|---|---|
| Fermer les sessions d'une autre personne | L'action ne reçoit aucun identifiant : la session en cours désigne la personne (testé) |
| Une session fermée reste utilisable | Les sessions sont relues en base à chaque requête protégée, sans cache par cookie |
| Une session volée sert à déconnecter les autres appareils | Aucune connexion récente n'est exigée, pour réagir sans délai. La personne peut se reconnecter, puis fermer à son tour la session volée |

### Compte joint

Un compte ne devient joint qu'avec **la validation des deux personnes**, chacune depuis sa propre session :

1. le propriétaire envoie une demande depuis **Comptes**, avec le bouton **Transformer en compte joint** : adresse de l'autre personne, référent des tags et accord explicite. Le formulaire s'ouvre dans une [fenêtre ou un écran](#fenêtres-et-écrans) ;
2. la personne invitée voit le nom et le type du compte, l'auteur et le référent, puis accepte ou refuse.

Ensuite, **chacun peut mettre fin au partage seul** : la personne invitée quitte le compte, ou le propriétaire arrête le partage. Une pastille sur **Comptes** signale les demandes reçues.

| Risque | Protection |
|---|---|
| Découvrir qui utilise l'application | Réponse identique que l'adresse soit inscrite ou non |
| Agir sur la demande d'une autre personne | Chaque requête filtre sur l'identité tirée de la session |
| Partager le compte d'autrui | Envoi réservé au propriétaire ; même message si le compte n'existe pas |
| Accepter une vieille demande | Expiration après 7 jours ; annulation par son auteur |
| Valider deux fois, ou à plusieurs | Demande consommée dans une transaction ; deux membres au maximum |
| Situation modifiée entre l'envoi et la validation | Liste blanche et propriété revérifiées à la validation |
| Voir les tags privés de l'autre personne | À la validation, les tags de la personne non référente sont détachés des opérations, après avertissement des deux personnes |
| Ne plus pouvoir retirer son accord | Départ ou arrêt du partage à tout moment, avec effet immédiat |

Un compte joint utilise les tags d'une seule personne, le **référent** (`Account.tagOwnerId`), choisi dans la demande. **Seules les règles du référent s'appliquent à ce compte.** Les règles de l'autre personne y restent sans effet, y compris ses règles globales, et elle ne peut pas en créer qui le visent ; ses anciennes règles propres à ce compte sont marquées **Inactive**. Au changement de référent, rien n'est recalculé automatiquement : le nouveau référent réenregistre une règle pour l'appliquer au passé.

**À la fin du partage,** la personne invitée perd l'accès et le compte redevient personnel. Ses tags sont détachés des opérations du compte et ses règles limitées à ce compte sont supprimées. Les tags eux-mêmes, les opérations et les autres règles sont conservés. Les tags détachés, à l'activation comme à la fin du partage, ne sont pas rétablis.

### Comptes, tags et règles

| Risque | Protection |
|---|---|
| Lire ou modifier le compte, le tag ou la règle d'une autre personne | Chaque Server Action appelle `requireAuth()` et chaque requête filtre sur la personne de la session. Les identifiants de tag et de compte reçus d'un formulaire sont vérifiés |
| Poser un tag privé sur un compte joint | Seules les règles du référent s'y appliquent. La condition est répétée dans chaque écriture, même si le référent change pendant le calcul |
| Écraser une correction faite pendant un calcul | L'écriture exige `isManualEdit = false` |
| Supprimer le compte vu par l'autre personne | Suppression refusée tant que le compte est partagé, vérifiée aussi au moment de l'effacement |
| Suppression par erreur | Saisie du nom du compte, vérifiée par le serveur ; l'archivage est proposé à la place |
| Supprimer une règle ou un tag par un geste involontaire | Le glissement ne fait que découvrir le bouton, et la confirmation qui suit nomme l'élément visé |
| Confirmer une action sur le mauvais élément, la liste n'étant plus visible | Chaque fenêtre nomme l'élément visé ; accepter un compte joint rappelle ce à quoi on consent |
| Injection par le mot-clé ou la couleur | Le mot-clé est cherché comme un texte, jamais comme une expression régulière ; la couleur doit être un code `#rrggbb` |
| Lire les libellés ou les règles dans la base | Noms de comptes, mots-clés et libellés chiffrés ; deux libellés identiques donnent des valeurs différentes |

### Opérations

| Risque | Protection |
|---|---|
| Lire ou écrire les opérations d'un compte dont on n'est pas membre | Chaque action appelle `requireAuth()` ; l'appartenance est filtrée à la lecture et répétée dans chaque écriture. Un compte inexistant et celui d'autrui répondent « introuvable » |
| Par un virement partagé, modifier ou supprimer un mouvement sur le compte privé de l'autre personne | Montant, date, type et suppression exigent l'accès aux deux comptes ; son nom n'est pas affiché sans accès |
| Découvrir tous les tags privés du référent d'un compte joint | L'autre membre ne choisit que parmi les tags déjà présents sur le compte, et le serveur le vérifie |
| Texte recherché conservé dans des journaux ou l'historique du navigateur | Recherche envoyée en POST, jamais dans l'adresse ; le titre de l'onglet ne reprend pas le nom du compte |
| Falsifier le libellé bancaire | Aucune action n'écrit `rawLabel` après la création |
| Écraser le changement d'une autre personne | L'écriture exige la version affichée |

### Limite de débit

En production, Better-Auth limite les appels à `/api/auth/*` (par exemple 3 demandes de connexion par 10 secondes et par adresse IP). Les compteurs sont enregistrés en base (table `RateLimit`) : ils sont **communs à toutes les instances** du serveur.

- L'adresse IP vient de l'en-tête `x-forwarded-for` transmis par l'hébergeur. Si vous ajoutez un proxy devant Vercel (un CDN par exemple), configurez `advanced.ipAddress.trustedProxies`. Sinon, tous les visiteurs risquent de partager le même compteur.
- La table contient des adresses IP. Les lignes périmées sont purgées quand une période de comptage se renouvelle.
- Cette limite ne concerne pas les Server Actions de l'application, réservées aux personnes connectées.

### Politique de sécurité du contenu

`src/proxy.ts` pose sur chaque page une CSP avec un jeton différent à chaque requête (`src/lib/security/csp.ts`). En production, seuls les scripts porteurs de ce jeton, et ceux qu'ils chargent, s'exécutent. Les ressources d'autres origines, les objets intégrés et l'affichage dans un cadre sont refusés. L'API a une politique entièrement fermée.

- Toutes les pages sont rendues à chaque requête, car le jeton change à chaque fois.
- En production, la seule insertion en ligne autorisée concerne les attributs `style`, nécessaires à des composants d'interface.
- En développement, la politique est assouplie pour le rechargement à chaud.
- Pour ajouter un script externe, transmettez-lui le jeton (en-tête `x-nonce`) ; pour un autre service, ajoutez son origine à la directive concernée. N'autorisez pas `unsafe-inline` pour les scripts.

### Chiffrement

`src/lib/crypto.ts` fournit `encrypt`, `decrypt` (format `ivHex:authTagHex:cipherTextHex`) et `hashImportId` (HMAC-SHA256 avec une sous-clé dérivée de `ENCRYPTION_KEY`). Les champs marqués `[CHIFFRÉ AES-256]` dans le schéma ne sont pas chiffrés automatiquement : le code qui les écrit doit appeler `encrypt`.

> **Sauvegardez `ENCRYPTION_KEY`.** Si elle est perdue ou changée, les données chiffrées sont définitivement illisibles. La rotation de clé n'est pas prévue.

### Risques connus, à traiter

| Risque | Pourquoi il reste | Ce qui le limite ou le traiterait |
|---|---|---|
| La personne qui détient `ENCRYPTION_KEY` et l'accès à la base peut tout déchiffrer | Le serveur chiffre avec une clé unique ; y remédier demanderait de refondre le chiffrement | Limiter qui détient ces secrets ; des clés par utilisateur demanderaient une autre conception |
| La personne invitée à un compte joint n'est pas notifiée par email | Choix actuel : aucun service d'envoi d'email | Pastille sur « Comptes » et alerte sur l'accueil ; prévenir la personne directement |
| L'import à venir pourrait poser un tag privé sur un compte joint, ou recréer une opération masquée | Il n'existe pas encore | Respecter la [convention du moteur de règles](#moteur-de-règles-regles-tags-onglet-règles) et passer par `isTagAllowed` (`src/lib/transactions/access.ts`) |
| Sur un compte joint, chaque membre peut modifier ou supprimer toutes les opérations, sans trace de l'auteur | Choix retenu : droits égaux ; le schéma n'enregistre pas l'auteur | N'inviter que des personnes de confiance. Un journal des modifications permettrait de savoir qui a fait quoi |
| La recherche déchiffre l'historique d'un compte jusqu'à trouver assez de lignes | La base ne peut pas chercher dans un texte chiffré | À mesurer après l'import ; au besoin, imposer une plage de dates |
| Au changement de référent (activation ou fin d'un compte joint), les libellés de substitution posés par les règles de l'ancien référent restent visibles par l'autre personne | Seuls les tags sont détachés à ces moments | Ne rien écrire de privé dans un libellé d'un compte partagé. **À traiter :** recalculer alors les transactions non corrigées avec les règles du nouveau référent |
| Les montants, les dates, les types de compte et les noms des tags sont en clair dans la base | Choix du schéma : les calculs et les tris en ont besoin | Limiter l'accès à la base ; ne rien écrire de sensible dans un nom de tag |
| Une règle très large sur un long historique peut dépasser la durée permise à une fonction Vercel | Chaque transaction doit être déchiffrée, et chaque nouveau libellé rechiffré | Réenregistrer la règle termine le travail sans risque. À mesurer avec l'import ; au besoin, traiter le recalcul en tâche de fond |
| La limite de débit n'arrête pas un afflux massif de requêtes, qui consomme aussi le quota de la base | L'application ne peut agir qu'après avoir reçu la requête | En complément, au déploiement, une règle du pare-feu Vercel sur `/api/auth/*` |

### Dépôt public

Ne versionnez jamais de secret, de base de données ni de relevé bancaire. `.gitignore` exclut `.env*` (sauf `.env.example`), les bases locales, `data/` et les fichiers `*.csv`, `*.ofx`, `*.qfx`, `*.qif`, `*.xls`, `*.xlsx`.

## Conventions de développement

- **Commentaires en français.** Chaque fonction nommée a une description (`/** … */`), vérifiée par ESLint.
- **Découpage atomique** de l'interface, vérifié par ESLint.
- **Couverture de test complète :** tout changement vient avec ses tests ; `npm test` échoue sous 100 %.
- **Sécurité :** pour chaque évolution, identifier les risques et noter comment les limiter.
- **Documentation :** garder ce README et la documentation de mise en production à jour.
- **Commits** au format [Conventional Commits](https://www.conventionalcommits.org/fr/) (`feat`, `fix`, `refactor`, `test`, `docs`, `chore`…) : un titre court, puis une description qui liste chaque point réalisé.

```text
feat(comptes): titre court

- Premier point réalisé
- Deuxième point réalisé
```

Avant de pousser :

```powershell
npm run typecheck
```

```powershell
npm run lint
```

```powershell
npm test
```

## Dépannage

| Symptôme | Cause probable |
|---|---|
| `Variables d'environnement invalides` | `.env` incomplet : le message nomme chaque variable en cause |
| Erreur `redirect_uri_mismatch` (Google) ou `redirect_uri` (GitHub) | L'adresse déclarée chez le fournisseur n'est pas **exactement** `<BETTER_AUTH_URL>/api/auth/callback/google` (ou `/github`) : `http` ou `https`, port, casse et barre finale compris. Chez Google, vérifiez qu'elle est dans **Authorized redirect URIs** du client dont l'identifiant figure dans `.env`, puis patientez : le changement n'est pas toujours immédiat |
| L'administrateur est refusé | `ADMIN_EMAIL` diffère de l'adresse transmise par le fournisseur (voir l'étape 4) |
| Erreur `429` à la connexion | Limite de débit en production : attendez quelques secondes |
| Impossible d'ajouter une passkey | La session est trop ancienne : reconnectez-vous |
| Erreur `no such table` après une mise à jour | Lancez `npm run db:setup` |
| Un script ou un style ajouté reste sans effet et la console cite `Content Security Policy` | La ressource ne respecte pas la [politique de sécurité du contenu](#politique-de-sécurité-du-contenu) |

## Dépendances à surveiller

- **ESLint 9** n'est plus maintenu, mais des plugins de `eslint-config-next` ne déclarent pas encore ESLint 10.
- **TypeScript 6** : `typescript-eslint` n'accepte pas encore TypeScript 7.
- **`effect`** est forcé en 3.22.5 (`overrides` dans `package.json`) : la version imposée par le CLI Prisma 7.10.1 est signalée comme vulnérable par `npm audit`. Retirez ce forçage quand Prisma aura mis à jour sa dépendance.
- **`@libsql/client`** reste en 0.17, version exigée par `@prisma/adapter-libsql` 7.10.1.
- **`jsdom` 29** et **`eslint-plugin-jsdoc` 62** : les versions plus récentes exigent Node.js 24.15 au minimum.
