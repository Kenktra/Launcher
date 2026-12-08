# Sécurité — GameLauncher

Ce document décrit les contrôles réellement implémentés par le serveur Node/Express de ce dépôt.
Il ne décrit pas un modèle théorique ou un prototype supprimé.

## Comptes et sessions

- **Mot de passe** : hachage `scrypt` avec sel aléatoire et comparaison à temps constant. Aucun mot
  de passe en clair n'est stocké ou journalisé.
- **Super Admin unique** : compte réservé `Kenktra_7003`, non supprimable, non désactivable et non
  rétrogradable. Un second Super Admin est refusé côté serveur.
- **Bootstrap** : jeton à usage unique, comparé sous forme hachée, consommé après initialisation.
  Le jeton généré est écrit dans `data/superadmin-bootstrap-token.txt` avec des permissions
  restreintes et n'est affiché qu'au démarrage.
- **Sessions** : jetons d'accès et refresh tokens stockés hachés ; révocation individuelle ou globale.
  Les sessions actives vivent en mémoire : un redémarrage force la ré-authentification.
- **Rate limiting** : fenêtres glissantes sur la connexion, l'inscription et le bootstrap. Les comptes
  désactivés sont refusés même avec un mot de passe valide.
- **Récupération** : jetons de réinitialisation à usage unique, expirants et stockés hachés.

## Autorisation

- Chaque route sensible vérifie la session **et** la permission côté serveur ; l'interface ne fait
  que refléter la décision.
- Les rôles globaux (Super Admin, Administrator, Moderator, Publication Manager, Developer, Member)
  sont distincts des rôles internes de studio. Un rôle de studio ne donne aucun pouvoir global.
- Seul le Super Admin attribue les rôles privilégiés et prend les décisions de publication
  (approbation, refus, demande de modifications, publication, suspension, archivage).
- Les brouillons, soumissions et fichiers en revue restent privés : un Administrateur ou un
  Gestionnaire de publication non membre du studio ne peut pas les lire.
- Les routes legacy de création rapide, de soumission/publication directe et de lancement de
  brouillon sont retirées (`410`) ou renvoient `404` ; elles ne peuvent plus contourner le workflow.

## Fichiers et builds

- Taille limitée, extensions autorisées/bloquées, lecture des magic bytes et empreinte **SHA-256**
  calculée côté serveur.
- Noms de stockage aléatoires ; aucun chemin fourni par le client n'est utilisé directement.
- Aucun fichier soumis n'est exécuté par le serveur ou le tableau de bord.
- Seuls les fichiers de la version publique sont téléchargeables sans session ; les fichiers en revue
  exigent un jeton et un droit de revue ou d'appartenance au studio.
- **Aucun antivirus** n'est disponible dans cet environnement. L'interface l'indique explicitement et
  ne prétend jamais qu'un fichier est sûr.

## Installateurs du client de bureau

- Le serveur ne liste que les fichiers présents dans `public/releases/` dont le nom respecte la
  convention `GameLauncher-<version>-<plateforme>-<architecture>.<extension>` et dont l'extension est
  autorisée pour la plateforme.
- La taille et l'empreinte SHA-256 sont calculées côté serveur ; le client ne fabrique aucun lien.
- Les téléchargements sont servis en pièce jointe avec `X-Content-Type-Options: nosniff`.
- `express.static` refuse les traversées de dossier ; le reste du dépôt n'est pas exposé.
- Le navigateur ne lance jamais un installateur : l'utilisateur doit vérifier l'empreinte avant de
  l'exécuter.

## Audit et données

- Les actions sensibles (bootstrap, rôles, studios, décisions de publication, suspensions,
  paramètres) sont journalisées avec acteur, cible, états avant/après, date et IP.
- La persistance est un fichier JSON écrit atomiquement (fichier temporaire puis renommage) dans
  `data/platform-store.json`. Les uploads sont dans `data/uploads/<projectId>/`.
- Les jetons, mots de passe et secrets ne sont jamais renvoyés par l'API ; les réponses admin sont
  filtrées.

## Limites connues

- Pas d'antivirus, pas de MFA, pas d'envoi d'e-mail réel (les jetons de récupération sont fournis par
  le flux de développement).
- Les sessions actives sont en mémoire ; un redémarrage les invalide.
- Aucun installateur publié n'est livré : le parcours web reste la voie disponible.
