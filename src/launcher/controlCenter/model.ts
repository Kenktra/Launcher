/**
 * Modèle local du centre de contrôle.
 *
 * Ce fichier ne contient volontairement que des métadonnées de prévisualisation
 * et des définitions destinées au futur serveur central. Aucun module n'y est
 * exécuté, activé ou chargé dynamiquement.
 */

export type ModuleCategory =
  | 'Catalogue'
  | 'Progression'
  | 'Social'
  | 'Création'
  | 'Système'
  | 'Personnalisation';

export type ModuleAvailability = 'local' | 'reference';

export type ModuleScope = 'public' | 'role' | 'user' | 'private';

export interface ControlModuleDefinition {
  id: string;
  name: string;
  description: string;
  version: string;
  category: ModuleCategory;
  localRoute: string | null;
  availability: ModuleAvailability;
  scope: ModuleScope;
  enabled: boolean;
  permissions: string[];
  dependencies: string[];
  config: Record<string, string | number | boolean>;
}

/**
 * `availability` décrit ce que le module peut réellement faire :
 * - local : une page de ce launcher natif rend déjà un service réel ;
 * - reference : la page du module existe, mais ses données viennent du serveur.
 *
 * Tous les modules sont actifs : chacun ouvre une page. Un module serveur
 * affiche ses tableaux vides tant que le serveur central n'existe pas.
 */
