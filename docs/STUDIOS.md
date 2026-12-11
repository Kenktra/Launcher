# Studios de jeux vidéo

Le launcher contient maintenant un espace complet de studios : équipes, recrutement, projets, jeux, versions, bêta, bugs, statistiques, niveaux, badges et validation par le Super Admin.

## Portée actuelle

Le launcher fonctionne sans serveur central. Le système de studios est donc un **aperçu local** :

- les studios, jeux, statistiques et décisions de démonstration sont fictifs ;
- les actions sont enregistrées dans `localStorage` sous `gl.launcher.studios.v1` ;
- les permissions sont vérifiées dans le magasin (`src/launcher/studios/store.ts`), pas seulement dans l’interface ;
- aucun binaire de jeu n’est distribué ni exécuté ;
- l’analyse de sécurité est limitée à ce qu’un navigateur peut contrôler (fichiers décrits, formats, empreintes) ;
- l’environnement de test isolé et l’analyse antivirus réelle restent à brancher sur le serveur central.

L’interface affiche cette limite en haut de chaque page et dans la fiche de validation.

## Architecture

```
src/launcher/studios/
  types.ts          modèle complet
  permissions.ts    rôles, permissions et contrôle d’accès
  model.ts          niveaux, badges, score, analyses, formatage
  seed.ts           cinq studios de démonstration
  store.ts          magasin zustand persisté + toutes les actions
src/launcher/pages/studios/
  PublicPages.tsx   découverte, fiche publique, recrutement, classements, portail bêta, suivi des candidatures
  ManagePage.tsx    espace studio, équipe, identité, notifications
  RecruitmentTab.tsx
  ProjectsTab.tsx   projets, Kanban, tâches, commentaires, historique
  MessagesTab.tsx   salons, annonces, messages privés
  GamesTab.tsx      fiches, soumissions, versions, bêta, bugs
  AnalyticsTab.tsx  statistiques globales et par jeu
  AdminPage.tsx     file de validation, studios, niveaux, historique
  components.tsx    composants partagés
```

## Rôles et permissions

Rôles : fondateur, directeur, développeur, designer, testeur, community manager.

Le fondateur garde toujours toutes les permissions. Les autres rôles sont modifiables par le studio. Chaque action sensible appelle `requirePermission` avant de modifier l’état. L’interface utilise la même fonction `can`, donc un bouton masqué et une action refusée utilisent la même règle.

## Flux de publication

1. Le studio crée une fiche de jeu.
2. Il joint un build et une version, puis envoie une demande.
3. Le jeu passe « en validation » (ou reste publié dans le cas d’une mise à jour).
4. Le Super Admin examine les fichiers, l’intégrité, l’analyse locale, les notes et le retour.
5. Il accepte, refuse ou demande des modifications. Un refus ou une demande de modification exige un motif.
6. En cas d’acceptation, la version est publiée, l’ancienne est conservée dans l’historique, l’XP et les badges sont mis à jour, et le studio reçoit une notification.

Aucune décision n’est automatique. Un jeu soumis n’apparaît jamais dans la page publique.

Le Super Admin voit aussi le contenu de la version (notes, nouveautés, corrections, technique) avant de décider.

## Règles d’intégrité

Le magasin local applique déjà ces garde-fous, même si le serveur central devra les reproduire :

- une offre garde son identifiant et son studio ;
- une offre ne peut pas proposer le rôle fondateur ;
- le nombre de places ne peut pas devenir négatif ;
- une candidature déjà acceptée ou refusée ne peut plus changer ;
- une offre sans place ne peut plus accepter de candidat ;
- la version d’un jeu ne change que par une publication acceptée ;
- une mise à jour doit avoir une version supérieure à la version publiée ;
- un studio suspendu ne peut pas publier ;
- un jeu déjà publié ne peut pas être accepté une deuxième fois comme première publication.

## Bêta et candidatures

Un testeur invité voit le programme bêta sur la page publique du studio, avec le build, les retours et un formulaire de retour. Un candidat voit ses candidatures et les messages du studio sur la page Recrutement.

## Migration vers le serveur

Le passage au serveur devra :

1. déplacer `studios`, `games`, `submissions`, `decisions`, etc. dans une base avec isolation par studio ;
2. remplacer `requireAdmin` et `requirePermission` par des contrôles d’API, avec le pseudo fourni par la session signée et non par l’appelant ;
3. stocker les builds hors du navigateur, avec URL temporaires, empreintes et journal d’accès ;
4. exécuter l’analyse antivirus et les builds dans un environnement jetable ;
5. conserver les décisions dans un journal immuable ;
6. alimenter les statistiques depuis les lancements réels, avec déduplication et limites anti-fraude.

Le magasin local peut servir de référence fonctionnelle, mais il ne doit jamais être considéré comme une frontière de sécurité.
