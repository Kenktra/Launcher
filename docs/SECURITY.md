# Politique et Architecture de Sécurité — GameLauncher (`SECURITY.md`)

> **Note de mise à jour (8 décembre 2026)** — Ce document décrit le prototype historique
> ASP.NET Core/PostgreSQL/Tauri. Le système actuellement exécuté est le serveur Node/Express
> `server.ts` avec un store JSON local, décrit dans `README.md`, `docs/ARCHITECTURE.md` et
> `docs/INSTALLATION.md`. Les références à PostgreSQL, MinIO/S3, Identity/PBKDF2 et aux
> installateurs desktop ne s'appliquent pas à l'application livrée.


## 1. Authentification, Sessions & Contrôle d'Accès (RBAC)
- **Hachage des mots de passe** : `PasswordHasher<ApplicationUser>` d'ASP.NET Core Identity (PBKDF2-HMAC-SHA512 salé avec itérations élevées) ; aucun mot de passe en clair n'est jamais journalisé ni stocké.
- **Protection contre la force brute** :
  - Verrouillage automatique de compte (`LockoutOnFailure = true`, seuil de 5 échecs).
  - Limitation de débit HTTP (`RateLimiter` ASP.NET Core) sur les endpoints sensibles (`/api/auth/login`, `/api/auth/register`, `/api/auth/forgot-password`).
- **Gestion et révocation des sessions** : chaque connexion crée une entrée `UserSession` contenant uniquement le hachage `SHA-256` du Refresh Token, l'appareil et la date d'expiration. L'utilisateur ou un administrateur peut révoquer immédiatement une session individuelle ou bloquer un compte entier.
- **Autorisation côté serveur obligatoire** : les 6 rôles (`Visitor`, `Member`, `Developer`, `Moderator`, `Administrator`, `SuperAdmin`) et leurs permissions granulaires sont systématiquement contrôlés par les policies ASP.NET Core sur chaque route. L'interface masque les actions non pertinentes uniquement pour l'ergonomie.

## 2. Sécurité des Uploads, Archives & Manifestes (`game.manifest.json`)
- **Validation stricte des images** : vérification de la taille maximale (10 Mo) et inspection des *magic bytes* réels (`PNG`, `JPEG`, `WEBP`) indépendamment de l'extension fournie par le client.
- **Inspection des archives `.zip` (Anti-Zip-Slip & Bomb Guard)** :
  - Vérification de chaque entrée d'archive (côté C# à l'upload et côté Rust à l'extraction Desktop).
  - Rejet immédiat de tout chemin contenant `..`, un préfixe absolu (`/`, `\`, `C:`) ou un lien symbolique sortant du répertoire cible.
  - Contrôle de la taille totale décompressée et calcul en flux continu de l'empreinte cryptographique `SHA-256`.
- **Neutralisation des commandes arbitraires dans `game.manifest.json`** :
  - Le schéma et `ManifestSecurityValidator` interdisent tout métacaractère d'interpréteur shell (`;`, `&`, `|`, `` ` ``, `$`, `<`, `>`, retours chariot) dans `entryPoint` et `arguments`.
  - Les processus ne sont **jamais** lancés via `cmd.exe /c` ou `sh -c`, mais exclusivement par invocation directe `Command::new(executable_path).args(...)` sans interprétation shell.

## 3. Isolation des Jeux Tiers (Web & Desktop)
- **Interdiction absolue de lancement natif depuis le Web** : le navigateur n'exécute que des cibles `web` / `html5` servies dans une `<iframe sandbox>` restreinte.
- **Sécurité d'exécution Desktop (Tauri 2 + Rust)** :
  1. **Vérification d'intégrité obligatoire** : recalcul `SHA-256` avant extraction et avant lancement/réparation.
  2. **Confirmation explicite de premier lancement** : un exécutable tiers ne peut démarrer pour la première fois qu'après validation éclairée de l'utilisateur dans une boîte de dialogue dédiée affichant l'éditeur, le chemin et l'empreinte `SHA-256`.
  3. **Moindre privilège** : aucun jeu n'est lancé avec élévation administrateur ; le répertoire de travail est confiné au dossier d'installation du jeu et les variables sensibles du launcher ne sont pas transmises au sous-processus.
  4. **Capabilities Tauri v2 minimales** : seules les commandes IPC explicitement déclarées dans `src-tauri/src/lib.rs` sont exposées au frontend.

## 4. Protection des Secrets & Journalisation d'Audit
- Aucune clé privée S3, clé de signature JWT ou clé d'API externe (Steam, Discord) n'est présente dans `src/` ni versionnée dans Git (`.env` exclu dans `.gitignore`, modèle `.env.example` fourni).
- Toutes les opérations sensibles (création/blocage d'utilisateur, changement de rôle, approbation/rejet de publication, suppression de jeu, modification de paramètres) sont enregistrées dans `AuditLogs`.
