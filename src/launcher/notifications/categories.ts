export type NotificationCategory =
  | 'downloadStarted'
  | 'downloadCompleted'
  | 'downloadInterrupted'
  | 'updateAvailable'
  | 'updateCompleted'
  | 'gameInstalled'
  | 'installError'
  | 'gameLaunched'
  | 'friendActivity'
  | 'friendRequest'
  | 'communityPost'
  | 'importantMessage'
  | 'launcherUpdate'
  | 'event'
  | 'systemAlert'
  | 'timerFinished';

export type NotificationPriority = 'low' | 'normal' | 'high';

export interface NotificationCategoryDef {
  id: NotificationCategory;
  label: string;
  description: string;
  group: 'Téléchargements' | 'Mises à jour' | 'Jeux' | 'Social' | 'Système';
  priority: NotificationPriority;
  /** Contenu potentiellement sensible : épinglage soumis à autorisation. */
  sensitive?: boolean;
}

export const NOTIFICATION_CATEGORIES: NotificationCategoryDef[] = [
  { id: 'downloadStarted', label: 'Téléchargement commencé', description: 'Un téléchargement démarre.', group: 'Téléchargements', priority: 'low' },
  { id: 'downloadCompleted', label: 'Téléchargement terminé', description: 'Un téléchargement est fini.', group: 'Téléchargements', priority: 'normal' },
  { id: 'downloadInterrupted', label: 'Téléchargement interrompu', description: 'Un téléchargement s’est arrêté ou a échoué.', group: 'Téléchargements', priority: 'high' },
  { id: 'updateAvailable', label: 'Mise à jour disponible', description: 'Une nouvelle version est prête.', group: 'Mises à jour', priority: 'high' },
  { id: 'updateCompleted', label: 'Mise à jour terminée', description: 'Une mise à jour a été installée.', group: 'Mises à jour', priority: 'normal' },
  { id: 'gameInstalled', label: 'Jeu installé', description: 'Un jeu rejoint la bibliothèque.', group: 'Jeux', priority: 'normal' },
  { id: 'installError', label: 'Erreur d’installation', description: 'Une installation ou un lancement a échoué.', group: 'Jeux', priority: 'high' },
  { id: 'gameLaunched', label: 'Jeu lancé', description: 'Un jeu démarre sur cet appareil.', group: 'Jeux', priority: 'low' },
  { id: 'friendActivity', label: 'Activité des amis', description: 'Un ami a accepté une demande ou interagi.', group: 'Social', priority: 'normal' },
  { id: 'friendRequest', label: 'Demande d’ami', description: 'Quelqu’un souhaite t’ajouter en ami.', group: 'Social', priority: 'high' },
  { id: 'communityPost', label: 'Publication communautaire', description: 'Un créateur publie un contenu.', group: 'Social', priority: 'normal' },
  { id: 'importantMessage', label: 'Message important', description: 'Message à consulter rapidement.', group: 'Système', priority: 'high', sensitive: true },
  { id: 'launcherUpdate', label: 'Mise à jour du launcher', description: 'Nouveautés ou maintenance du launcher.', group: 'Système', priority: 'high' },
  { id: 'event', label: 'Événement', description: 'Événement, défi ou rappel.', group: 'Système', priority: 'normal' },
  { id: 'systemAlert', label: 'Alerte système', description: 'Espace disque, batterie ou erreur système.', group: 'Système', priority: 'high', sensitive: true },
  { id: 'timerFinished', label: 'Minuteur terminé', description: 'Un minuteur arrive à zéro.', group: 'Système', priority: 'high' },
];

const CATEGORY_BY_ID = new Map(NOTIFICATION_CATEGORIES.map((category) => [category.id, category]));

export function categoryDef(id: NotificationCategory): NotificationCategoryDef {
  return CATEGORY_BY_ID.get(id) ?? NOTIFICATION_CATEGORIES[0];
}

export function isNotificationCategory(value: unknown): value is NotificationCategory {
  return typeof value === 'string' && CATEGORY_BY_ID.has(value as NotificationCategory);
}

export const NOTIFICATION_GROUPS: NotificationCategoryDef['group'][] = [
  'Téléchargements',
  'Mises à jour',
  'Jeux',
  'Social',
  'Système',
];