export const CONTROL_MODULES: ControlModuleDefinition[] = [
  {
    id: 'library',
    name: 'Bibliothèque',
    description: 'Catalogue personnel, filtres, tri et accès aux fiches de jeux.',
    version: '1.0.0',
    category: 'Catalogue',
    localRoute: '/library',
    availability: 'local',
    scope: 'public',
    enabled: true,
    permissions: ['library.read'],
    dependencies: [],
    config: { defaultView: 'grid', showInstalledFirst: true },
  },
  {
    id: 'discover',
    name: 'Discover',
    description: 'Découverte éditoriale du catalogue public.',
    version: '1.0.0',
    category: 'Catalogue',
    localRoute: null,
    availability: 'reference',
    scope: 'public',
    enabled: true,
    permissions: ['catalog.read'],
    dependencies: [],
    config: {},
  },
  {
    id: 'statistics',
    name: 'Statistiques',
    description: 'Temps de jeu, dernière activité et répartition par jeu.',
    version: '1.0.0',
    category: 'Progression',
    localRoute: '/progress',
    availability: 'local',
    scope: 'user',
    enabled: true,
    permissions: ['statistics.read'],
    dependencies: [],
    config: {},
  },
  {
    id: 'profile',
    name: 'Profil joueur',
    description: 'Profil communautaire : identité, avatar, bannière, confidentialité et badges.',
    version: '1.0.0',
    category: 'Progression',
    localRoute: '/profile',
    availability: 'local',
    scope: 'public',
    enabled: true,
    permissions: ['profile.edit'],
    dependencies: [],
    config: {},
  },
  {
    id: 'achievements',
    name: 'Badges et succès',
    description: 'Badges réels attribués automatiquement selon des conditions vérifiées et distinctions de l’administration.',
    version: '1.0.0',
    category: 'Progression',
    localRoute: '/progress',
    availability: 'local',
    scope: 'user',
    enabled: true,
    permissions: ['achievements.read'],
    dependencies: ['statistics'],
    config: {},
  },
  {
    id: 'xp-levels',
    name: 'XP et niveaux',
    description: 'Progression XP, niveau et titre du joueur, calculés en local.',
    version: '1.0.0',
    category: 'Progression',
    localRoute: '/progress',
    availability: 'local',
    scope: 'user',
    enabled: true,
    permissions: ['statistics.read'],
    dependencies: ['statistics'],
    config: {},
  },
  {
    id: 'friends',
    name: 'Amis',
    description: 'Amis, demandes, jeux en commun et profils.',
    version: '1.0.0',
    category: 'Social',
    localRoute: '/friends',
    availability: 'local',
    scope: 'user',
    enabled: true,
    permissions: ['friends.read'],
    dependencies: ['profile'],
    config: {},
  },
  {
    id: 'friend-activity',
    name: 'Activité des amis',
    description: 'Flux d’activité réel des amis et des profils, filtré par la confidentialité.',
    version: '1.0.0',
    category: 'Social',
    localRoute: '/community',
    availability: 'local',
    scope: 'user',
    enabled: true,
    permissions: ['friends.read'],
    dependencies: ['friends'],
    config: {},
  },
  {
    id: 'studios',
    name: 'Studios',
    description: 'Pages publiques et espaces de travail des studios.',
    version: '1.0.0',
    category: 'Création',
    localRoute: null,
    availability: 'reference',
    scope: 'public',
    enabled: true,
    permissions: ['studios.read'],
    dependencies: [],
    config: {},
  },
  {
    id: 'publishing',
    name: 'Publication de jeux',
    description: 'Création de projets, soumission de versions et workflow de revue.',
    version: '1.0.0',
    category: 'Création',
    localRoute: null,
    availability: 'reference',
    scope: 'role',
    enabled: true,
    permissions: ['developer.publish'],
    dependencies: ['studios'],
    config: {},
  },
  {
    id: 'downloads',
    name: 'Téléchargements',
    description: 'Jeux installés sur cet appareil ; builds distants avec le serveur central.',
    version: '1.0.0',
    category: 'Système',
    localRoute: '/downloads',
    availability: 'local',
    scope: 'user',
    enabled: true,
    permissions: ['games.download'],
    dependencies: [],
    config: { maxConcurrent: 3 },
  },
  {
    id: 'notifications',
    name: 'Notifications',
    description: 'Notifications de plateforme et de publication.',
    version: '1.0.0',
    category: 'Système',
    localRoute: null,
    availability: 'reference',
    scope: 'user',
    enabled: true,
    permissions: ['notifications.read'],
    dependencies: [],
    config: {},
  },
  {
    id: 'messaging',
    name: 'Messagerie',
    description: 'Messagerie privée entre membres. Un autre membre connecté est nécessaire.',
    version: '1.0.0',
    category: 'Social',
    localRoute: null,
    availability: 'reference',
    scope: 'user',
    enabled: true,
    permissions: ['messages.read'],
    dependencies: ['profile'],
    config: {},
  },
  {
    id: 'collections',
    name: 'Collections',
    description: 'Groupes calculés avec les jeux réellement enregistrés sur cet appareil.',
    version: '1.0.0',
    category: 'Catalogue',
    localRoute: null,
    availability: 'local',
    scope: 'user',
    enabled: true,
    permissions: ['library.read'],
    dependencies: ['library'],
    config: {},
  },
  {
    id: 'favorites',
    name: 'Favoris',
    description: 'Jeux favoris et accès rapide depuis la bibliothèque.',
    version: '1.0.0',
    category: 'Catalogue',
    localRoute: '/library',
    availability: 'local',
    scope: 'user',
    enabled: true,
    permissions: ['library.read'],
    dependencies: ['library'],
    config: {},
  },
  {
    id: 'leaderboard',
    name: 'Classements',
    description: 'Classement global des joueurs. Il faut d’autres comptes en ligne pour comparer.',
    version: '1.0.0',
    category: 'Social',
    localRoute: null,
    availability: 'reference',
    scope: 'public',
    enabled: true,
    permissions: ['leaderboard.read'],
    dependencies: ['statistics'],
    config: {},
  },
  {
    id: 'play-history',
    name: 'Historique de jeu',
    description: 'Derniers lancements et temps cumulé, enregistrés sur cet appareil.',
    version: '1.0.0',
    category: 'Progression',
    localRoute: '/progress',
    availability: 'local',
    scope: 'user',
    enabled: true,
    permissions: ['statistics.read'],
    dependencies: ['statistics'],
    config: {},
  },
  {
    id: 'community',
    name: 'Communauté',
    description: 'Recherche de joueurs, profils publics, activité et suggestions.',
    version: '1.0.0',
    category: 'Social',
    localRoute: '/community',
    availability: 'local',
    scope: 'public',
    enabled: true,
    permissions: ['community.read'],
    dependencies: [],
    config: {},
  },
  {
    id: 'customization',
    name: 'Personnalisation du launcher',
    description: 'Préférences d’affichage, thème personnel et organisation de l’interface.',
    version: '1.0.0',
    category: 'Personnalisation',
    localRoute: '/settings',
    availability: 'local',
    scope: 'user',
    enabled: true,
    permissions: ['preferences.edit'],
    dependencies: [],
    config: {},
  },
];

