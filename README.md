# MT Finance

Application web de gestion de finances personnelles et de patrimoine : interface complète sur ordinateur, PWA synthétique sur mobile.

**Lot 1 (socle) :** base de données, chiffrement AES-256-GCM, authentification sur liste blanche, administration des accès, compte joint à double validation et dissoluble par chacun, protections de sécurité et manifeste PWA.

**Lot 2 (référentiel) :** [comptes, tags et moteur de règles](#comptes-tags-et-règles).

**Lot 3 (opérations) :** [saisie manuelle et historique](#saisie-et-historique) de chaque compte.

**Lot 4 (import) :** [import de relevés CSV et OFX](#import-de-relevés), lus dans le navigateur, avec récapitulatif, rapprochement des saisies et résolution des conflits.

**Lot 5 (cashflow) :** [tableau de bord](#tableau-de-bord) avec filtres, chiffres clés, courbe de solde, entrées et sorties et répartition par tag. La section Investissements reste une page d'attente.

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
| `tests/integration/` | Authentification, contrôles d'accès, Server Actions, comptes, tags, moteur de règles, import, tableau de bord, compte joint, migrations, sur des bases SQLite jetables |
| `tests/ui/` | Composants, gabarits et pages (Testing Library, jsdom) |

Les réponses de GitHub sont simulées : aucun test n'appelle un service externe et aucun identifiant réel n'est nécessaire. Le rapport détaillé est écrit dans `coverage/`.

Une **clé React en double** fait échouer le test qui la provoque (`tests/helpers/setup.ts`) : React ne la signale qu'en console, et seulement en développement.

**Relevés de test :** le dépôt est public. Les tests n'utilisent que des relevés **inventés**, qui reprennent la forme des exports. N'y copiez jamais une ligne d'un vrai relevé.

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
  lib/                  env, crypto, prisma, money, input-filters, accounts/, tags/, rules/,
                        transactions/, import/, dashboard/, auth/, joint-accounts/, passkeys/,
                        security/, validations/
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
| Périmètre | Personnel ou Professionnel (la bascule du [tableau de bord](#tableau-de-bord) s'en sert) |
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
- **Archivage :** le compte passe à `isActive = false`, sans rien effacer, et peut être réactivé. Les demandes de partage en attente sont annulées. **Les calculs ignorent les comptes archivés**, et les futurs devront faire de même.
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

Une règle cherche un ou plusieurs **mots-clés** (2 à 100 caractères chacun, 20 au plus, un par ligne : « mcdo », « burger king », « kfc » pour une même règle « Restauration ») dans le libellé bancaire, sur tous les comptes ou sur un seul, puis pose un **tag**, un **libellé de substitution**, marque un **virement interne**, ou combine ces actions.

- **Recherche :** texte littéral (jamais une expression régulière), sans tenir compte des majuscules, des accents ni des espaces répétées : `peage` reconnaît `PÉAGE`.
- **Priorité :** la règle la plus haute est la plus prioritaire ; une nouvelle règle se place en bas. Chaque action vient de la première règle qui la définit : une règle peut renommer pendant qu'une autre pose le tag.
- **Virement interne :** il suffit qu'une règle reconnue le demande, quel que soit son rang. Un IBAN ou un numéro de compte fait un mot-clé précis. L'application ne devine pas les virements en associant des montants opposés : sur de vrais relevés, la plupart de ces paires étaient fausses.
- **Corrections manuelles :** une transaction marquée `isManualEdit` n'est jamais modifiée.

Chaque changement s'applique aussitôt au passé, comptes archivés compris, et annonce le nombre de transactions réellement modifiées :

| Changement | Transactions recalculées |
|---|---|
| Création | Celles que la règle reconnaît |
| Modification | Celles que reconnaît l'ancienne ou la nouvelle version |
| Suppression | Celles qu'elle reconnaissait |
| Déplacement (flèches ou gestes) | Celles que reconnaît la règle déplacée : les autres gardent le même ordre entre elles |

**Recalculer** signifie appliquer toutes vos règles : une transaction qu'aucune ne reconnaît plus perd son tag et son libellé de substitution. Corriger un mot-clé trop large répare ainsi l'historique. Le libellé bancaire d'origine n'est jamais modifié.

Le **type** n'est recalculé que pour une opération créée par un relevé (`CONFIRMED`) dont le type n'a jamais été changé à la main (`isTypeLocked`) : virement interne si une règle le demande, sinon dépense ou revenu selon le signe. Une saisie, même rapprochée, garde le type choisi.

Dans la liste, une règle affiche ses mots-clés, puis son effet : tag, nouveau libellé et compte, ce dernier seulement si la règle en vise un. Un tag n'affiche que ses usages réels. À partir de 768 px, les actions sont à droite ; sur mobile, elles sont remplacées par des [gestes](#gestes-sur-mobile).

Les libellés et les mots-clés étant chiffrés, la base ne peut pas les chercher : le serveur déchiffre et compare les transactions par lots de 500.

> **Convention du moteur.** Tant que `isManualEdit` vaut `false`, le tag et le libellé de substitution d'une opération viennent uniquement des règles, qui peuvent les réécrire. Il en va de même du type d'une opération de relevé (`DERIVED_TYPE`, `src/lib/rules/matching.ts`). La saisie et l'import la respectent ; toute nouvelle écriture doit en faire autant, avec les règles du référent du compte.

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

Avec un compte crédité, deux mouvements miroirs sont créés (`-X` et `+X`, type `INTERNAL_TRANSFER`), reliés par `transferId`. Sans lui, seul le débit est créé. **Les totaux de dépenses et de reçus excluent ce type** ; les soldes le comptent.

| Action sur un mouvement lié | Effet |
|---|---|
| Montant | Reporté sur l'autre mouvement |
| Date | Reportée sur l'autre mouvement seulement quand vous la changez : après import, chaque côté garde la date de son relevé |
| Tag ou libellé | Propre à chaque côté |
| Passage en dépense ou revenu | Après accord, l'autre mouvement est retiré (masqué s'il vient d'un relevé) |
| Suppression ou masquage | Les deux mouvements suivent |

Tout ce qui touche l'autre mouvement exige un **accès en écriture aux deux comptes** (membre, compte non archivé). Si l'autre compte a été supprimé, le mouvement restant redevient indépendant.

### Historique (`/comptes/[id]`)

- **Solde actuel :** solde initial, plus les opérations `CONFIRMED`, `RECONCILED` et `MANUAL` datées à partir du jour de départ, hors opérations masquées. Une opération antérieure est signalée « hors solde ».
- **Lignes :** libellé de substitution en titre et libellé d'origine en dessous, sinon le libellé d'origine seul.
- **Recherche et filtres :** dates, tag, statut (Toutes, Saisies manuelles non rapprochées, Virements internes, Masquées) et texte. La recherche s'exécute sur le serveur après déchiffrement, sans tenir compte des majuscules ni des accents. Elle passe par une Server Action : **le texte cherché n'apparaît jamais dans l'adresse**.
- Les lignes s'affichent par 50, jusqu'à 5 000.
- **Sélection en lot :** le bouton « Sélectionner » (ordinateur comme mobile) remplace les gestes de chaque ligne par une case, et une barre fixe en bas propose, pour les opérations cochées : **Tag** (poser, changer ou, en laissant « Aucun tag », retirer), **Libellé** (poser, changer ou, en laissant le champ vide, retirer le libellé de substitution) et **Supprimer**. Chaque action ouvre une [fenêtre ou un écran](#fenêtres-et-écrans). Seules les lignes affichées se cochent (« Tout sélectionner » aussi) ; la sélection n'existe pas parmi les opérations masquées ni sur un compte archivé. Comme à la main, changer le tag ou le libellé verrouille les opérations contre les règles, et le libellé d'origine n'est jamais touché. Pour la suppression, les saisies sont effacées et les opérations importées masquées ou effacées selon le choix ; chaque opération est traitée comme seule (virement lié compris) et un refus, par exemple un virement lié à un compte archivé, est ignoré et compté dans le message sans arrêter les autres. Les opérations introuvables, masquées entre-temps ou d'un autre compte sont ignorées de même. Le serveur revérifie l'accès au compte et à chaque opération.
- Un compte archivé se consulte sans pouvoir être modifié.

### Modifier, supprimer

- Modifiables : montant, date, type, libellé de substitution et tag. **Le libellé d'origine (`rawLabel`) ne se modifie pas** ; seul le rapprochement d'une saisie avec un relevé le remplace, une fois, par celui de la banque.
- Changer le tag ou le libellé verrouille l'opération. Changer le montant ou la date ne la verrouille pas. Changer le type verrouille seulement le type (`isTypeLocked`).
- Une opération modifiée entretemps (autre membre, règle) refuse l'enregistrement : il faut la rouvrir.
- Une opération importée (`importHash`) peut être **masquée** (`hiddenAt`) : hors solde et hors historique, restaurable par le filtre « Masquées », et jamais recréée par un nouvel import. La restauration lui réapplique les règles si elle n'est pas verrouillée. Elle peut aussi être supprimée définitivement.

## Import de relevés

La page `/import` ajoute les opérations d'un relevé à un compte **courant, professionnel ou d'épargne** actif. PEA, PEE et cryptoactifs ont une valeur variable : ils se tiennent à la main.

### Parcours

1. **Compte, puis fichier** (glissé ou choisi). Aucun compte n'est présélectionné.
2. **Récapitulatif**, avant tout enregistrement : compte destinataire, fichier, format reconnu, période, puis les fusions automatiques, les nouvelles opérations et les lignes écartées avec leur raison. Chaque fusion peut être refusée (« Ne pas fusionner »).
3. **Conflits**, s'il y en a, sur un écran dédié : la ligne de la banque à gauche, les choix à droite (au-dessus et en dessous sur mobile). Le « retour » du téléphone ramène au récapitulatif sans perdre les choix.
4. **Validation**, en une seule écriture : tout ou rien. Un bilan donne les opérations ajoutées, les saisies fusionnées et les doublons ignorés.

Si le compte, ses saisies, les règles ou le référent ont changé depuis le récapitulatif, rien n'est enregistré et un nouveau récapitulatif s'affiche.

### Formats

| Format | Particularités |
|---|---|
| CSV BoursoBank | La première colonne « Solde » est le montant. La date de valeur est retenue. Les libellés et catégories « suggérés » sont ignorés |
| CSV La Banque Postale | Ancien encodage Windows accepté. L'en-tête (numéro de compte, solde) est ignoré. Les lignes « … EN COURS » sont écartées |
| CSV Revolut | En français ou en anglais. Seules les opérations terminées dans la devise du compte sont gardées ; montant importé = montant − frais. L'épargne mêlée au compte courant est écartée |
| CSV Société Générale | Ancien encodage Windows accepté. La première ligne (numéro de compte, période, solde) reste dans le navigateur ; le récapitulatif avertit si le nombre d'opérations qu'elle annonce n'est pas celui du fichier. Le libellé retenu est le « Détail de l'écriture », et non le libellé tronqué. Les lignes d'une autre devise que le compte, ou à zéro, sont écartées |
| OFX, QFX | SGML ou XML : `FITID`, `DTPOSTED`, `TRNAMT`, `NAME` et `MEMO`. Un fichier qui réunit plusieurs comptes est refusé |

Le format est reconnu d'après le contenu. **Excel (`.xlsx`) n'est pas pris en charge.** Une ligne illisible arrête tout l'import au lieu d'être ignorée. Limites : 3 Mo et 2 000 opérations par fichier (`MAX_IMPORT_LINES`).

> **Non vérifié :** les lecteurs CSV suivent des exports observés en novembre 2026. Celui de la Société Générale n'a vu qu'un export, sans retrait ni opération en cours, et la stabilité des libellés d'un export à l'autre n'est pas vérifiée. La lecture OFX n'a été testée qu'avec des fichiers inventés. Le calcul des frais Revolut n'a pas été vu sur un export réel : le récapitulatif avertit si le solde du relevé ne le confirme pas.

### Doublons

Le serveur calcule pour chaque ligne une empreinte HMAC-SHA256 (`importHash`), propre au compte. Une empreinte déjà présente, **opérations masquées comprises**, est ignorée.

| Format | L'empreinte repose sur |
|---|---|
| OFX, QFX | `FITID` |
| Revolut | Date et heure de fin, montant, libellé et solde (la devise est celle du compte) |
| BoursoBank, La Banque Postale, Société Générale | Date, montant et libellé. Le solde de BoursoBank, donné en fin de journée, est exclu |

Les lignes identiques sont **numérotées** (1re, 2e…) : deux passages à la laverie le même jour restent deux opérations. Pour que cela reste vrai d'un import à l'autre :

- **gardez le même format** pour un compte : le même relevé en CSV puis en OFX serait importé deux fois ;
- **exportez des journées entières** ;
- si une banque réécrit le libellé d'une opération déjà importée, elle réapparaît comme nouvelle : le récapitulatif permet de le voir avant de valider.

**Ne changez pas la composition des empreintes** (`src/lib/import/fingerprint.ts`) : tout l'historique serait réimporté.

### Rapprochement des saisies

Une saisie `MANUAL` du même compte correspond à une ligne si le **montant est identique au centime** (signe compris) et si les dates sont à **3 jours au plus**. La date comparée est celle de **l'achat** quand le relevé la donne (dans le libellé d'une opération par carte, ou la date de début chez Revolut), sinon la date bancaire : la banque comptabilise souvent un achat plusieurs jours après. La Société Générale écrit cette date sans l'année (« CARTE X0000 30/12 ») : elle se déduit de la date bancaire. Pour un remboursement (« REMBT »), la date du libellé est celle de l'achat remboursé : c'est la date bancaire qui est comparée.

| Situation | Résultat |
|---|---|
| Aucune saisie possible | Nouvelle opération `CONFIRMED`, catégorisée par les règles |
| Une saisie possible pour une seule ligne | Fusion automatique |
| Plusieurs saisies, ou plusieurs lignes pour la même saisie | Départage par la ressemblance des libellés ; sinon, conflit à trancher |

Une saisie ne confirme **qu'une ligne**. À la fusion, elle devient `RECONCILED` et prend le libellé et la date de la banque. Ce que vous voyiez est conservé : votre libellé reste en titre (`customLabel`), votre tag et votre type aussi. Les règles ne complètent qu'un tag absent. L'opération est ensuite verrouillée (`isManualEdit`), pour qu'aucune règle n'efface ce libellé.

Il n'existe **pas d'annulation d'un import** : une opération importée se masque ou se supprime une à une. Relisez le récapitulatif avant de valider.

## Tableau de bord

La page d'accueil (`/`) réunit les comptes **courants, professionnels et d'épargne** actifs dont vous êtes membre. Les PEA, PEE, cryptoactifs et comptes archivés n'y figurent pas. Les montants sont en euros.

### Filtres

Chaque réglage recalcule aussitôt les chiffres et les graphiques : le navigateur fait les calculs, sans nouvel appel au serveur. **Les réglages sont conservés dans le navigateur** (`localStorage`, clé `mt-finance:filtres-du-tableau-de-bord`) et retrouvés à la visite suivante : période (préréglage ou dates personnalisées), périmètre, comptes et tags décochés, et découpage de la courbe par compte. Ils ne passent jamais par l'adresse ni par le serveur, et un enregistrement abîmé ou périmé (dates devenues invalides, par exemple) est écarté champ par champ au profit des valeurs par défaut. Le serveur et la première image affichent ces valeurs par défaut, puis les réglages enregistrés s'appliquent à l'hydratation. Vider les données du site les réinitialise.

| Réglage | Détail |
|---|---|
| Période | 7 jours, 30 jours (par défaut), 90 jours ou 1 an (365 jours), aujourd'hui compris, ou **Personnalisé** : deux dates comprises, sans date future, dix ans au plus |
| Périmètre | Tout, Perso ou Pro : coche les comptes de ce périmètre. La bascule suit ensuite les cases, et s'éteint si elles ne correspondent à aucune position. **Elle n'est proposée que si un compte du tableau de bord est au périmètre professionnel** (le type « Professionnel » ne suffit pas) |
| Comptes | Une case par compte |
| Tags | Vos tags, ceux d'un référent déjà présents sur un compte joint, et **Non catégorisé** |

Un compte ou un tag créé ensuite est coché d'office. Sur ordinateur, les cases s'ouvrent dans un menu qui laisse le tableau de bord visible ; sur mobile, elles sont réunies sur un écran.

**Un tag décoché agit sur les flux, jamais sur les soldes :** il filtre les dépenses, les reçus, la part de plaisir, les camemberts et les entrées et sorties, mais ni la courbe ni le solde actuel. Un bandeau le rappelle.

### Chiffres clés

| Chiffre | Calcul |
|---|---|
| Solde actuel cumulé | Somme des soldes des comptes cochés, calculés comme sur la page « Comptes ». La part due à des opérations datées après aujourd'hui est précisée |
| Total dépensé | Mouvements négatifs de la période, virements internes exclus, comparés à la période de même durée qui la précède. Sans dépense auparavant, aucun pourcentage |
| Total reçu | Mouvements positifs, virements internes exclus |
| Part de plaisir | Dépenses aux tags de nature « Plaisir » sur le total dépensé ; « — » sans dépense |

Les flux comptent les opérations confirmées, rapprochées et saisies, hors opérations masquées, **même antérieures à la date de départ du compte** : elles ont bien eu lieu, même si le solde initial les contient déjà.

### Graphiques

- **Solde total :** solde à la clôture de chaque jour, virements internes compris. Chaque compte part de son solde initial à sa date de départ. **Avant, il n'est pas compté** et rien n'est reconstitué à rebours : la courbe fait alors une marche, **sans repère ni note**. Un compte joint compte pour son solde entier.
  - Au-dessus : le solde à la fin de la période et sa variation. La variation additionne les mouvements de la période ; **le solde initial d'un compte entré en cours de route n'en fait pas partie**, car ce n'est pas un gain. L'écran ne le précise pas.
  - **Courbe de chaque compte :** dès deux comptes cochés, la case « Afficher la courbe de chaque compte » (ordinateur comme mobile) ajoute à la courbe du total une courbe fine par compte, avec une légende et, au survol, le solde de chacun. Un compte n'a pas de courbe avant son jour de départ. Chaque compte garde sa couleur, fixée par sa place parmi tous les comptes : décocher un compte ne change pas celle des autres. La case est mémorisée avec les autres réglages.
  - La courbe est lissée sans jamais dépasser deux jours voisins : un lissage ordinaire dessinerait des soldes qui n'ont pas existé.
  - Elle ne porte ni axe, ni date, ni montant. La ligne pointillée marque le solde de départ de la période, et un point le plus haut solde. Au survol, un trait et une infobulle donnent la date et le solde.
- **Entrées et sorties :** une paire de barres par jour jusqu'à 45 jours, par semaine (du lundi au dimanche) jusqu'à 180, par mois au-delà. Les intervalles des extrémités sont limités à la période. Les virements internes sont exclus. Comme la courbe, le graphique ne porte ni axe, ni date, ni montant : le survol les donne. Le bouton « Afficher / Masquer le détail des flux » est mémorisé dans le `localStorage` ; le graphique est affiché par défaut.
- **Camemberts :** dépenses et reçus par tag, sous leur total en grand. Chaque part a un contour vif sur un dégradé, et une pastille de pourcentage à partir de 8 %. « Non catégorisé » est en gris, en dernier. Les pourcentages, arrondis au dixième, totalisent toujours 100 %. Toucher une part ou sa ligne liste ses opérations, par 50, dans une [fenêtre ou un écran](#fenêtres-et-écrans) ; chaque nom de compte mène à son historique.
- Les valeurs de la courbe et des barres se lisent au survol, au doigt ou au clavier (flèches, Origine, Fin).

### Selon la largeur

| Largeur | Présentation |
|---|---|
| Moins de 768 px | Solde global, **reste du mois en cours** (reçu moins dépensé depuis le 1er, quelle que soit la période choisie, filtres de comptes et de tags compris) et part de plaisir ; puis la courbe et le camembert des dépenses. Les reçus et les entrées et sorties sont derrière « Voir plus de détails » |
| De 768 à 1 023 px | Les quatre chiffres clés sur deux colonnes, libellés courts, graphiques empilés : le menu latéral laisse trop peu de place |
| À partir de 1 024 px | Camemberts côte à côte et libellés complets ; les quatre chiffres clés sur une rangée à partir de 1 280 px |

### Fonctionnement

- Le serveur lit tout l'historique et envoie des **sommes par compte, jour, tag et sens**, sans libellé (`lib/dashboard/queries.ts`). Les calculs sont des fonctions pures, en centimes entiers (`lib/dashboard/metrics.ts`).
- Les graphiques sont dessinés en SVG et en CSS, **sans bibliothèque**.
- Les couleurs des graphiques et de la rangée de périodes sont dans `globals.css` (`--chart-*`, `--segment-*`). Celles de la courbe et des barres sont vérifiées pour chaque thème. En thème sombre, le vert et le rouge des barres restent proches pour certaines formes de daltonisme : la place des barres, la légende, l'infobulle et un tableau pour les lecteurs d'écran les distinguent aussi. La couleur d'un tag est la vôtre ; la légende le nomme toujours.

## Interface

### Découpage atomique

| Couche | Rôle | Peut importer |
|---|---|---|
| `atoms/` | Éléments de base (dont les composants shadcn/ui) | des atomes |
| `molecules/` | Petits assemblages à une seule fonction | atomes, molécules |
| `organisms/` | Sections complètes | atomes, molécules, organismes |
| `templates/` | Structure d'une page | toutes les couches précédentes |

Les pages de `src/app/` lisent les données et composent organismes et gabarits. ESLint bloque tout import vers une couche supérieure. `components.json` place les nouveaux composants shadcn dans `atoms/`.

### Chargement des pages

Chaque page protégée est calculée par le serveur à la demande. Au changement de page, `src/app/(app)/loading.tsx` affiche aussitôt une silhouette (`PageSkeleton`) à la place du contenu ; la navigation reste utilisable. Elle ne couvre pas l'ouverture de l'application, pendant que la mise en page protégée lit la session.

- **Droits :** chaque page appelle toujours `requireAuth()` ou `requireAdmin()` avant de lire ses données. La réponse ayant déjà commencé, une redirection ou une page introuvable est transmise dans le flux : le code HTTP peut alors rester `200`.
- **JavaScript :** Next.js le découpe déjà par page. Les graphiques n'utilisent aucune bibliothèque externe : les charger à part n'est pas utile.

### Champs de saisie

**Règle :** un champ qui attend une donnée d'un format précis ne laisse écrire que ce format.

| Champ | Ce qui s'écrit | Composant |
|---|---|---|
| Montant d'une opération | Chiffres, une virgule, deux décimales au plus, sans signe. Clavier numérique sur téléphone | `AmountField` |
| Solde initial d'un compte | De même, avec le signe moins. Le bouton « +/− » le pose ou le retire, car le clavier numérique de l'iPhone ne l'a pas | `AmountField` avec `isSigned` |
| Couleur d'un tag | « # » (ajouté s'il manque) puis six caractères de 0 à 9 et de A à F, en plus du sélecteur | `ColorField` |
| Dates, adresses email | Champs natifs du navigateur (`type="date"`, `type="email"`). Le navigateur laisse taper une adresse incomplète, mais bloque son envoi | `FormField` |
| Noms, libellés, mots-clés, recherche | Texte libre, de longueur limitée | `FormField`, `TextareaField` (mots-clés d'une règle) |

- Le point du pavé numérique devient une virgule. Les espaces et le symbole « € » d'un montant collé sont retirés.
- Une saisie refusée l'est **en entier**, avec une explication sous le champ. Elle n'est jamais coupée ni réinterprétée : « 1.234,56 » collé laisse le champ inchangé au lieu de devenir un autre montant. Les champs de montant n'ont donc pas de `maxLength`, qui couperait un texte collé. Au clavier, chaque touche est une saisie : ce qui s'affiche est ce qui sera enregistré.
- Les filtres sont dans `lib/input-filters.ts`, branchés par `hooks/use-filtered-input.ts`.
- **Ils sont un confort, pas une protection :** une requête peut contourner le navigateur, et le serveur revalide toujours chaque valeur (`lib/validations/`).

### Fenêtres et écrans

**Règle :** une action qui demande une saisie ou une confirmation ne déplie jamais de section dans la page. Elle utilise `ActionDialog` (`molecules/action-dialog.tsx`), ou `ConfirmAction` pour une simple confirmation.

| Appareil | Présentation | Fermeture |
|---|---|---|
| Ordinateur (768 px et plus) | Fenêtre centrée par-dessus la page | Croix, Annuler, Échap ou clic à côté |
| Mobile | Écran plein, comme une nouvelle page, sans l'en-tête ni la barre de navigation | « Retour », Annuler, bouton ou geste « retour » du téléphone |

- Après un succès, la fenêtre se ferme et une confirmation s'affiche. Après un refus, elle reste ouverte avec le message et la saisie.
- La liste n'étant plus visible, **le titre ou la description nomme l'élément visé** (compte, tag, règle, passkey, adresse).
- Pour le « retour », une entrée est ajoutée à l'historique à l'ouverture, sans changer d'adresse (`hooks/use-history-dialog.ts`). Un écran n'a donc pas d'adresse propre : recharger la page le referme.
- Restent dans la page : les formulaires toujours visibles (nouvelle passkey, nouvel email autorisé), la liste repliable des comptes archivés et les actions en un clic. Sur le tableau de bord, les détails repliés du mobile y restent aussi, et les filtres à cases s'ouvrent sur ordinateur dans un menu, pour voir les chiffres changer.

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

### Retour de la connexion Google sur téléphone

Dans la PWA sur Android, la page de choix du compte Google peut s'ouvrir en largeur d'ordinateur, et l'application gardait ensuite cette largeur jusqu'à une actualisation. À chaque chargement, `ViewportGuard` recharge donc **une seule fois** un téléphone (écran de moins de 768 px) dont la mise en page fait au moins 768 px. Si la largeur reste la même, par exemple avec la version pour ordinateur demandée volontairement, rien d'autre ne se passe. La page de Google elle-même ne peut pas être modifiée.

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
| Falsifier le libellé bancaire | Seul le rapprochement d'une saisie avec un relevé écrit `rawLabel` après la création |
| Écraser le changement d'une autre personne | L'écriture exige la version affichée |

### Import

| Risque | Protection |
|---|---|
| Le relevé complet, avec le numéro de compte et les soldes, arrive sur le serveur | Le fichier est lu dans le navigateur. Seules les opérations sont envoyées : dates, montant, libellé, et ce qui les identifie (`FITID`, ou horodatage et solde de la ligne chez Revolut) |
| Les libellés, qui peuvent contenir des IBAN de tiers ou des chiffres de carte | Envoyés en HTTPS, puis chiffrés en base ; le texte n'est jamais dans une adresse |
| Un envoi fabriqué sans passer par la page | Chaque valeur est revalidée (`lib/validations/import.ts`), les champs inconnus sont écartés, et le serveur calcule lui-même les empreintes, le type, le tag et le libellé |
| Écrire sur le compte d'autrui, un compte archivé ou un PEA | Appartenance, état et type filtrés au calcul, puis revérifiés dans l'écriture |
| Enregistrer autre chose que ce qui a été relu | Le serveur refait le calcul à la validation et exige la signature HMAC du récapitulatif |
| Saisie, référent ou accès modifiés pendant l'écriture ; deux imports simultanés | Transaction unique, écritures conditionnelles et unicité de `(accountId, importHash)` : tout est annulé |
| Relevé importé sur le mauvais compte | Aucun compte présélectionné ; le récapitulatif nomme le compte avant toute écriture |
| Sur un compte joint, essayer les règles privées du référent sans rien écrire | Le récapitulatif de l'autre membre ne montre ni tag, ni libellé, ni virement issus des règles |
| Fichier piégé ou démesuré | Aucune bibliothèque tierce de lecture ; limites de taille et de lignes ; le contenu est affiché comme du texte |
| Corps de requête volumineux | La limite des Server Actions passe de 1 à 2 Mo (`next.config.ts`), pour toutes les actions |

### Tableau de bord

| Risque | Protection |
|---|---|
| Voir les montants d'un compte dont on n'est pas membre | Chaque lecture filtre sur l'appartenance, le type et l'état du compte ; le détail d'une part ignore tout autre compte demandé (testé) |
| Libellés exposés dans la page | La page ne reçoit que des sommes, sans aucun libellé. Les libellés ne sont déchiffrés et envoyés que pour la part ouverte |
| Comptes, tags ou dates visibles dans des journaux | Aucun filtre dans l'adresse ; le détail passe par une Server Action (POST) |
| Découvrir les tags privés du référent d'un compte joint | Seuls les tags déjà présents sur un compte partagé sont envoyés ; de leur nature, uniquement s'ils sont « Plaisir » |
| Données financières laissées sur un appareil partagé | Le `localStorage` ne retient que l'affichage du détail des flux |
| Demande de détail fabriquée | Dates, identifiants, sens et nombre de lignes validés (`lib/validations/dashboard.ts`) |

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
| Un membre d'un compte peut fabriquer des opérations « Confirmées par relevé » | Le fichier est lu dans le navigateur : le serveur ne peut pas prouver qu'une ligne vient de la banque | « Confirmée » signifie « venue d'un import ». N'inviter sur un compte joint que des personnes de confiance |
| Sur un compte joint, l'autre membre peut découvrir l'effet des règles du référent en important ou en saisissant des libellés choisis | Les règles du référent s'appliquent à toutes les opérations du compte | Chaque essai laisse une opération visible. N'inviter que des personnes de confiance |
| Un relevé importé sur le mauvais compte se corrige opération par opération | Pas d'annulation d'import | Relire le récapitulatif. **À étudier :** « Annuler cet import », qui demande d'enregistrer le lot de chaque opération |
| Un import après le changement de libellé d'une banque, ou dans un autre format, crée des doublons | Sans identifiant bancaire, le libellé fait partie de l'empreinte | Garder le même format et relire les nouvelles opérations du récapitulatif |
| Un très long relevé peut dépasser la durée permise à une fonction Vercel ou à une transaction Turso | Non mesuré sur Vercel ni Turso | Rien n'est alors écrit : importer des périodes plus courtes |
| Sur un compte joint, chaque membre peut modifier ou supprimer toutes les opérations, sans trace de l'auteur | Choix retenu : droits égaux ; le schéma n'enregistre pas l'auteur | N'inviter que des personnes de confiance. Un journal des modifications permettrait de savoir qui a fait quoi |
| La recherche déchiffre l'historique d'un compte jusqu'à trouver assez de lignes | La base ne peut pas chercher dans un texte chiffré | À mesurer sur un long historique ; au besoin, imposer une plage de dates |
| Le tableau de bord lit tout l'historique à chaque affichage et l'envoie, regroupé, au navigateur : la page s'alourdit avec les années | Le solde d'une période dépend de tout ce qui la précède, et les filtres agissent sans attendre le serveur | Non mesuré sur Vercel ni Turso. Au besoin, calculer le solde d'ouverture sur le serveur et n'envoyer que la période |
| Sur un compte joint, la part de plaisir et la liste des tags apprennent à l'autre membre lesquels des tags visibles du référent sont « Plaisir » | L'indicateur en a besoin | Seule cette précision est envoyée. N'inviter que des personnes de confiance |
| Au changement de référent (activation ou fin d'un compte joint), les libellés de substitution posés par les règles de l'ancien référent restent visibles par l'autre personne | Seuls les tags sont détachés à ces moments | Ne rien écrire de privé dans un libellé d'un compte partagé. **À traiter :** recalculer alors les transactions non corrigées avec les règles du nouveau référent |
| Les montants, les dates, les types de compte et les noms des tags sont en clair dans la base | Choix du schéma : les calculs et les tris en ont besoin | Limiter l'accès à la base ; ne rien écrire de sensible dans un nom de tag |
| Une règle très large sur un long historique peut dépasser la durée permise à une fonction Vercel | Chaque transaction doit être déchiffrée, et chaque nouveau libellé rechiffré | Réenregistrer la règle termine le travail sans risque. À mesurer sur un long historique ; au besoin, traiter le recalcul en tâche de fond |
| La limite de débit n'arrête pas un afflux massif de requêtes, qui consomme aussi le quota de la base | L'application ne peut agir qu'après avoir reçu la requête | En complément, au déploiement, une règle du pare-feu Vercel sur `/api/auth/*` |

### Dépôt public

Ne versionnez jamais de secret, de base de données ni de relevé bancaire. `.gitignore` exclut `.env*` (sauf `.env.example`), les bases locales, `data/` et les fichiers `*.csv`, `*.tsv`, `*.ofx`, `*.qfx`, `*.qif`, `*.xls`, `*.xlsx`, `*.pdf`. Un relevé renommé avec une autre extension ne serait pas exclu : vérifiez `git status` avant de commiter.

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
