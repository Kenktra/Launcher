/**
 * Définitions des pages serveur du centre de contrôle.
 *
 * Chaque entrée décrit un contrat prévu pour le futur serveur central. Aucun
 * champ ne porte de valeur de démonstration et aucune action n'est exécutée
 * localement : la page générique affiche uniquement l'attente du serveur.
 */

export type ServerFeatureId =
  | 'publishing'
  | 'studios'
  | 'catalog'
  | 'storage'
  | 'reports'
  | 'health'
  | 'audit'
  | 'ecosystem';

export interface ServerFeatureField {
  label: string;
  detail: string;
}

export interface ServerFeatureAction {
  label: string;
  detail: string;
}

export interface ServerFeatureSafeguard {
  title: string;
  description: string;
}

export interface ServerFeatureDefinition {
  id: ServerFeatureId;
  path: string;
  label: string;
  title: string;
  description: string;
  permission: string;
  permissionLabel: string;
  summary: string;
  fields: ServerFeatureField[];
  actions: ServerFeatureAction[];
  safeguards: ServerFeatureSafeguard[];
  audit: string[];
}

export const SERVER_FEATURE_PAGES: ServerFeatureDefinition[] = [
  {
    id: 'publishing',
    path: '/control-center/publishing',
    label: 'Publication',
    title: 'Publication & revue',
    description:
      'Workflow de soumission, de revue et de publication des builds. Aucun jeu ne peut être publié ou retiré depuis cet appareil.',
    permission: 'developer.publish',
    permissionLabel: 'Publier un jeu',
    summary:
      'Le serveur vérifiera le studio, la version, les fichiers et l’approbation avant d’exposer un jeu au catalogue.',
    fields: [
      { label: 'Builds en revue', detail: 'Nombre de soumissions en attente de décision.' },
      { label: 'Dernière soumission', detail: 'Date et auteur de la dernière version soumise.' },
      { label: 'Versions publiées', detail: 'Versions actuellement servies par le catalogue.' },
      { label: 'Statut de la revue', detail: 'État du workflow de publication pour le studio.' },
    ],
    actions: [
      { label: 'Soumettre une version', detail: 'Envoie un build signé au workflow de revue.' },
      { label: 'Approuver une version', detail: 'Rend le build visible après vérification.' },
      { label: 'Rejeter une version', detail: 'Refuse un build avec un motif conservé dans l’audit.' },
      { label: 'Retirer du catalogue', detail: 'Dépublie un jeu sans effacer les données des joueurs.' },
    ],
    safeguards: [
      {
        title: 'Validation du build',
        description:
          'Le serveur vérifiera le manifeste, la taille et l’empreinte SHA-256 avant toute publication.',
      },
      {
        title: 'Revue obligatoire',
        description:
          'Une version ne pourra pas devenir publique sans une décision explicite et attribuée à un compte autorisé.',
      },
      {
        title: 'Séparation des responsabilités',
        description:
          'La permission de soumettre un build ne donnera pas automatiquement le droit de l’approuver.',
      },
    ],
    audit: [
      'Chaque soumission, approbation et rejet sera attribué à un compte.',
      'Un rejet conservera son motif et la version concernée.',
      'Le retrait d’un jeu préservera l’historique et les statistiques existantes.',
    ],
  },
  {
    id: 'studios',
    path: '/control-center/studios',
    label: 'Studios',
    title: 'Studios & équipes',
    description:
      'Pages publiques et espaces de travail des studios. Les membres, la propriété et les projets seront gérés par le serveur.',
    permission: 'studios.manage',
    permissionLabel: 'Gérer un studio',
    summary:
      'Le serveur vérifiera l’appartenance au studio et la propriété avant d’autoriser une modification d’équipe ou de projet.',
    fields: [
      { label: 'Studios enregistrés', detail: 'Studios réellement créés sur la plateforme.' },
      { label: 'Membres', detail: 'Comptes rattachés à un studio avec leur rôle interne.' },
      { label: 'Projets actifs', detail: 'Projets non archivés rattachés à un studio.' },
      { label: 'Vérification', detail: 'État de vérification publique du studio.' },
    ],
    actions: [
      { label: 'Créer un studio', detail: 'Crée un espace de travail serveur avec un propriétaire.' },
      { label: 'Ajouter un membre', detail: 'Ajoute un compte après vérification de son accord.' },
      { label: 'Transférer la propriété', detail: 'Change le propriétaire avec une confirmation des deux parties.' },
      { label: 'Vérifier un studio', detail: 'Marque un studio comme vérifié après contrôle.' },
    ],
    safeguards: [
      {
        title: 'Propriété vérifiée',
        description:
          'Chaque action d’équipe contrôlera le rôle du compte dans le studio concerné, jamais un identifiant fourni par le client.',
      },
      {
        title: 'Consentement des membres',
        description:
          'Un compte ne sera pas ajouté à un studio sans une invitation acceptée ou une règle explicite.',
      },
      {
        title: 'Pages publiques contrôlées',
        description:
          'La visibilité d’une page de studio sera décidée côté serveur et pourra être retirée immédiatement.',
      },
    ],
    audit: [
      'Les changements de propriétaire et de membres seront enregistrés.',
      'La vérification d’un studio indiquera l’administrateur qui l’a accordée.',
      'Les projets déplacés ou archivés resteront attribués à leur studio d’origine.',
    ],
  },
  {
    id: 'catalog',
    path: '/control-center/catalog',
    label: 'Catalogue',
    title: 'Catalogue & jeux',
    description:
      'Fiches publiées, visibilité et archivage du catalogue central. La bibliothèque de cet appareil reste séparée et locale.',
    permission: 'catalog.manage',
    permissionLabel: 'Gérer le catalogue',
    summary:
      'Aucune création rapide de jeu n’est proposée. Une fiche devra passer par le studio et le workflow de publication.',
    fields: [
      { label: 'Jeux publiés', detail: 'Fiches visibles dans le catalogue central.' },
      { label: 'En attente', detail: 'Fiches ou versions bloquées avant publication.' },
      { label: 'Archivés', detail: 'Jeux retirés du catalogue mais conservés pour l’historique.' },
      { label: 'Dernière mise à jour', detail: 'Dernière modification d’une fiche publiée.' },
    ],
    actions: [
      { label: 'Publier une fiche', detail: 'Expose une fiche validée, jamais un simple formulaire local.' },
      { label: 'Dépublier', detail: 'Retire la fiche du catalogue sans supprimer les bibliothèques.' },
      { label: 'Archiver', detail: 'Conserve la fiche et son historique en lecture administrative.' },
      { label: 'Modifier les métadonnées', detail: 'Met à jour titre, description et classification.' },
    ],
    safeguards: [
      {
        title: 'Pas de faux jeu',
        description:
          'Aucune route locale ne fabriquera une fiche ou un build pour remplir le catalogue.',
      },
      {
        title: 'Métadonnées validées',
        description:
          'Les textes, images et classifications seront contrôlés côté serveur avant publication.',
      },
      {
        title: 'Téléchargement distinct de l’installation',
        description:
          'Un téléchargement enregistré ne sera jamais présenté comme une installation sur l’appareil.',
      },
    ],
    audit: [
      'Chaque publication ou dépublication sera attribuée à un compte.',
      'Les archivages conserveront la raison et la date de la décision.',
      'Les modifications de métadonnées sensibles seront journalisées.',
    ],
  },
  {
    id: 'storage',
    path: '/control-center/storage',
    label: 'Stockage',
    title: 'Fichiers & stockage',
    description:
      'Stockage des builds, quotas et intégrité des fichiers. Les valeurs affichées resteront indisponibles jusqu’au serveur central.',
    permission: 'storage.manage',
    permissionLabel: 'Gérer le stockage',
    summary:
      'Le serveur possédera les fichiers, les quotas et les empreintes. Le launcher local ne supprimera aucun build distant.',
    fields: [
      { label: 'Espace utilisé', detail: 'Somme réelle des builds stockés côté serveur.' },
      { label: 'Quota', detail: 'Limite configurée pour la plateforme ou un studio.' },
      { label: 'Builds stockés', detail: 'Fichiers conservés avec leur version et leur studio.' },
      { label: 'Dernier contrôle d’intégrité', detail: 'Date de la dernière vérification des empreintes.' },
    ],
    actions: [
      { label: 'Vérifier les empreintes', detail: 'Recalcule et compare les SHA-256 des builds servis.' },
      { label: 'Purger une version', detail: 'Supprime un build après vérification des dépendances.' },
      { label: 'Renouveler un quota', detail: 'Modifie une limite avec une justification enregistrée.' },
    ],
    safeguards: [
      {
        title: 'Intégrité avant diffusion',
        description:
          'Un fichier dont l’empreinte ne correspond pas au manifeste sera refusé par le serveur.',
      },
      {
        title: 'Suppression contrôlée',
        description:
          'Une purge vérifiera les références avant de supprimer un build et sera toujours auditée.',
      },
      {
        title: 'Aucune donnée locale présentée comme distante',
        description:
          'Les fichiers de cet appareil ne seront pas comptés dans le stockage de la plateforme.',
      },
    ],
    audit: [
      'Les purges et changements de quota seront attribués à un administrateur.',
      'Les échecs de contrôle d’intégrité seront conservés.',
      'Les versions supprimées resteront référencées dans l’historique.',
    ],
  },
  {
    id: 'reports',
    path: '/control-center/reports',
    label: 'Signalements',
    title: 'Signalements & modération',
    description:
      'File de modération et décisions sur les signalements. Aucune sanction automatique n’est appliquée par cet aperçu local.',
    permission: 'reports.resolve',
    permissionLabel: 'Traiter les signalements',
    summary:
      'Le serveur enregistrera le signalement, la preuve, la décision et son auteur avant toute mesure sur un compte.',
    fields: [
      { label: 'Signalements ouverts', detail: 'Signalements en attente de prise en charge.' },
      { label: 'En revue', detail: 'Signalements assignés à un modérateur.' },
      { label: 'Résolus', detail: 'Décisions closes sur la période consultée.' },
      { label: 'Motifs actifs', detail: 'Motifs configurés par la plateforme.' },
    ],
    actions: [
      { label: 'Prendre en charge', detail: 'Assigne un signalement sans le fermer.' },
      { label: 'Résoudre', detail: 'Clôt un signalement avec une décision et un motif.' },
      { label: 'Rejeter', detail: 'Clôt un signalement jugé non fondé.' },
      { label: 'Restreindre un compte', detail: 'Applique une mesure serveur avec une durée explicite.' },
    ],
    safeguards: [
      {
        title: 'Décision humaine',
        description:
          'Aucune sanction ne sera appliquée automatiquement par le launcher ou par le serveur sans décision traçable.',
      },
      {
        title: 'Preuve conservée',
        description:
          'Le contenu signalé et le motif resteront accessibles aux seuls comptes autorisés.',
      },
      {
        title: 'Recours possible',
        description:
          'Une mesure devra indiquer sa durée et le moyen de la contester.',
      },
    ],
    audit: [
      'Chaque décision indiquera le modérateur, la cible et le motif.',
      'Les mesures temporaires conserveront leur date d’expiration.',
      'Les accès au contenu signalé seront limités et journalisés.',
    ],
  },
  {
    id: 'health',
    path: '/control-center/health',
    label: 'Santé système',
    title: 'Santé système',
    description:
      'Disponibilité, sauvegardes et tâches du futur serveur. Aucune valeur de démonstration n’est affichée ici.',
    permission: 'system.manage',
    permissionLabel: 'Gérer le système',
    summary:
      'Le diagnostic sera exécuté par le serveur central. Le launcher local ne peut ni redémarrer ni sauvegarder une plateforme absente.',
    fields: [
      { label: 'Disponibilité', detail: 'État des services centraux mesuré côté serveur.' },
      { label: 'Base de données', detail: 'État de la base et de ses migrations.' },
      { label: 'Dernière sauvegarde', detail: 'Date et résultat de la dernière sauvegarde vérifiée.' },
      { label: 'File de tâches', detail: 'Tâches en attente, en cours et en échec.' },
    ],
    actions: [
      { label: 'Lancer un diagnostic', detail: 'Exécute les contrôles de disponibilité côté serveur.' },
      { label: 'Sauvegarder maintenant', detail: 'Déclenche une sauvegarde vérifiée et datée.' },
      { label: 'Redémarrer un service', detail: 'Action sensible, confirmée et auditée.' },
    ],
    safeguards: [
      {
        title: 'Maintenance sans verrouillage admin',
        description:
          'Le mode maintenance bloquera les routes de jeu tout en laissant l’administration protégée accessible.',
      },
      {
        title: 'Sauvegardes restaurables',
        description:
          'Une sauvegarde ne sera déclarée valide qu’après un test de restauration documenté.',
      },
      {
        title: 'Redémarrage contrôlé',
        description:
          'Tout redémarrage exigera une confirmation explicite et laissera une entrée d’audit.',
      },
    ],
    audit: [
      'Les diagnostics et redémarrages seront attribués à un administrateur.',
      'Les échecs de sauvegarde resteront visibles.',
      'Les changements de mode maintenance seront datés.',
    ],
  },
  {
    id: 'audit',
    path: '/control-center/audit',
    label: 'Audit',
    title: 'Journal d’audit',
    description:
      'Historique des décisions administratives sensibles. Cette page restera en lecture seule, même quand le serveur sera disponible.',
    permission: 'audit.read',
    permissionLabel: 'Lire l’audit',
    summary:
      'Le journal sera écrit par le serveur. Aucun événement de démonstration n’est affiché et aucune entrée ne pourra être modifiée depuis le launcher.',
    fields: [
      { label: 'Événements enregistrés', detail: 'Nombre réel d’entrées sur la période consultée.' },
      { label: 'Période couverte', detail: 'Première et dernière décision conservées.' },
      { label: 'Dernière décision', detail: 'Action sensible la plus récente avec son auteur.' },
      { label: 'Rétention', detail: 'Durée de conservation configurée côté serveur.' },
    ],
    actions: [
      { label: 'Exporter une période', detail: 'Produit un export signé des entrées autorisées.' },
      { label: 'Vérifier l’intégrité', detail: 'Contrôle la chaîne des entrées du journal.' },
    ],
    safeguards: [
      {
        title: 'Journal en ajout seul',
        description:
          'Une entrée d’audit ne pourra être ni modifiée ni supprimée par une route administrative normale.',
      },
      {
        title: 'Auteur et cible explicites',
        description:
          'Chaque entrée contiendra le compte auteur, l’action, la cible et l’horodatage serveur.',
      },
      {
        title: 'Aucun secret journalisé',
        description:
          'Les mots de passe, jetons et clés ne seront jamais recopiés dans le journal.',
      },
    ],
    audit: [
      'La consultation du journal sera elle-même une action auditée.',
      'Les exports conserveront leur demande et leur auteur.',
      'Une rupture de la chaîne d’intégrité sera signalée explicitement.',
    ],
  },
  {
    id: 'ecosystem',
    path: '/control-center/ecosystem',
    label: 'Écosystème',
    title: 'Gouvernance & écosystème',
    description:
      'Modules enregistrés, clients API et versions du contrat. Les modules restent des définitions sans exécution tant que le serveur ne les valide pas.',
    permission: 'modules.manage',
    permissionLabel: 'Gérer les modules',
    summary:
      'Le serveur contrôlera les portées, les dépendances et les jetons des clients. Aucun module local ne sera exécuté.',
    fields: [
      { label: 'Modules enregistrés', detail: 'Métadonnées réellement stockées par le serveur.' },
      { label: 'Clients API', detail: 'Applications autorisées avec leurs portées.' },
      { label: 'Version du contrat', detail: 'Version du contrat partagé servie aux clients.' },
      { label: 'Dernière revue', detail: 'Date de la dernière revue de compatibilité.' },
    ],
    actions: [
      { label: 'Enregistrer un module', detail: 'Ajoute une définition de module après validation de son manifeste.' },
      { label: 'Révoquer un client', detail: 'Invalide immédiatement les jetons d’une application.' },
      { label: 'Publier un contrat', detail: 'Diffuse une version compatible du contrat partagé.' },
    ],
    safeguards: [
      {
        title: 'Aucun code arbitraire',
        description:
          'Un module restera une métadonnée inerte. L’enregistrer ne chargera ni n’exécutera son code.',
      },
      {
        title: 'Portées minimales',
        description:
          'Chaque client API recevra uniquement les permissions nécessaires à son usage.',
      },
      {
        title: 'Compatibilité vérifiée',
        description:
          'Une version de contrat incompatible sera refusée avant sa publication.',
      },
    ],
    audit: [
      'L’enregistrement et l’activation d’un module seront attribués à un administrateur.',
      'La révocation d’un client conservera son auteur et son motif.',
      'Les changements de contrat indiqueront la version précédente et la nouvelle.',
    ],
  },
];

export function getServerFeature(id: ServerFeatureId): ServerFeatureDefinition {
  const feature = SERVER_FEATURE_PAGES.find((item) => item.id === id);
  if (!feature) throw new Error(`Page serveur inconnue : ${id}`);
  return feature;
}