export interface ModuleDataPreview {
  tableTitle: string;
  description: string;
  columns: string[];
}

/**
 * Forme réelle des tableaux de chaque module web. Les colonnes sont affichées
 * sans aucune ligne inventée tant que le serveur central n'est pas connecté.
 */
export const MODULE_DATA_PREVIEWS: Record<string, ModuleDataPreview> = {
  library: {
    tableTitle: 'Jeux de cet appareil',
    description: 'Données locales réellement enregistrées.',
    columns: ['Jeu', 'Plateforme', 'Temps de jeu', 'Favori'],
  },
  discover: {
    tableTitle: 'Jeux à découvrir',
    description: 'Sélection éditoriale du catalogue public.',
    columns: ['Jeu', 'Studio', 'Genre', 'Date de sortie'],
  },
  statistics: {
    tableTitle: 'Temps de jeu par jeu',
    description: 'Temps et dernière activité réellement enregistrés sur cet appareil.',
    columns: ['Jeu', 'Temps de jeu', 'Dernière activité', 'Favori'],
  },
  profile: {
    tableTitle: 'Profil local',
    description: 'Champs réellement enregistrés sur cet appareil.',
    columns: ['Champ', 'Valeur', 'Visibilité'],
  },
  achievements: {
    tableTitle: 'Succès locaux',
    description: 'Succès calculés avec les faits enregistrés sur cet appareil.',
    columns: ['Succès', 'Condition', 'État', 'Progression'],
  },
  'xp-levels': {
    tableTitle: 'Progression XP',
    description: 'Niveau, XP et titre calculés avec les données de cet appareil.',
    columns: ['Niveau', 'XP', 'Titre', 'Progression'],
  },
  'friend-activity': {
    tableTitle: 'Activité des amis',
    description: 'Flux d’activité sociale reçu du serveur central.',
    columns: ['Ami', 'Jeu', 'Activité', 'Date'],
  },
  messaging: {
    tableTitle: 'Conversations',
    description: 'Messages privés reçus du serveur central.',
    columns: ['Conversation', 'Dernier message', 'Non lus', 'Date'],
  },
  leaderboard: {
    tableTitle: 'Classement global',
    description: 'Classement calculé par le serveur central.',
    columns: ['Rang', 'Joueur', 'Niveau', 'XP'],
  },
  friends: {
    tableTitle: 'Liste d’amis',
    description: 'Comptes amis et état de leur activité.',
    columns: ['Compte', 'Statut', 'Dernière activité'],
  },
  studios: {
    tableTitle: 'Studios',
    description: 'Studios enregistrés et état de vérification.',
    columns: ['Studio', 'Propriétaire', 'Jeux publiés', 'Vérification'],
  },
  publishing: {
    tableTitle: 'Versions en revue',
    description: 'Builds soumis au workflow de publication.',
    columns: ['Jeu', 'Version', 'Statut', 'Soumis le'],
  },
  downloads: {
    tableTitle: 'File de téléchargement',
    description: 'Builds en attente, en cours ou terminés.',
    columns: ['Build', 'Taille', 'État', 'Date'],
  },
  notifications: {
    tableTitle: 'Notifications',
    description: 'Messages de plateforme et de publication.',
    columns: ['Date', 'Type', 'Message', 'Lu'],
  },
  collections: {
    tableTitle: 'Collections',
    description: 'Collections personnelles et leur visibilité.',
    columns: ['Collection', 'Jeux', 'Visibilité', 'Modifiée le'],
  },
  favorites: {
    tableTitle: 'Favoris',
    description: 'Jeux favoris réellement enregistrés sur cet appareil.',
    columns: ['Jeu', 'Plateforme', 'Temps de jeu', 'Favori'],
  },
  'play-history': {
    tableTitle: 'Historique de jeu',
    description: 'Derniers lancements et temps cumulé, enregistrés sur cet appareil.',
    columns: ['Jeu', 'Plateforme', 'Dernier lancement', 'Temps cumulé'],
  },
  community: {
    tableTitle: 'Pages communautaires',
    description: 'Pages communauté et profils de développeurs.',
    columns: ['Page', 'Auteur', 'Abonnés', 'Mise à jour'],
  },
  customization: {
    tableTitle: 'Préférences d’affichage',
    description: 'Réglages et thème réellement appliqués à ce compte.',
    columns: ['Élément', 'Valeur', 'Compte'],
  },
};

