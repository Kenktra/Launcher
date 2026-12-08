# Backend Supabase — GameLauncher personnel

Ce backend est conçu pour le **free tier Supabase**, sans serveur à héberger.
Il couvre :

- comptes **pseudo + mot de passe**, sans e-mail ;
- code de récupération à usage unique ;
- profils publics, amis, bibliothèques partagées, blocage ;
- appareils et synchronisation multi-appareil ;
- miniatures compressées dans un bucket privé ;
- snapshots de bannis/ignorés **lisibles** depuis les autres appareils, mais
  modifiables uniquement sur l'appareil propriétaire ;
- **aucun chemin local, exécutable, argument ou dossier de travail** stocké.

Le backend ne remplace pas le cœur local Rust : la bibliothèque locale reste
la source de vérité hors-ligne ; Supabase sert de relais entre appareils et de
couche sociale.

---

## 1. Architecture

| Élément | Rôle |
|---|---|
| `profiles` | Pseudo unique, nom affiché, bio, avatar, visibilité de bibliothèque. |
| `devices` | Appareils du compte, plateforme, dernière activité, révocation. |
| `games` | Métadonnées synchronisées par appareil ; **pas** de chemins/exécutables. |
| `friendships` | Demandes et amitiés (`pending`, `accepted`, `declined`, `blocked`). |
| `blocks` | Blocages entre profils. |
| `user_settings` | Thème, animations, mode performance, sync. |
| `recovery_codes` | Hash PBKDF2 du code de récupération, tentatives, verrouillage. |
| `rate_limits` | Compteurs fenêtrés pour inscription/connexion/récupération. |
| `curation_snapshots` | Bannis/ignorés par appareil, en lecture seule ailleurs. |
| bucket `covers` | Miniatures privées ; URLs signées via Edge Function. |
| Edge Functions | Validation, auth, social, devices, sync, couvertures, santé. |

### Authentification sans e-mail

Supabase Auth stocke un **e-mail synthétique interne** :
`<pseudo>@users.gamelauncher.local`. Cet e-mail n'est jamais affiché, jamais
envoyé et n'est pas utilisé pour la récupération. Les fonctions :

1. créent l'utilisateur Auth avec `email_confirm: true` via la clé service ;
2. laissent un trigger créer `profiles` et `user_settings` ;
3. enregistrent le hash du code de récupération dans `recovery_codes`, jamais dans les métadonnées Auth lisibles par le client ;
4. renvoient le **code de récupération en clair une seule fois** à l'inscription ;
5. permettent la connexion en résolvant le pseudo vers l'e-mail interne ;
6. permettent la réinitialisation avec le code, puis génèrent un nouveau code.

> Si l'hébergeur Auth refuse le domaine `.local`, remplacer
> `INTERNAL_EMAIL_DOMAIN` dans `supabase/functions/_shared/constants.ts` par un
> domaine réservé valide (par exemple `users.gamelauncher.invalid`) et recréer
> les comptes. Aucun e-mail n'est jamais envoyé dans les deux cas.

### Données jamais synchronisées

Les fonctions `sync-push` valident et rejettent les clés de métadonnées
interdites (`path`, `filePath`, `executable`, `args`, `workdir`, `target`,
`shortcut`, etc.). Les tables n'ont aucune colonne pour ces valeurs. Les
snapshots de curation rejettent aussi les clés qui ressemblent à un chemin
absolu ; elles doivent être stables (package Android, AppID Steam, bundle id,
nom + éditeur).

---

## 2. Création du projet Supabase (une seule fois)

1. Créer un compte gratuit sur <https://supabase.com> et un projet **Free**.
   - Choisir une région proche.
   - Noter l'URL du projet, la clé `anon` et la clé `service_role`.
   - La clé **service_role ne doit jamais entrer dans l'app**.
2. Installer la CLI :
   ```bash
   bunx supabase@latest --version
   # ou : npm install -g supabase
   ```
3. Se connecter :
   ```bash
   bunx supabase login
   # ou : export SUPABASE_ACCESS_TOKEN=...
   ```
4. Lier le projet :
   ```bash
   bunx supabase link --project-ref <project-ref>
   ```
5. Pousser le schéma :
   ```bash
   bunx supabase db push
   ```
   Les migrations créent les tables, index, triggers, politiques RLS, fonctions
   SQL et le bucket privé `covers`.
