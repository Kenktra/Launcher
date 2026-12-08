import type { Express, Request, Response } from 'express';
import type {
  AppearancePayloadDto,
  AppearanceSettingsDto,
  AppearanceThemeDto,
  CreateModulePayloadDto,
  CreateThemePayloadDto,
  ModuleScope,
  UpdateModulePayloadDto,
  UpdateThemePayloadDto,
} from '../../shared/contracts/index';
import type { PlatformStore, StoredUser } from './platformStore';
import {
  sanitizeAvailability,
  sanitizeScope,
  sanitizeThemeStyle,
  sanitizeThemeTokens,
  stringList,
} from './controlPlaneDefaults';

export interface ControlCenterRouterDeps {
  app: Express;
  store: PlatformStore;
  getPlatformSettings: () => Record<string, string>;
  getAuthenticatedUser: (req: Request) => StoredUser | null;
  requirePermission: (
    req: Request,
    res: Response,
    permissionKey: string,
  ) => StoredUser | null;
  ok: <T>(res: Response, data: T, message?: string) => Response;
  fail: (res: Response, status: number, message: string) => Response;
}

function bodyObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function safeThemeId(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  return typeof value === 'string' ? value.slice(0, 80) : null;
}

function serializeTheme(theme: AppearanceThemeDto): AppearanceThemeDto {
  return {
    ...theme,
    tokens: sanitizeThemeTokens(theme.tokens),
  };
}

/**
 * Plan de contrôle : apparence, thèmes, modules et préférences personnelles.
 * Toutes les mutations administratives sont vérifiées côté serveur et auditées.
 */
