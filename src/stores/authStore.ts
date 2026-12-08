import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AuthResponseDto,
  AuthUserDto,
  LoginRequestDto,
  RegisterRequestDto,
} from '@shared/contracts';
import type { UserRoleName } from '@shared/types';
import { authApi, usersApi } from '@/api/endpoints';
import { ApiClientError, registerAuthHandlers } from '@/api/httpClient';
import { getExecutionEnvironment } from '@/services/desktopBridge';

interface AuthState {
  user: AuthUserDto | null;
  accessToken: string | null;
  refreshToken: string | null;
  sessionId: string | null;
  lastEmailConfirmationPreview: string | null;
  isLoading: boolean;
  error: string | null;

  setSessionFromResponse: (auth: AuthResponseDto) => void;
  clearSessionLocal: () => void;
  clearError: () => void;
  login: (payload: LoginRequestDto) => Promise<AuthResponseDto>;
  register: (payload: RegisterRequestDto) => Promise<AuthResponseDto>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<AuthUserDto | null>;
  updateProfile: (payload: {
    displayName: string;
    bio?: string | null;
    avatarUrl?: string | null;
  }) => Promise<AuthUserDto>;
  hasAnyRole: (roles: UserRoleName[]) => boolean;
  hasPermission: (permission: string) => boolean;
}

const ROLE_HIERARCHY: Record<UserRoleName, number> = {
  Visitor: 0,
  Member: 1,
  Developer: 2,
  'Publication Manager': 2.5,
  Moderator: 3,
  Administrator: 4,
  SuperAdmin: 5,
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      sessionId: null,
      lastEmailConfirmationPreview: null,
      isLoading: false,
      error: null,

      setSessionFromResponse: (auth) => {
        set({
          user: auth.user,
          accessToken: auth.accessToken,
          refreshToken: auth.refreshToken,
          sessionId: auth.sessionId,
          lastEmailConfirmationPreview: auth.emailConfirmationTokenPreview ?? null,
          error: null,
        });
      },

      clearSessionLocal: () => {
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          sessionId: null,
          lastEmailConfirmationPreview: null,
          error: null,
        });
      },

      clearError: () => set({ error: null }),

      login: async (payload) => {
        set({ isLoading: true, error: null });
        try {
          const env = getExecutionEnvironment();
          const res = await authApi.login({
            ...payload,
            platform: payload.platform ?? env,
            deviceName:
              payload.deviceName ??
              (env === 'desktop' ? 'GameLauncher Desktop Tauri 2' : 'Navigateur Web'),
          });
          get().setSessionFromResponse(res);
          set({ isLoading: false });
          return res;
        } catch (err) {
          const message =
            err instanceof ApiClientError
              ? err.message
              : err instanceof Error
                ? err.message
                : 'Échec de connexion';
          set({ isLoading: false, error: message });
          throw err;
        }
      },

      register: async (payload) => {
        set({ isLoading: true, error: null });
        try {
          const res = await authApi.register(payload);
          get().setSessionFromResponse(res);
          set({ isLoading: false });
          return res;
        } catch (err) {
          const message =
            err instanceof ApiClientError
              ? err.message
              : err instanceof Error
                ? err.message
                : "Échec lors de l'inscription";
          set({ isLoading: false, error: message });
          throw err;
        }
      },

      logout: async () => {
        const currentSession = get().sessionId ?? undefined;
        try {
          if (get().accessToken) {
            await authApi.logout(currentSession);
          }
        } catch {
          // Always clear local state even if network fails
        } finally {
          get().clearSessionLocal();
        }
      },

      refreshMe: async () => {
        if (!get().accessToken) return null;
        try {
          const me = await authApi.me();
          set({ user: me });
          return me;
        } catch {
          return null;
        }
      },

      updateProfile: async (payload) => {
        set({ isLoading: true, error: null });
        try {
          const updated = await usersApi.updateMyProfile(payload);
          set({ user: updated, isLoading: false });
          return updated;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Échec de mise à jour du profil';
          set({ isLoading: false, error: message });
          throw err;
        }
      },

      hasAnyRole: (requiredRoles) => {
        const user = get().user;
        if (!user || !Array.isArray(user.roles)) return false;
        if (user.roles.includes('SuperAdmin')) return true;
        return requiredRoles.some((req) => {
          if (user.roles.includes(req)) return true;
          if (req === 'Moderator' && user.roles.includes('Administrator')) return true;
          if (req === 'Developer' && user.roles.includes('Administrator')) return true;
          return user.roles.some((ur) => (ROLE_HIERARCHY[ur] ?? 0) >= 4 && req !== 'SuperAdmin');
        });
      },

      hasPermission: (permission) => {
        const user = get().user;
        if (!user) return false;
        if (user.roles.includes('SuperAdmin')) return true;
        return Array.isArray(user.permissions) && user.permissions.includes(permission);
      },
    }),
    {
      name: 'gamelauncher-auth-v1',
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        sessionId: state.sessionId,
      }),
    },
  ),
);

registerAuthHandlers({
  getAccessToken: () => useAuthStore.getState().accessToken,
  getRefreshToken: () => useAuthStore.getState().refreshToken,
  onTokensRefreshed: (auth) => useAuthStore.getState().setSessionFromResponse(auth),
  onAuthExpired: () => useAuthStore.getState().clearSessionLocal(),
});