6. Déployer les fonctions :
   ```bash
   # Fonctions publiques (pas de JWT au premier appel)
   bunx supabase functions deploy register --no-verify-jwt
   bunx supabase functions deploy login --no-verify-jwt
   bunx supabase functions deploy recover-password --no-verify-jwt
   bunx supabase functions deploy health --no-verify-jwt

   # Fonctions authentifiées
   bunx supabase functions deploy account
   bunx supabase functions deploy delete-account
   bunx supabase functions deploy profile
   bunx supabase functions deploy profile-search
   bunx supabase functions deploy friends-list
   bunx supabase functions deploy friend-request
   bunx supabase functions deploy friend-respond
   bunx supabase functions deploy block-user
   bunx supabase functions deploy device-register
   bunx supabase functions deploy device-list
   bunx supabase functions deploy device-revoke
   bunx supabase functions deploy sync-push
   bunx supabase functions deploy sync-pull
   bunx supabase functions deploy curation-snapshot
   bunx supabase functions deploy cover-upload
   bunx supabase functions deploy cover-url
   ```
   `supabase/config.toml` déclare aussi `verify_jwt = false` pour les quatre
   fonctions publiques. La CLI 3.x récente peut générer un `config.jsonc` ;
   dans ce cas, les options `--no-verify-jwt` ci-dessus restent la référence.

7. Dans **Authentication → Providers → Email** :
   - garder le provider Email activé ;
   - désactiver **Enable email signups** (les comptes sont créés par la
     fonction `register` avec la clé service) ;
   - désactiver **Confirm email** ;
   - mettre la longueur minimale du mot de passe à **10** ;
   - ne configurer aucun SMTP : aucun e-mail ne doit être envoyé.

8. Vérifier que le bucket `covers` existe et est **privé**. La migration le crée
   avec une limite de 512 Ko et les types WebP/JPEG/PNG.

9. Renseigner côté app (variables publiques, jamais la clé service) :
   ```env
   # Build frontend : le client Rust reçoit ces valeurs via la commande Tauri.
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon-key>
   # Ou, pour le client Rust au lancement :
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_ANON_KEY=<anon-key>
   ```
   L'app appelle les Edge Functions via Rust/`reqwest`, pas via un SDK dans la
   WebView. Le refresh token est écrit dans un fichier local `0600` du dossier
   de données de l'application ; l'access token reste en mémoire. Aucun jeton
   de session n'est exposé au JavaScript de l'interface.

---

## 3. Free tier et pause

Le plan Free Supabase inclut notamment :

- **500 Mo** de base de données ;
- **1 Go** de stockage ;
- **50 000** utilisateurs actifs mensuels ;
- **5 Go** d'egress ;
- **2** projets actifs maximum.

Un projet Free est **mis en pause après environ 7 jours sans activité
suffisante**. Un ping quotidien garde le projet éveillé : le workflow GitHub
Actions `supabase-keepalive.yml` appelle `health`, qui exécute une requête
légère sur `profiles`. L'app peut aussi appeler `health` au démarrage.

Si le projet est déjà en pause, le ping ne le réveille pas : il faut le
restaurer depuis le dashboard Supabase. Ce point est une limite du free tier,
pas un bug de l'app.

Les miniatures doivent rester compressées (**WebP, < 150 Ko** côté client,
512 Ko maximum côté serveur). 1 Go de stockage représente plusieurs milliers de
jaquettes ; les images originales lourdes ne sont jamais envoyées.

---

## 4. Contrat API

Toutes les réponses suivent :

```json
{ "ok": true, "data": { ... } }
```

ou :

```json
{ "ok": false, "error": { "code": "invalid_field", "message": "..." } }
```

Les fonctions authentifiées attendent `Authorization: Bearer <access_token>`.
Les fonctions publiques sont `register`, `login`, `recover-password`, `health`.
La recherche de profils se fait en **GET** `profile-search?q=...` (2 à 50
caractères) ; les autres actions sociales sont en POST JSON.

### Comptes

| Fonction | Méthode | Corps / paramètres | Réponse |
|---|---|---|---|
| `register` | POST | `{ pseudo, password, displayName? }` | `profile`, `settings`, `session?`, `recoveryCode` |
| `login` | POST | `{ pseudo, password }` | `profile`, `settings`, `session` |
| `recover-password` | POST | `{ pseudo, recoveryCode, newPassword }` | nouveau `recoveryCode` |
| `account` | GET | — | `profile`, `settings` |
| `account` | PATCH | `displayName?`, `bio?`, `avatarUrl?`, `libraryVisibility?`, `settings?` | `profile`, `settings` |
| `account` | DELETE | `{ password }` | `{ deleted: true }` |
| `delete-account` | POST | `{ password }` | `{ deleted: true }` |

Le pseudo est immuable après création. Le code de récupération est à usage
unique et remplacé à chaque réinitialisation réussie. Sans code, le compte ne
peut pas être récupéré : c'est le compromis « aucun e-mail ».

### Social

| Fonction | Méthode | Corps / paramètres | Réponse |
|---|---|---|---|
| `profile` | GET | `?id=` ou `?pseudo=` | profil public, statut d'amitié, bibliothèque si autorisée |
| `profile-search` | GET | `?q=` (2–50 caractères) | `{ results }` : profils publics + statut d'amitié |
| `friends-list` | GET | — | `friends`, `incoming`, `outgoing` |
| `friend-request` | POST | `{ pseudo }` | amitié `pending` |
| `friend-respond` | POST | `{ friendshipId, action: "accept"\|"decline" }` | amitié mise à jour |
| `block-user` | POST | `{ userId, blocked: boolean }` | `{ blocked }` |