export function registerControlCenterRoutes(deps: ControlCenterRouterDeps) {
  const { app, store, getPlatformSettings, getAuthenticatedUser, requirePermission, ok, fail } = deps;

  const buildAppearancePayload = (user: StoredUser | null): AppearancePayloadDto => {
    const settings = getPlatformSettings();
    const activeTheme = store.resolveThemeForUser(user);
    const appearance = store.appearance;
    const roleThemeId = user
      ? user.roles.map((role) => appearance.roleThemes[role]).find(Boolean) ?? null
      : null;
    const roleThemeRecord = roleThemeId ? store.getThemeById(roleThemeId) : null;
    const roleTheme =
      roleThemeRecord && roleThemeRecord.status === 'published' ? roleThemeRecord.id : null;
    const themeLocked = Boolean(
      user && (appearance.mandatoryThemeId || roleTheme || !appearance.allowUserThemeSelection),
    );
    const themeLockReason = !themeLocked
      ? null
      : appearance.mandatoryThemeId
        ? 'Un thème obligatoire est imposé par le Super Admin.'
        : roleTheme
          ? 'Un thème est imposé à votre rôle par le Super Admin.'
          : 'La sélection de thème est désactivée par le Super Admin.';
    return {
      activeTheme: serializeTheme(activeTheme),
      availableThemes: store.listAvailableThemes(user).map(serializeTheme),
      modules: store.getEffectiveModules(user),
      preferences: user ? store.getUserPreferences(user.id) : null,
      themeLocked,
      themeLockReason,
      appearance,
      site: {
        platformName: settings.platformName || 'GameLauncher',
        announcementBanner: settings.announcementBanner || '',
        maintenanceMode: settings.maintenanceMode === 'true',
        allowPublicRegistration: settings.allowPublicRegistration !== 'false',
      },
    };
  };

  /* --------------------------- Public / player --------------------------- */

  app.get('/api/appearance', (req, res) => {
    const user = getAuthenticatedUser(req);
    return ok(res, buildAppearancePayload(user));
  });

  app.get('/api/me/capabilities', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) return fail(res, 401, 'Authentification requise.');
    const appearance = buildAppearancePayload(user);
    return ok(res, {
      user: {
        id: user.id,
        userName: user.userName,
        roles: user.roles,
        permissions: user.permissions,
      },
      activeTheme: appearance.activeTheme,
      availableThemes: appearance.availableThemes,
      modules: appearance.modules,
      preferences: appearance.preferences,
      themeLocked: appearance.themeLocked,
      themeLockReason: appearance.themeLockReason,
    });
  });

  app.put('/api/me/preferences', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) return fail(res, 401, 'Authentification requise.');
    const body = bodyObject(req.body);
    if (
      body.themeId !== undefined &&
      !store.isModuleEnabled('customization', user)
    ) {
      return fail(res, 403, 'Le module de personnalisation est désactivé.');
    }
    const result = store.updateUserPreferences(user, {
      ...(body.themeId !== undefined ? { themeId: safeThemeId(body.themeId) } : {}),
      ...(body.compactNavigation !== undefined
        ? { compactNavigation: Boolean(body.compactNavigation) }
        : {}),
      ...(body.reducedMotion !== undefined ? { reducedMotion: Boolean(body.reducedMotion) } : {}),
      ...(body.notifications !== undefined && typeof body.notifications === 'object'
        ? {
            notifications: {
              inApp: Boolean(
                (body.notifications as Record<string, unknown>).inApp ?? true,
              ),
            },
          }
        : {}),
    });
    if (!result.ok) {
      return fail(res, result.code === 'THEME_LOCKED' ? 409 : 400, result.error);
    }
    return ok(
      res,
      {
        preferences: result.preferences,
        activeTheme: serializeTheme(store.resolveThemeForUser(user)),
        availableThemes: store.listAvailableThemes(user).map(serializeTheme),
      },
      'Préférences personnelles enregistrées.',
    );
  });

  /* ------------------------------ Modules -------------------------------- */

  app.get('/api/admin/modules', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    return ok(res, {
      modules: store.modules,
      roles: store.roles,
      users: store.users.map((user) => ({
        id: user.id,
        userName: user.userName,
        displayName: user.displayName,
        roles: user.roles,
      })),
    });
  });

  app.put('/api/admin/modules/:id', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    const body = bodyObject(req.body);
    const payload: UpdateModulePayloadDto = {};
    if (body.enabled !== undefined) payload.enabled = Boolean(body.enabled);
    if (body.scope !== undefined) {
      const requestedScope = String(body.scope);
      if (!['public', 'private', 'selected-users', 'roles', 'beta'].includes(requestedScope)) {
        return fail(res, 400, 'Portée de module invalide.');
      }
      payload.scope = sanitizeScope(body.scope) as ModuleScope;
    }
    if (body.hidden !== undefined) payload.hidden = Boolean(body.hidden);
    if (body.roles !== undefined) payload.roles = stringList(body.roles, 60);
    if (body.userIds !== undefined) payload.userIds = stringList(body.userIds, 80);
    if (body.permissions !== undefined) payload.permissions = stringList(body.permissions, 80);
    if (body.config !== undefined) {
      const config: Record<string, string | number | boolean> = {};
      for (const [key, value] of Object.entries(bodyObject(body.config)).slice(0, 40)) {
        if (!/^[a-zA-Z0-9_.-]{1,60}$/.test(key)) continue;
        if (typeof value === 'string') config[key] = value.slice(0, 300);
        else if (typeof value === 'number' && Number.isFinite(value)) config[key] = value;
        else if (typeof value === 'boolean') config[key] = value;
      }
      payload.config = config;
    }
    const result = store.updateModule(req.params.id, payload, actor.userName);
    if (!result.ok) return fail(res, 400, result.error);
    return ok(res, result.module, 'Module mis à jour et journalisé.');
  });

  app.post('/api/admin/modules/reset', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    if (String(bodyObject(req.body).confirm ?? '') !== 'RESET') {
      return fail(res, 400, 'Confirmation explicite requise (confirm: "RESET").');
    }
    const result = store.resetModules(actor.userName);
    return ok(res, { modules: result.modules }, 'Modules restaurés à leur configuration par défaut.');
  });

  app.post('/api/admin/modules', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    const body = bodyObject(req.body);
    const payload: CreateModulePayloadDto = {
      id: String(body.id || ''),
      name: String(body.name || ''),
      description: String(body.description || ''),
      version: body.version ? String(body.version) : undefined,
      route: body.route ? String(body.route) : null,
      permissions: stringList(body.permissions, 80),
      dependencies: stringList(body.dependencies, 80),
    };
    const result = store.createModule(payload, actor.userName);
    if (!result.ok) return fail(res, 400, result.error);
    return ok(
      res,
      result.module,
      'Définition enregistrée. Ce module reste désactivé jusqu’à implémentation et validation.',
    );
  });

  /* ------------------------------- Thèmes -------------------------------- */

  app.get('/api/admin/themes', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    return ok(res, {
      themes: store.themes.map(serializeTheme),
      appearance: store.appearance,
    });
  });

  app.post('/api/admin/themes', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    const body = bodyObject(req.body);
    const payload: CreateThemePayloadDto = {
      name: String(body.name || ''),
      description: String(body.description || ''),
      style: sanitizeThemeStyle(body.style),
      availability: sanitizeAvailability(body.availability, 'private'),
      roles: stringList(body.roles, 60),
      userIds: stringList(body.userIds, 80),
      recommended: Boolean(body.recommended),
      tokens: sanitizeThemeTokens(bodyObject(body.tokens) as never),
    };
    const result = store.createTheme(payload, actor.userName);
    if (!result.ok) return fail(res, 400, result.error);
    return ok(res, serializeTheme(result.theme), 'Thème créé en brouillon.');
  });

  app.put('/api/admin/themes/:id', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    const body = bodyObject(req.body);
    const payload: UpdateThemePayloadDto = {};
    if (body.name !== undefined) payload.name = String(body.name);
    if (body.description !== undefined) payload.description = String(body.description);
    if (body.style !== undefined) payload.style = sanitizeThemeStyle(body.style);
    if (body.status !== undefined) {
      if (body.status !== 'draft' && body.status !== 'published' && body.status !== 'archived') {
        return fail(res, 400, 'Statut de thème invalide.');
      }
      payload.status = body.status;
    }
    if (body.availability !== undefined) {
      payload.availability = sanitizeAvailability(body.availability);
    }
    if (body.roles !== undefined) payload.roles = stringList(body.roles, 60);
    if (body.userIds !== undefined) payload.userIds = stringList(body.userIds, 80);
    if (body.recommended !== undefined) payload.recommended = Boolean(body.recommended);
    if (body.tokens !== undefined) payload.tokens = sanitizeThemeTokens(bodyObject(body.tokens) as never);
    const result = store.updateTheme(req.params.id, payload, actor.userName);
    if (!result.ok) return fail(res, 400, result.error);
    return ok(res, serializeTheme(result.theme), 'Thème mis à jour.');
  });

  app.post('/api/admin/themes/:id/duplicate', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    const result = store.duplicateTheme(req.params.id, actor.userName);
    if (!result.ok) return fail(res, 404, result.error);
    return ok(res, serializeTheme(result.theme), 'Thème dupliqué en brouillon.');
  });

  app.post('/api/admin/themes/:id/publish', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    const result = store.updateTheme(req.params.id, { status: 'published' }, actor.userName);
    if (!result.ok) return fail(res, 404, result.error);
    return ok(res, serializeTheme(result.theme), 'Thème publié.');
  });

  app.post('/api/admin/themes/:id/archive', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    if (
      store.appearance.defaultThemeId === req.params.id ||
      store.appearance.mandatoryThemeId === req.params.id ||
      Object.values(store.appearance.roleThemes).includes(req.params.id)
    ) {
      return fail(
        res,
        409,
        'Ce thème est actif par défaut, obligatoire ou imposé à un rôle. Changez-le avant archivage.',
      );
    }
    const result = store.updateTheme(req.params.id, { status: 'archived' }, actor.userName);
    if (!result.ok) return fail(res, 400, result.error);
    return ok(res, serializeTheme(result.theme), 'Thème archivé.');
  });

  app.post('/api/admin/themes/:id/default', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    const result = store.setDefaultTheme(req.params.id, actor.userName);
    if (!result.ok) return fail(res, 400, result.error);
    return ok(res, serializeTheme(result.theme), 'Thème défini par défaut.');
  });

  app.post('/api/admin/appearance/reset', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    if (String(bodyObject(req.body).confirm ?? '') !== 'RESET') {
      return fail(res, 400, 'Confirmation explicite requise (confirm: "RESET").');
    }
    const result = store.resetAppearance(actor.userName);
    if (!result.ok) return fail(res, 400, result.error);
    return ok(res, result.appearance, 'Apparence globale restaurée par défaut.');
  });

  app.put('/api/admin/appearance', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return undefined;
    const body = bodyObject(req.body);
    const payload: Partial<AppearanceSettingsDto> = {};
    if (body.defaultThemeId !== undefined) payload.defaultThemeId = String(body.defaultThemeId);
    if (body.mandatoryThemeId !== undefined) {
      payload.mandatoryThemeId = safeThemeId(body.mandatoryThemeId);
    }
    if (body.roleThemes !== undefined) {
      const roleThemes: Record<string, string> = {};
      for (const [role, themeId] of Object.entries(bodyObject(body.roleThemes)).slice(0, 30)) {
        if (typeof themeId === 'string' && role.length <= 60) roleThemes[role] = themeId;
      }
      payload.roleThemes = roleThemes;
    }
    if (body.allowUserThemeSelection !== undefined) {
      payload.allowUserThemeSelection = Boolean(body.allowUserThemeSelection);
    }
    if (body.allowUserLayoutCustomization !== undefined) {
      payload.allowUserLayoutCustomization = Boolean(body.allowUserLayoutCustomization);
    }
    const result = store.updateAppearance(payload, actor.userName);
    if (!result.ok) return fail(res, 400, result.error);
    return ok(res, result.appearance, 'Configuration d’apparence enregistrée.');
  });
}