export const MODULE_CATEGORIES: ModuleCategory[] = [
  'Catalogue',
  'Progression',
  'Social',
  'Création',
  'Système',
  'Personnalisation',
];

export interface PlannedPermission {
  id: string;
  label: string;
  description: string;
}

export const PLANNED_PERMISSIONS: PlannedPermission[] = [
  { id: 'admin.access', label: 'Accès administration', description: 'Ouvrir le centre de contrôle protégé.' },
  { id: 'modules.manage', label: 'Gérer les modules', description: 'Configurer l’activation, la portée et les dépendances.' },
  { id: 'themes.manage', label: 'Gérer les thèmes', description: 'Créer, publier, archiver et attribuer des thèmes.' },
  { id: 'accounts.read', label: 'Lire les comptes', description: 'Consulter les fiches et l’activité des comptes.' },
  { id: 'accounts.library.manage', label: 'Gérer les bibliothèques', description: 'Ajouter ou retirer un jeu publié, avec audit.' },
  { id: 'studios.manage', label: 'Gérer un studio', description: 'Créer un studio, gérer ses membres et vérifier sa page.' },
  { id: 'catalog.manage', label: 'Gérer le catalogue', description: 'Publier, dépublier ou archiver une fiche validée.' },
  { id: 'storage.manage', label: 'Gérer le stockage', description: 'Vérifier, purger et quota les builds stockés.' },
  { id: 'roles.manage', label: 'Gérer les rôles', description: 'Modifier les permissions d’un rôle.' },
  { id: 'system.manage', label: 'Gérer le système', description: 'Maintenance, inscriptions, nom et annonces.' },
  { id: 'audit.read', label: 'Lire l’audit', description: 'Consulter l’historique des décisions administratives.' },
  { id: 'developer.publish', label: 'Publier un jeu', description: 'Soumettre un build au workflow de publication.' },
  { id: 'reports.resolve', label: 'Traiter les signalements', description: 'Examiner et résoudre les signalements.' },
  { id: 'catalog.read', label: 'Lire le catalogue', description: 'Consulter les jeux publiés.' },
  { id: 'library.read', label: 'Lire sa bibliothèque', description: 'Accéder à ses jeux autorisés.' },
  { id: 'games.download', label: 'Télécharger', description: 'Télécharger un build publié, sans installer automatiquement.' },
  { id: 'profile.edit', label: 'Modifier son profil', description: 'Mettre à jour son profil joueur.' },
  { id: 'preferences.edit', label: 'Modifier ses préférences', description: 'Choisir thème, navigation et confort.' },
];

export interface PlannedRole {
  id: string;
  name: string;
  description: string;
  permissions: string[];
}