La visibilité de bibliothèque vaut `public`, `friends` (défaut) ou `private`.
Un blocage masque le profil, la bibliothèque et empêche les demandes.

### Appareils et sync

| Fonction | Méthode | Corps / paramètres | Réponse |
|---|---|---|---|
| `device-register` | POST | `{ deviceKey, name, platform, appVersion? }` | appareil |
| `device-list` | GET | — | appareils (y compris révoqués) |
| `device-revoke` | POST | `{ deviceId }` | appareil révoqué |
| `sync-push` | POST | `{ deviceId, games[], settings?, curation? }` | compteurs appliqués |
| `sync-pull` | GET | `?deviceId=&since?` | jeux, réglages, appareils, curation |
| `curation-snapshot` | GET | `?deviceId?` | snapshots de tous les appareils |
| `curation-snapshot` | PUT | `{ deviceId, bans[], ignored[] }` | snapshot de l'appareil |

`games[]` accepte : `id`, `deviceId`, `title`, `platform`, `favorite`,
`playtimeSeconds`, `externalId`, `metadata`, `addedAt`, `deletedAt`, `revision`.
La clé `coverPath` est gérée uniquement par `cover-upload`. Les métadonnées sont
limitées à 8 Ko et nettoyées récursivement. Un jeu ne peut être poussé que par
son appareil propriétaire, et un appareil révoqué ne peut plus pousser.

`curation-snapshot` en lecture renvoie les snapshots de **tous** les appareils du
compte ; en écriture, il n'accepte que l'appareil qui appelle. C'est la
lecture seule inter-appareils demandée.

### Couvertures

| Fonction | Méthode | Corps / paramètres | Réponse |
|---|---|---|---|
| `cover-upload` | POST | multipart `gameId`, `file` | `path`, `signedUrl` |
| `cover-url` | GET | `?path=<userId>/<gameId>.webp` | `signedUrl`, `expiresAt` |
| `health` | GET | — | `{ status, service, time }` |

Le bucket est privé. Aucune écriture directe n'est autorisée : `cover-upload`
vérifie la propriété du jeu, la taille et le type, puis stocke via la clé
service. `cover-url` vérifie la visibilité de la bibliothèque avant de signer
une URL d'une heure.

---

## 5. RLS et sécurité

- RLS activé sur toutes les tables.
- Les clients authentifiés lisent uniquement :
  - leur profil et les profils publics ;
  - leurs appareils, jeux, réglages et snapshots de curation ;
  - les jeux d'une bibliothèque publique ou d'un ami accepté, via
    `can_view_library`.
- Les écritures passent par les Edge Functions avec la clé service ; aucune
  politique d'écriture directe n'est fournie pour les jeux, appareils, amitiés,
  blocages, réglages ou curation.
- `recovery_codes` et `rate_limits` n'ont aucune politique : service role only.
- Le pseudo est immuable (trigger).
- Les clés service ne sont jamais renvoyées au client, jamais dans les logs.
- Les fonctions valident les entrées, limitent la taille des métadonnées et
  appliquent un rate limiting en base (`consume_rate_limit`).
- Les snapshots de curation rejettent les clés de type chemin local.

---

## 6. Vérifications locales sans Docker

Cette machine n'a pas Docker ; les vérifications suivantes sont possibles :

```bash
# Syntaxe SQL (parseur)
# Syntaxe TypeScript/Deno
deno check supabase/functions/*/index.ts
```

Le dépôt ne contient aucune credential. Le déploiement (`db push`,
`functions deploy`) est volontairement laissé à l'utilisateur, qui doit créer
son projet gratuit. Aucune fonction n'a été déployée par l'agent.

---

## 7. Keepalive GitHub Actions

Créer les secrets de dépôt :

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Le workflow quotidien appelle :

```bash
curl -fsS "$SUPABASE_URL/functions/v1/health" \
  -H "apikey: $SUPABASE_ANON_KEY"
```

Il ne met jamais la clé service dans les logs. Si les secrets sont absents, le
workflow s'arrête proprement sans échouer.

---

## 8. Limites connues

- Le free tier peut mettre le projet en pause ; restauration dashboard parfois
  nécessaire.
- 500 Mo de base et 1 Go de stockage : suffisant pour un usage personnel, pas
  pour une communauté massive.
- Aucun e-mail : perte du code de récupération = compte définitivement
  inaccessible. L'app doit afficher le code une fois et proposer de le copier.
- Les profils publics et amis sont une couche sociale minimale : pas de
  catalogue, studios, publication, admin ni modération globale.
- Les jaquettes sont des miniatures ; les images originales et les chemins
  locaux restent sur l'appareil.
- La synchronisation est de type « dernière révision gagnante » par jeu ; les
  conflits de temps de jeu sont agrégés par appareil.
