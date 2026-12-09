# Game Launcher Host Test — Windows 11

Cette version est un **test séparé**. Elle ne remplace pas le launcher normal.

## Télécharger

Le workflow **Host test installer** publie une prerelease `host-test-v...`
dans l’onglet Actions ou dans la liste des releases GitHub. Les assets :

- `GameLauncher-HostTest-windows-x64-setup.exe`
- `GameLauncher-HostTest-windows-x64.msi`
- `SHA256SUMS-host-test.txt`

Le fichier stable pointe vers le dernier build test. L’installateur est non
signé : SmartScreen peut afficher un avertissement.

## Ce que fait cette version

- Elle s’installe à côté du launcher normal : produit
  `Game Launcher Host Test`, identifiant `com.gamelauncher.hosttest`, données
  séparées.
- Elle ajoute une page **Host test** dans la barre latérale.
- Le bouton **Démarrer le host** lance un petit service local.
- Le bouton **Arrêter le host** coupe le service.
- Le host écoute seulement sur `127.0.0.1` (port `47800`, ou un port libre si
  celui-ci est occupé). Aucun autre PC ne peut se connecter.
- Un code à usage unique est généré à chaque démarrage. Il est affiché dans
  l’application. La page web locale le demande avant d’afficher l’état du host.
  Le code sert une seule fois : pour un nouveau code, arrête et redémarre le
  host.
- Quand le host tourne, fermer la fenêtre ne le coupe pas : l’application reste
  dans la zone de notification Windows. L’icône permet de rouvrir la fenêtre,
  d’arrêter le host ou de quitter.
- Les mises à jour automatiques sont désactivées dans cette version test.

Ce host est un **test de rôle**. Il ne lance pas de jeu, ne scanne pas le PC et
ne contacte aucun serveur. Le service local est une page de test avec le code.

## Construire localement

```bash
cd apps/desktop
VITE_HOST_TEST=1 VITE_APP_VERSION=1.2.0 \
  bunx @tauri-apps/cli build \
  --config src-tauri/tauri.host-test.conf.json \
  --features host-test
```

Le build demande Rust, les dépendances Tauri Windows et le CLI Tauri. Le
workflow GitHub Actions fait le build sur `windows-latest`.

## Sécurité

- Le service écoute sur `127.0.0.1` uniquement.
- Le code change à chaque démarrage et n’est pas écrit sur le disque.
- La page locale vérifie l’en-tête `Host`, refuse les codes faux après un court
  délai, utilise un cookie de session `HttpOnly` et une politique CSP sans
  ressource externe.
- Aucune donnée du launcher normal n’est partagée : l’identifiant de
  l’application test est différent.

Pour arrêter le host et quitter complètement, utilise le menu de l’icône dans
la zone de notification, puis **Quitter**.
