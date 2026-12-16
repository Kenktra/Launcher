import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Préférences d'interface propres à un compte local.
 *
 * Elles recouvrent volontairement les noms prévus par les contrats du futur
 * serveur (`compactNavigation`, `reducedMotion`, `notifications.inApp`) afin
 * que la synchronisation future n'ait pas à renommer les données. Tant que le
 * serveur central n'existe pas, elles restent stockées sur cet appareil.
 */
export interface AccountPreferences {
  compactNavigation: boolean;
  reducedMotion: boolean;
  notifications: {
    inApp: boolean;
  };
  guide: {
    enabled: boolean;
    introSeen: boolean;
  };
  updatedAt: string;
}

export const DEFAULT_ACCOUNT_PREFERENCES: AccountPreferences = Object.freeze({
  compactNavigation: false,
  reducedMotion: false,
  notifications: Object.freeze({ inApp: true }),
  guide: Object.freeze({ enabled: true, introSeen: false }),
  updatedAt: '',
});

export type AccountPreferencesPatch = Partial<
  Omit<AccountPreferences, 'notifications' | 'guide' | 'updatedAt'>
> & {
  notifications?: Partial<AccountPreferences['notifications']>;
  guide?: Partial<AccountPreferences['guide']>;
};

interface AccountPreferencesState {
  byAccount: Record<string, AccountPreferences>;
  update: (account: string, patch: AccountPreferencesPatch) => void;
  reset: (account: string) => void;
  resetAll: () => void;
}

export const ACCOUNT_PREFERENCES_STORAGE_KEY = 'gl.launcher.account-preferences.v1';

export function accountPreferenceKey(account: string): string {
  // La même clé que le thème par compte (`VisualEditor`), pour éviter qu'un
  // compte ait deux espaces de préférences selon la casse.
  return account.trim().toLowerCase();
}

export function resolveAccountPreferences(
  value?: Partial<AccountPreferences> | null,
): AccountPreferences {
  return {
    compactNavigation: value?.compactNavigation === true,
    reducedMotion: value?.reducedMotion === true,
    notifications: {
      inApp: value?.notifications?.inApp !== false,
    },
    guide: {
      enabled: value?.guide?.enabled !== false,
      introSeen: value?.guide?.introSeen === true,
    },
    updatedAt: typeof value?.updatedAt === 'string' ? value.updatedAt : '',
  };
}

export const useAccountPreferencesStore = create<AccountPreferencesState>()(
  persist(
    (set) => ({
      byAccount: {},
      update: (account, patch) => {
        const key = accountPreferenceKey(account);
        if (!key) return;
        set((state) => {
          const current = resolveAccountPreferences(state.byAccount[key]);
          const next: AccountPreferences = {
            compactNavigation:
              patch.compactNavigation === undefined
                ? current.compactNavigation
                : patch.compactNavigation,
            reducedMotion:
              patch.reducedMotion === undefined ? current.reducedMotion : patch.reducedMotion,
            notifications: {
              inApp:
                patch.notifications?.inApp === undefined
                  ? current.notifications.inApp
                  : patch.notifications.inApp,
            },
            guide: {
              enabled:
                patch.guide?.enabled === undefined
                  ? current.guide.enabled
                  : patch.guide.enabled,
              introSeen:
                patch.guide?.introSeen === undefined
                  ? current.guide.introSeen
                  : patch.guide.introSeen,
            },
            updatedAt: new Date().toISOString(),
          };
          return { byAccount: { ...state.byAccount, [key]: next } };
        });
      },
      reset: (account) => {
        const key = accountPreferenceKey(account);
        if (!key) return;
        set((state) => {
          const byAccount = { ...state.byAccount };
          delete byAccount[key];
          return { byAccount };
        });
      },
      resetAll: () => set({ byAccount: {} }),
    }),
    {
      name: ACCOUNT_PREFERENCES_STORAGE_KEY,
      version: 1,
      migrate: (persisted) => persisted as AccountPreferencesState,
      partialize: (state) => ({ byAccount: state.byAccount }),
      merge: (persisted, current) => {
        const raw = persisted as { byAccount?: unknown } | undefined;
        const byAccount: Record<string, AccountPreferences> = {};
        if (raw?.byAccount && typeof raw.byAccount === 'object') {
          for (const [key, value] of Object.entries(raw.byAccount)) {
            if (value && typeof value === 'object') {
              byAccount[accountPreferenceKey(key)] = resolveAccountPreferences(
                value as Partial<AccountPreferences>,
              );
            }
          }
        }
        return { ...current, byAccount };
      },
    },
  ),
);

/**
 * Retourne les préférences effectives du compte, avec les valeurs par défaut.
 * Le sélecteur garde une référence stable ; la normalisation se fait hors du
 * sélecteur pour ne pas provoquer de boucle de rendu.
 */
export function useAccountPreferences(account?: string | null): AccountPreferences {
  const stored = useAccountPreferencesStore((state) =>
    account ? state.byAccount[accountPreferenceKey(account)] : undefined,
  );
  return resolveAccountPreferences(stored);
}
