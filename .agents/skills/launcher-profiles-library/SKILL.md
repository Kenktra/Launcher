---
name: launcher-profiles-library
description: "Internal notes for the native Game Launcher: local profiles, device-wide game library and favorites, per-account theme/interface preferences, settings storage migrations, secure launch arguments, and the server-pending control center. Use before changing accounts, libraries, preferences or admin preview pages."
license: internal-skillia
compatibility: "Game Launcher native (React + Tauri/browser bridge)"
metadata:
  origin: "internal"
  verified_date: "2026-12-09"
---

# Profils, bibliothèque et paramètres du launcher

> Document interne pour les agents. Il ne décrit pas une fonctionnalité visible du launcher.
> Le launcher actuel est **natif et hors ligne**. Il n'y a pas de serveur central.

## 1. Vérité actuelle à ne pas contredire

| Donnée | Portée réelle | Source |
|---|---|---|
| Profil local (`pseudo`, `displayName`, `createdAt`) | Appareil | `src/launcher/store.ts`, `src/launcher/bridge.ts` |
| Jeux ajoutés, temps de jeu | **Appareil entier**, partagé par tous les profils locaux | SQLite en Tauri, pont `localStorage` en navigateur |
| Favoris | **Appareil entier**, pas par utilisateur | `LocalGame.favorite` |
| Thème sélectionné | **Par compte local**, clé = pseudo en minuscules | `src/launcher/customizer/store.ts` |
| Navigation compacte, animations, notifications | **Par compte local** | `src/launcher/accountPreferences.ts` |
| Sessions, rôles, permissions, audit, catalogue publié | Serveur central absent | pages `/control-center/*` en attente |
| Bibliothèques par compte, favoris par utilisateur | Serveur central absent | ne pas les simuler |

Conséquences :

- Ne jamais écrire qu'un changement de profil bascule la bibliothèque ou les favoris : ce n'est pas le cas.
- Ne jamais déduire une permission serveur d'un réglage local, d'un rôle affiché ou d'un bouton masqué.
- Les comptes réels ne doivent recevoir ni statistiques, ni sessions, ni collections fictives.
- Le centre de contrôle est un **aperçu local** ouvert ; il ne revendique aucune protection admin tant que le serveur n'existe pas.

## 2. Clés de stockage et migrations

Clés navigateur (`src/launcher/bridge.ts`, stores Zustand) :

- `gl.launcher.profile.v1`
- `gl.launcher.password.v1` — ne jamais journaliser, afficher ou copier son contenu
- `gl.launcher.accounts.v1`
- `gl.launcher.games.v1`
- `gl.launcher.settings.v1`
- `gl.launcher.customizer.v1`
- `gl.launcher.account-preferences.v1`

Règles de migration :

1. Toute préférence persistée porte une version (`version: 1`) et une fonction de normalisation des valeurs absentes ou invalides.
2. `accountPreferences` utilise `merge` pour re-normaliser les données stockées et accepte les anciennes formes partielles ; les champs manquants reprennent les valeurs par défaut.
3. Ne jamais réutiliser une clé de stockage pour un autre compte. La clé de préférences et de thème est `pseudo.trim().toLowerCase()`.
4. Une migration ne doit jamais transformer un réglage local en permission, en session ou en rôle serveur.
5. Pour un futur fichier de paramètres sur disque, écrire une sauvegarde `.bak` avant migration et refuser de démarrer sur des données non analysables.
6. Après migration, vérifier qu'un compte ne voit ni le thème ni les préférences d'un autre compte.

Valeurs par défaut actuelles :

- thème : `neutral-gray` ;
- navigation compacte : `false` ;
- réduction des animations : `false` ;
- notifications dans l'application : `true`.

## 3. Bibliothèque et ajouts administratifs

Contrat local actuel :

- `LibraryPage` affiche uniquement les jeux réellement enregistrés sur l'appareil.
- Les favoris sont un booléen du jeu local ; ils ne sont pas encore séparés par compte.
- Un jeu retiré de la bibliothèque locale conserve son enregistrement de statistiques dans la mesure où le stockage local le permet ; ne pas prétendre que le serveur conserve des données qu'il n'a pas.

Contrat prévu pour le serveur (non implémenté) :

- La bibliothèque d'un compte fusionne l'activité réelle, les collections, les favoris et les ajouts administratifs, en excluant les titres retirés.
- Un ajout ou retrait administratif est visible par le joueur et produit une entrée d'audit.
- Le retrait d'un titre préserve ses statistiques et ses données de jeu.
- Un build **téléchargé** n'est pas une **installation sur l'appareil**. Ne jamais afficher « installé » sans inventaire local fiable.
- Les modules futurs restent des définitions sans page ; leur enregistrement ne charge ni n'exécute de code.
- Les modules livrés (page locale ou aperçu serveur) ont une page accessible. Les tableaux des modules serveur restent vides et affichent « impossible de récupérer » tant que le serveur n'existe pas.

## 4. Arguments de lancement

- Les arguments sont stockés sous forme de tableau `string[]` (`LocalGame.metadata.args`), jamais concaténés dans une ligne de commande shell.
- Le lancement passe par la commande native `launcher_launch_game` avec `allowScripts` explicite. Un fichier `.sh`, `.bat`, `.cmd` ou un script doit demander une confirmation claire à l'utilisateur.
- Ne pas ajouter d'échappement maison qui transforme un tableau en chaîne shell. La validation doit se faire sur chaque argument.
- Le futur serveur devra valider les arguments d'un build publié (liste blanche ou règles du manifeste) avant de les transmettre au client. Un champ de configuration de module ne doit jamais devenir une commande exécutable.
- Un chemin ou un argument fourni par un utilisateur ne doit pas être interprété comme du code, un script ou une URL active.

## 5. Centre de contrôle (aperçu serveur)

- Routes : `/control-center`, `/control-center/modules`, `/themes`, `/accounts`, `/preferences`, `/system`.
- Les pages lisent les vraies données locales et affichent `—` pour toute valeur serveur absente.
- Les actions serveur (activation de module, publication de thème, permissions, audit, maintenance, inscriptions, ajout/retrait de bibliothèque) sont désactivées explicitement. Ne pas les remplacer par des toggles qui ne font rien.
- Toute future garde d'autorisation doit être exécutée **avant** la route concernée. Cacher un lien n'est pas une protection.
- Les thèmes suivent la priorité obligatoire > rôle > personnel > global. Un thème privé ne doit jamais être envoyé à un compte non autorisé. Les tokens CSS seront validés côté serveur.
- Les métriques serveur ne doivent jamais être remplies avec des compteurs de démonstration. Un téléchargement enregistré ne prouve pas une installation.

## 6. Vérification

- `bun run lint`, `bun run build`, `bun run test:ui`, `bun run version:check`.
- Tests ciblés : `src/__tests__/controlCenter.test.tsx` (préférences par compte, pages, modules actifs et non livrés, métriques serveur indisponibles, routes, bibliothèque locale).
- Vérifier manuellement qu'un second compte n'hérite pas des préférences du premier.
- Vérifier qu'aucune page n'affiche un nombre serveur inventé et qu'aucun bouton d'administration ne prétend agir sans serveur.
