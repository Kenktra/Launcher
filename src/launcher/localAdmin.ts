import type { LocalProfile } from './types';

/**
 * Compte d'administration local provisoire.
 *
 * Le launcher n'a pas encore de serveur central : ce compte et son rôle sont
 * enregistrés uniquement sur l'appareil. Il ne donne aucune permission serveur.
 */
export const LOCAL_ADMIN_PSEUDO = 'superadmin';
export const LOCAL_ADMIN_DISPLAY_NAME = 'Super administrateur';
export const LOCAL_ADMIN_PASSWORD = 'superadmin';

export function isLocalSuperAdmin(profile: LocalProfile | null | undefined): boolean {
  return profile?.role === 'super-admin';
}
