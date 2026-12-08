# Game Launcher — launcher personnel natif

Application **native** (Tauri 2 + React/TypeScript) avec un cœur local **Rust/SQLite**.
Ce n’est plus un site web ni une plateforme communautaire : la bibliothèque, les scans,
les lancements et les données de jeu restent sur l’appareil.

## Fonctionnalités

- **Bibliothèque locale** : ajout par fichier ou dossier, titres, arguments, dossier de
  travail et jaquette personnalisée.
- **Lancement natif** : Windows `.exe` et `.lnk`, macOS `.app`, Linux AppImage,
  `.desktop` et scripts avec confirmation explicite.
- **Scan de jeux installés** : dossiers Steam, applications, bundles macOS, entrées
  `.desktop`, avec progression, annulation et timeout.
- **Connus** : accepte, ignore ou bannis un résultat. Les bannis/ignorés restent locaux
  et sont visibles en lecture seule depuis les autres appareils.
- **Temps de jeu** : mesuré à la fin du processus quand le lanceur peut l’attendre.
- **Neuf thèmes** Liquid Glass / neutres, favoris, recherche, tri, couvertures de secours.
- **Comptes optionnels** : pseudo + mot de passe, sans e-mail, avec code de récupération
  à usage unique. Profils publics, amis et bibliothèques partagées.
- **Synchronisation optionnelle** : temps de jeu, favoris, thèmes, réglages et
  appartenance des appareils. **Jamais** de chemins, exécutables, arguments, dossiers de
  travail ou raccourcis. Révocation d’appareil, snapshots de curation en lecture seule.

## Stack

| Couche | Technologie |
|---|---|
| Interface | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Hôte natif | Tauri 2 (desktop, Android, iOS) |
| Cœur local | Rust, SQLite (`crates/launcher-core`) |
| Backend optionnel | Supabase Free (Postgres, Auth, Storage, Edge Functions) |
| CI | GitHub Actions : tests, build desktop, APK Android, projet iOS non signé |

## Démarrage

Prérequis : Bun, Rust stable et les dépendances système Tauri de votre OS
(voir [`docs/BUILD.md`](docs/BUILD.md)).

```bash
bun install
bun run dev                 # aperçu web (sans lancement natif)
bun run desktop:dev         # fenêtre Tauri + Vite
```

Vérifications :

```bash
bun run lint
bun run test:ui
bun run build
cargo test -p launcher-core
```

Build natif local :

```bash
bun run desktop:build
# ou
cd apps/desktop
bunx tauri build
```

Les installateurs desktop et l’APK Android sont produits par
`.github/workflows/release.yml` (release brouillon). Voir
[`docs/BUILD.md`](docs/BUILD.md) pour Windows/macOS/Linux/Android/iOS et les
avertissements de signature.

## Synchronisation (optionnelle)

Le backend est décrit dans [`docs/SUPABASE.md`](docs/SUPABASE.md). Créez un projet
Supabase Free, poussez les migrations et déployez les Edge Functions, puis fournissez
les variables **publiques** :

```env
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<anon-key>
# Pour le build frontend, les mêmes valeurs en VITE_ :
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

La clé `service_role` ne doit jamais être mise dans l’application, le dépôt ou un
build. L’application transmet uniquement l’URL et la clé anonyme au client Rust ; les
jetons de session sont conservés dans un fichier local `0600`, jamais dans le
JavaScript de l’interface.

Sans ces variables, l’application reste **100 % locale** : comptes et amis sont
simplement indisponibles, sans erreur bloquante.

## Structure

| Chemin | Rôle |
|---|---|
| `src/launcher/` | Shell, pages, store, pont Tauri et composants de la bibliothèque |
| `crates/launcher-core/` | SQLite, ajout, lancement, scan, palettes, sync locale |
| `apps/desktop/src-tauri/` | Commandes Tauri, client Supabase Rust/reqwest, configuration |
| `supabase/` | Migrations SQL et Edge Functions (optionnel) |
| `.github/workflows/` | CI et release brouillon multi-plateformes |
| `docs/BUILD.md` | Prérequis et builds détaillés |
| `docs/SUPABASE.md` | Schéma, API et déploiement du backend gratuit |

## Limites connues

- Cette VM de développement n’a pas GTK/WebKit, Xcode, Java ni Android SDK : les
  builds Tauri desktop, Android et iOS **n’ont pas été exécutés ici**. La CI est le
  chemin prévu ; un test d’installation réel reste nécessaire.
- Le scan et le lancement arbitraire d’applications ne sont pas autorisés par iOS.
  iOS est limité à la bibliothèque synchronisée ; les liens profonds ne sont pas
  encore branchés. AltStore / SideStore avec un Apple ID gratuit est documenté,
  sans certificat payant.
- Android est pris en charge par Tauri, mais l’accès aux fichiers et le lancement
  dépendent des permissions et des intents du système ; les builds APK sont
  debug-signés pour sideload.
- Les jaquettes distantes et l’upload Storage sont préparés côté backend, mais la
  synchronisation des images n’est pas encore branchée dans l’interface. Les
  couvertures restent locales ; les jeux distants utilisent une couverture de secours.
- Aucun projet Supabase réel n’est fourni : le déploiement et les tests distants
  doivent être faits avec votre compte gratuit.
