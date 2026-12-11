import type {
  Studio,
  StudioPermission,
  StudioRoleId,
} from './types';

export interface StudioRoleDefinition {
  id: StudioRoleId;
  label: string;
  description: string;
  color: string;
  permissions: StudioPermission[];
}

export const STUDIO_PERMISSIONS: {
  id: StudioPermission;
  label: string;
  description: string;
}[] = [
  { id: 'studio.identity', label: 'Identité du studio', description: 'Logo, bannière, couleurs, description et liens.' },
  { id: 'studio.settings', label: 'Réglages du studio', description: 'Permissions des rôles et options générales.' },
  { id: 'members.invite', label: 'Inviter des membres', description: 'Envoyer une invitation à un compte du launcher.' },
  { id: 'members.remove', label: 'Retirer des membres', description: 'Retirer un membre du studio.' },
  { id: 'members.roles', label: 'Modifier les rôles', description: 'Changer le rôle d’un membre.' },
  { id: 'members.view', label: 'Voir l’équipe', description: 'Consulter les profils et l’activité des membres.' },
  { id: 'recruitment.manage', label: 'Gérer le recrutement', description: 'Publier, modifier et fermer les offres.' },
  { id: 'recruitment.decide', label: 'Décider des candidatures', description: 'Accepter ou refuser une candidature.' },
  { id: 'projects.manage', label: 'Gérer les projets', description: 'Créer et organiser les projets du studio.' },
  { id: 'tasks.manage', label: 'Gérer les tâches', description: 'Créer, assigner et déplacer les tâches.' },
  { id: 'messages.post', label: 'Écrire dans les salons', description: 'Envoyer des messages dans les salons accessibles.' },
  { id: 'messages.manage', label: 'Modérer les salons', description: 'Créer des salons et publier des annonces.' },
  { id: 'games.create', label: 'Créer un jeu', description: 'Créer une fiche de jeu dans le studio.' },
  { id: 'games.edit', label: 'Modifier les jeux', description: 'Modifier les fiches, les notes et les brouillons.' },
  { id: 'games.submit', label: 'Soumettre au Super Admin', description: 'Envoyer une publication ou une mise à jour.' },
  { id: 'beta.manage', label: 'Gérer les bêta', description: 'Créer une version de test et inviter des testeurs.' },
  { id: 'bugs.manage', label: 'Traiter les bugs', description: 'Classer, assigner et résoudre les signalements.' },
  { id: 'analytics.view', label: 'Voir les statistiques', description: 'Consulter les statistiques du studio et des jeux.' },
];

const ALL_PERMISSIONS = STUDIO_PERMISSIONS.map((permission) => permission.id);

export const STUDIO_ROLES: StudioRoleDefinition[] = [
  {
    id: 'founder',
    label: 'Fondateur',
    description: 'Contrôle total du studio. Le rôle du fondateur ne peut pas être retiré.',
    color: '#FBBF24',
    permissions: ALL_PERMISSIONS,
  },
  {
    id: 'director',
    label: 'Directeur',
    description: 'Gestion générale de l’équipe, des projets et des publications.',
    color: '#A78BFA',
    permissions: ALL_PERMISSIONS.filter((permission) => permission !== 'studio.settings'),
  },
  {
    id: 'developer',
    label: 'Développeur',
    description: 'Développement des jeux, tâches et suivi des bugs.',
    color: '#60A5FA',
    permissions: [
      'members.view',
      'projects.manage',
      'tasks.manage',
      'messages.post',
      'games.create',
      'games.edit',
      'bugs.manage',
      'analytics.view',
    ],
  },
  {
    id: 'designer',
    label: 'Designer',
    description: 'Création graphique et ressources visuelles.',
    color: '#F472B6',
    permissions: [
      'members.view',
      'tasks.manage',
      'messages.post',
      'games.edit',
      'analytics.view',
    ],
  },
  {
    id: 'tester',
    label: 'Testeur',
    description: 'Tests et signalement des bugs.',
    color: '#34D399',
    permissions: ['members.view', 'tasks.manage', 'messages.post', 'bugs.manage', 'analytics.view'],
  },
  {
    id: 'community',
    label: 'Community Manager',
    description: 'Communication, communauté et recrutement.',
    color: '#FB7185',
    permissions: [
      'members.view',
      'recruitment.manage',
      'recruitment.decide',
      'tasks.manage',
      'messages.post',
      'messages.manage',
      'analytics.view',
    ],
  },
];

export const STUDIO_ROLE_BY_ID: Record<StudioRoleId, StudioRoleDefinition> = Object.fromEntries(
  STUDIO_ROLES.map((role) => [role.id, role]),
) as Record<StudioRoleId, StudioRoleDefinition>;

export function defaultRolePermissions(): Record<StudioRoleId, StudioPermission[]> {
  return Object.fromEntries(
    STUDIO_ROLES.map((role) => [role.id, [...role.permissions]]),
  ) as Record<StudioRoleId, StudioPermission[]>;
}

export function studioMember(studio: Studio | undefined, pseudo: string) {
  if (!studio || !pseudo) return undefined;
  const normalized = pseudo.trim().toLowerCase();
  return studio.members.find((member) => member.pseudo.toLowerCase() === normalized);
}

/** Vérification unique utilisée par l’interface et par toutes les actions. */
export function can(
  studio: Studio | undefined,
  pseudo: string,
  permission: StudioPermission,
): boolean {
  if (!studio || studio.status !== 'active') return false;
  const member = studioMember(studio, pseudo);
  if (!member) return false;
  if (member.role === 'founder') return true;
  const permissions = studio.rolePermissions[member.role] ?? [];
  return permissions.includes(permission);
}

export function requirePermission(
  studio: Studio | undefined,
  pseudo: string,
  permission: StudioPermission,
): void {
  if (!studio) throw new Error('Studio introuvable.');
  if (studio.status !== 'active') throw new Error('Ce studio est suspendu.');
  const member = studioMember(studio, pseudo);
  if (!member) throw new Error('Tu n’es pas membre de ce studio.');
  if (!can(studio, pseudo, permission)) {
    throw new Error('Ton rôle ne permet pas cette action.');
  }
}

export function canManageStudio(studio: Studio | undefined, pseudo: string): boolean {
  return can(studio, pseudo, 'studio.identity') || can(studio, pseudo, 'studio.settings');
}
