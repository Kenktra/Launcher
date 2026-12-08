import type {
  AdminUserInspectorDto,
  AppearancePayloadDto,
  AppearanceSettingsDto,
  AppearanceThemeDto,
  ControlModuleDto,
  CreateModulePayloadDto,
  CreateThemePayloadDto,
  UpdateModulePayloadDto,
  UpdateThemePayloadDto,
  UserPreferencesDto,
} from '@shared/contracts';
import { http } from '@/api/httpClient';

export const controlCenterApi = {
  appearance: () => http.get<AppearancePayloadDto>('/api/appearance'),
  capabilities: () =>
    http.get<{
      activeTheme: AppearanceThemeDto;
      availableThemes: AppearanceThemeDto[];
      modules: AppearancePayloadDto['modules'];
      preferences: UserPreferencesDto | null;
    }>('/api/me/capabilities'),
  updatePreferences: (
    payload: Partial<
      Pick<UserPreferencesDto, 'themeId' | 'compactNavigation' | 'reducedMotion' | 'notifications'>
    >,
  ) =>
    http.put<{
      preferences: UserPreferencesDto;
      activeTheme: AppearanceThemeDto;
      availableThemes: AppearanceThemeDto[];
    }>('/api/me/preferences', payload),

  adminModules: () =>
    http.get<{
      modules: ControlModuleDto[];
      roles: Array<{ name: string }>;
      users: Array<{ id: string; userName: string; displayName: string; roles: string[] }>;
    }>('/api/admin/modules'),
  updateModule: (id: string, payload: UpdateModulePayloadDto) =>
    http.put<ControlModuleDto>(`/api/admin/modules/${encodeURIComponent(id)}`, payload),
  createModule: (payload: CreateModulePayloadDto) =>
    http.post<ControlModuleDto>('/api/admin/modules', payload),

  adminThemes: () =>
    http.get<{ themes: AppearanceThemeDto[]; appearance: AppearanceSettingsDto }>(
      '/api/admin/themes',
    ),
  createTheme: (payload: CreateThemePayloadDto) =>
    http.post<AppearanceThemeDto>('/api/admin/themes', payload),
  updateTheme: (id: string, payload: UpdateThemePayloadDto) =>
    http.put<AppearanceThemeDto>(`/api/admin/themes/${encodeURIComponent(id)}`, payload),
  duplicateTheme: (id: string) =>
    http.post<AppearanceThemeDto>(`/api/admin/themes/${encodeURIComponent(id)}/duplicate`, {}),
  publishTheme: (id: string) =>
    http.post<AppearanceThemeDto>(`/api/admin/themes/${encodeURIComponent(id)}/publish`, {}),
  archiveTheme: (id: string) =>
    http.post<AppearanceThemeDto>(`/api/admin/themes/${encodeURIComponent(id)}/archive`, {}),
  setDefaultTheme: (id: string) =>
    http.post<AppearanceThemeDto>(`/api/admin/themes/${encodeURIComponent(id)}/default`, {}),
  updateAppearance: (payload: Partial<AppearanceSettingsDto>) =>
    http.put<AppearanceSettingsDto>('/api/admin/appearance', payload),
  resetAppearance: () =>
    http.post<AppearanceSettingsDto>('/api/admin/appearance/reset', { confirm: 'RESET' }),
  resetModules: () =>
    http.post<{ modules: ControlModuleDto[] }>('/api/admin/modules/reset', { confirm: 'RESET' }),

  userInspector: (id: string) =>
    http.get<AdminUserInspectorDto>(`/api/admin/users/${encodeURIComponent(id)}/inspector`),
  addUserLibraryGame: (id: string, payload: { gameId: string; version?: string | null }) =>
    http.post<{ library: AdminUserInspectorDto['library'] }>(
      `/api/admin/users/${encodeURIComponent(id)}/library`,
      payload,
    ),
  removeUserLibraryGame: (id: string, gameId: string) =>
    http.del<{ library: AdminUserInspectorDto['library'] }>(
      `/api/admin/users/${encodeURIComponent(id)}/library/${encodeURIComponent(gameId)}`,
    ),
};

export type { AdminUserInspectorDto, AppearanceThemeDto, ControlModuleDto };