export const PLANNED_ROLES: PlannedRole[] = [
  {
    id: 'super-admin',
    name: 'Super administrateur',
    description: 'Toutes les permissions, y compris la gestion des rôles.',
    permissions: PLANNED_PERMISSIONS.map((permission) => permission.id),
  },
  {
    id: 'admin',
    name: 'Administrateur',
    description: 'Gère la plateforme, les comptes et l’apparence sans modifier les rôles.',
    permissions: [
      'admin.access',
      'modules.manage',
      'themes.manage',
      'accounts.read',
      'accounts.library.manage',
      'studios.manage',
      'catalog.manage',
      'storage.manage',
      'system.manage',
      'audit.read',
      'developer.publish',
      'reports.resolve',
      'catalog.read',
      'library.read',
      'games.download',
      'profile.edit',
      'preferences.edit',
    ],
  },
  {
    id: 'moderator',
    name: 'Modérateur',
    description: 'Traite les signalements et consulte les comptes, sans administrer la plateforme.',
    permissions: [
      'accounts.read',
      'reports.resolve',
      'catalog.read',
      'library.read',
      'games.download',
      'profile.edit',
      'preferences.edit',
    ],
  },
  {
    id: 'publisher',
    name: 'Responsable publication',
    description: 'Soumet et suit les builds de son studio.',
    permissions: [
      'developer.publish',
      'studios.manage',
      'catalog.read',
      'library.read',
      'games.download',
      'profile.edit',
      'preferences.edit',
    ],
  },
  {
    id: 'player',
    name: 'Joueur',
    description: 'Utilise le catalogue, sa bibliothèque et ses préférences.',
    permissions: [
      'catalog.read',
      'library.read',
      'games.download',
      'profile.edit',
      'preferences.edit',
    ],
  },
];

export interface PlannedThemePriority {
  id: 'mandatory' | 'role' | 'personal' | 'global';
  level: number;
  label: string;
  description: string;
}

export const THEME_PRIORITY: PlannedThemePriority[] = [
  {
    id: 'mandatory',
    level: 1,
    label: 'Thème obligatoire',
    description: 'Imposé par l’administrateur. Priorité absolue pour tous les comptes concernés.',
  },
  {
    id: 'role',
    level: 2,
    label: 'Thème du rôle',
    description: 'Attribué au rôle du compte par le serveur.',
  },
  {
    id: 'personal',
    level: 3,
    label: 'Préférence personnelle',
    description: 'Choix du compte, s’il est autorisé par les restrictions globales.',
  },
  {
    id: 'global',
    level: 4,
    label: 'Thème global',
    description: 'Thème par défaut de la plateforme : gris neutre.',
  },
];

export type ThemeScopeId = 'private' | 'admins' | 'group' | 'public';

export const THEME_SCOPES: { id: ThemeScopeId; label: string; description: string }[] = [
  { id: 'public', label: 'Public', description: 'Visible par tous les comptes.' },
  { id: 'private', label: 'Privé', description: 'Visible uniquement par son auteur et les administrateurs.' },
  { id: 'admins', label: 'Administrateurs', description: 'Réservé aux comptes ayant une permission d’administration.' },
  { id: 'group', label: 'Rôle ou groupe', description: 'Visible uniquement par les rôles et groupes autorisés.' },
];

export interface ServerMetricDefinition {
  id: string;
  label: string;
  definition: string;
  kind: 'count' | 'duration' | 'collection';
}

/**
 * Métriques uniquement disponibles avec le serveur central. Leur valeur n'est
 * jamais remplacée par un nombre de démonstration.
 */
export const SERVER_METRICS: ServerMetricDefinition[] = [
  {
    id: 'sessions',
    label: 'Sessions actives',
    definition: 'Sessions authentifiées non expirées, enregistrées par le serveur.',
    kind: 'count',
  },
  {
    id: 'downloads',
    label: 'Téléchargements',
    definition: 'Enregistrements de téléchargement de builds. Un téléchargement ne prouve pas une installation.',
    kind: 'count',
  },
  {
    id: 'published-games',
    label: 'Jeux publiés',
    definition: 'Jeux ayant terminé le workflow de publication du Studio.',
    kind: 'collection',
  },
  {
    id: 'reports',
    label: 'Signalements ouverts',
    definition: 'Signalements en attente de traitement par la modération.',
    kind: 'count',
  },
  {
    id: 'audit-events',
    label: 'Décisions auditées',
    definition: 'Actions administratives sensibles enregistrées dans le journal d’audit.',
    kind: 'count',
  },
];

export interface ServerCapability {
  id: string;
  title: string;
  description: string;
  page: string;
}

export const SERVER_CAPABILITIES: ServerCapability[] = [
  {
    id: 'admin',
    title: 'Administration protégée',
    description: 'Chaque API administrative sera protégée par une permission vérifiée avant la route, puis auditée.',
    page: '/control-center/system',
  },
  {
    id: 'modules',
    title: 'Gestion des modules',
    description: 'Activation, portée, rôles, dépendances et historique appliqués côté serveur.',
    page: '/control-center/modules',
  },
  {
    id: 'themes',
    title: 'Thèmes et apparence',
    description: 'Publication, portée, attribution aux rôles et validation des tokens CSS côté serveur.',
    page: '/control-center/themes',
  },
  {
    id: 'accounts',
    title: 'Inspection des comptes',
    description: 'Sessions, statistiques, bibliothèque et permissions effectives, avec audit.',
    page: '/control-center/accounts',
  },
  {
    id: 'preferences',
    title: 'Préférences synchronisées',
    description: 'Thème, navigation compacte, animations et notifications par compte.',
    page: '/control-center/preferences',
  },
  {
    id: 'system',
    title: 'Réglages de plateforme',
    description: 'Maintenance, inscriptions, nom, annonces et rôles réellement appliqués.',
    page: '/control-center/system',
  },
  {
    id: 'publishing',
    title: 'Publication & revue',
    description: 'Soumission des builds, revue obligatoire, approbation et retrait du catalogue.',
    page: '/control-center/publishing',
  },
  {
    id: 'studios',
    title: 'Studios & équipes',
    description: 'Propriété, membres, projets et vérification des pages de studio.',
    page: '/control-center/studios',
  },
  {
    id: 'catalog',
    title: 'Catalogue & jeux',
    description: 'Fiches publiées, visibilité, archivage et métadonnées validées.',
    page: '/control-center/catalog',
  },
  {
    id: 'storage',
    title: 'Fichiers & stockage',
    description: 'Builds stockés, quotas, empreintes SHA-256 et purges contrôlées.',
    page: '/control-center/storage',
  },
  {
    id: 'reports',
    title: 'Signalements & modération',
    description: 'File de modération, preuves, décisions et mesures appliquées côté serveur.',
    page: '/control-center/reports',
  },
  {
    id: 'health',
    title: 'Santé système',
    description: 'Disponibilité, base de données, sauvegardes et tâches du serveur.',
    page: '/control-center/health',
  },
  {
    id: 'audit',
    title: 'Journal d’audit',
    description: 'Décisions sensibles conservées en ajout seul et consultables en lecture seule.',
    page: '/control-center/audit',
  },
  {
    id: 'ecosystem',
    title: 'Gouvernance & écosystème',
    description: 'Définitions de modules, clients API, portées et versions du contrat.',
    page: '/control-center/ecosystem',
  },
];

export interface PlannedServerSetting {
  id: string;
  label: string;
  description: string;
  value: string;
}

/** Valeurs attendues, jamais présentées comme configurées localement. */
export const PLANNED_SERVER_SETTINGS: PlannedServerSetting[] = [
  {
    id: 'platform-name',
    label: 'Nom de la plateforme',
    description: 'Nom public affiché aux comptes.',
    value: 'Non configuré',
  },
  {
    id: 'announcement',
    label: 'Annonces système',
    description: 'Message affiché aux comptes connectés.',
    value: 'Aucune annonce',
  },
  {
    id: 'maintenance',
    label: 'Mode maintenance',
    description: 'Bloque les routes de jeu tout en gardant les routes d’administration protégées.',
    value: 'Non appliqué',
  },
  {
    id: 'registrations',
    label: 'Inscriptions',
    description: 'Fermeture réelle de la création de comptes côté serveur.',
    value: 'Non appliqué',
  },
  {
    id: 'audit-retention',
    label: 'Conservation de l’audit',
    description: 'Durée de conservation des décisions administratives.',
    value: 'Non configurée',
  },
];

export const SERVER_PENDING_TITLE = 'Serveur central requis';

export const SERVER_PENDING_DESCRIPTION =
  "Cette fonction sera activée par la mise à jour qui ajoutera le serveur central. D'ici là, aucune valeur serveur n'est simulée et aucune action n'est exécutée.";

export const SERVER_PENDING_SHORT = 'Disponible avec le serveur central.';

export const LOCAL_PREVIEW_DESCRIPTION =
  "Aperçu local : seules les données réellement présentes sur cet appareil sont affichées. Les champs serveur restent indisponibles.";
