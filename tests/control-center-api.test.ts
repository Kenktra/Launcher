/**
 * Tests HTTP du centre de contrôle : modules, portées, thèmes, verrouillage,
 * préférences personnelles, inspecteur utilisateur et journal d'audit.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import express, { type NextFunction, type Request, type Response } from 'express';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gamelauncher-control-'));
process.env.PLATFORM_DATA_DIR = dataDir;
process.env.SEED_DEMO_ACCOUNTS = 'false';
process.env.SUPER_ADMIN_BOOTSTRAP_TOKEN = 'test-control-bootstrap-token-0123456789';
process.env.NODE_ENV = 'test';

const { platformStore } = await import('../src/server/platformStore');
const { registerPlatformRoutes } = await import('../src/server/platformRouter');
const { registerControlCenterRoutes } = await import('../src/server/controlCenterRouter');
const { registerGamingEcosystemRoutes } = await import('../src/server/ecosystemRouter');

const app = express();
app.use(express.json({ limit: '2mb' }));

const ok = <T>(res: Response, data: T, message?: string) =>
  res.json({ success: true, data, message });
const fail = (res: Response, status: number, message: string) =>
  res.status(status).json({ success: false, message, errors: [message] });
const getAuthenticatedUser = (req: Request) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  const session = platformStore.getSessionByToken(header.slice('Bearer '.length).trim());
  if (!session) return null;
  const user = platformStore.findUserById(session.userId);
  return user?.isActive ? user : null;
};
const requirePermission = (req: Request, res: Response, key: string) => {
  const user = getAuthenticatedUser(req);
  if (!user) {
    fail(res, 401, 'Authentification requise.');
    return null;
  }
  if (!user.roles.includes('SuperAdmin') && !user.permissions.includes(key)) {
    fail(res, 403, `Permission « ${key} » requise.`);
    return null;
  }
  return user;
};

app.use('/api/ecosystem', (req, res, next) => {
  const user = getAuthenticatedUser(req);
  const moduleId = req.path.startsWith('/friends')
    ? 'friends'
    : req.path.startsWith('/collections')
      ? 'collections'
      : req.path.startsWith('/downloads')
        ? 'downloads'
        : 'statistics';
  if (!platformStore.isModuleEnabled(moduleId, user)) {
    fail(res, 403, `Le module « ${moduleId} » est désactivé ou non autorisé.`);
    return;
  }
  next();
});

let platformSettings: Record<string, string> = { allowPublicRegistration: 'true' };
registerPlatformRoutes({
  app,
  store: platformStore,
  getPlatformSettings: () => platformSettings,
});
registerControlCenterRoutes({
  app,
  store: platformStore,
  getPlatformSettings: () => ({}),
  getAuthenticatedUser,
  requirePermission,
  ok,
  fail,
});
const TEST_GAME = {
  id: 'game-control-test',
  slug: 'control-test',
  title: 'Control Test',
  shortDescription: 'Jeu de test.',
  description: 'Jeu de test.',
  coverImageUrl: '/assets/covers/control-test.png',
  bannerImageUrl: '/assets/covers/control-test.png',
  developerName: 'Test Studio',
  developerSlug: 'test-studio',
  primaryCategory: 'action',
  categories: ['action'],
  programmingLanguage: 'TypeScript',
  engineOrFramework: 'HTML5',
  currentVersion: '1.0.0',
  totalSizeBytes: 1024,
  publishedAt: new Date().toISOString(),
  status: 'Published',
  supportedPlatforms: ['web'],
  supportedRuntimes: ['html5'],
  averageRating: 4,
  reviewsCount: 1,
  downloadsCount: 1,
  launchesCount: 1,
  isDemoContent: false,
  isFavorite: false,
};

registerGamingEcosystemRoutes({
  app,
  users: platformStore.users,
  games: [TEST_GAME],
  getAuthenticatedUser,
  requirePermission,
  recordAuditLog: (entry) => platformStore.audit(entry as never),
  ok,
  fail,
});
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[test] route error:', err);
  res.status(500).json({ success: false, message: err.message });
});

const server = http.createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Serveur de test non démarré.');
const base = `http://127.0.0.1:${address.port}`;

interface ApiResult<T = any> {
  status: number;
  body: { success: boolean; data?: T; message?: string; code?: string };
  data: T;
}

async function api<T = any>(
  route: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const res = await fetch(`${base}${route}`, {
    method: options.method ?? (body ? 'POST' : 'GET'),
    headers,
    body,
  });
  const json = (await res.json()) as ApiResult<T>['body'];
  return { status: res.status, body: json, data: json.data as T };
}

const SUPER_PASSWORD = 'Kenktra!Control2026';
const PLAYER_PASSWORD = 'Player!Control2026';

test('Centre de contrôle — modules, thèmes, préférences et inspecteur', async (t: TestContext) => {
  let superToken = '';
  let playerToken = '';
  let playerId = '';

  await t.test('initialisation du Super Admin et compte joueur', async () => {
    const bootstrap = await api<{ accessToken: string; user: { roles: string[] } }>(
      '/api/auth/superadmin/bootstrap',
      {
        body: {
          bootstrapToken: 'test-control-bootstrap-token-0123456789',
          password: SUPER_PASSWORD,
          confirmPassword: SUPER_PASSWORD,
        },
      },
    );
    assert.equal(bootstrap.status, 200);
    assert.deepEqual(bootstrap.data.user.roles, ['SuperAdmin']);
    superToken = bootstrap.data.accessToken;

    const created = await api<{ user: { id: string }; temporaryPassword: string }>(
      '/api/admin/users',
      {
        token: superToken,
        body: {
          userName: 'control_player',
          email: 'control.player@example.test',
          password: PLAYER_PASSWORD,
          role: 'Member',
        },
      },
    );
    assert.equal(created.status, 200);
    playerId = created.data.user.id;

    const login = await api<{ accessToken: string; user: { id: string } }>('/api/auth/login', {
      body: { identifier: 'control_player', password: PLAYER_PASSWORD },
    });
    assert.equal(login.status, 200);
    playerToken = login.data.accessToken;
    assert.equal(login.data.user.id, playerId);
  });

  await t.test('le réglage global d’inscription est appliqué par le serveur', async () => {
    platformSettings = { ...platformSettings, allowPublicRegistration: 'false' };
    const closed = await api('/api/auth/register', {
      body: {
        userName: 'blocked_player',
        email: 'blocked.player@example.test',
        password: PLAYER_PASSWORD,
      },
    });
    assert.equal(closed.status, 403);
    assert.equal(closed.body.code, 'REGISTRATION_DISABLED');
    platformSettings = { ...platformSettings, allowPublicRegistration: 'true' };
  });

  await t.test('le thème neutre est le défaut public', async () => {
    const appearance = await api<{
      activeTheme: { id: string; style: string };
      appearance: { defaultThemeId: string };
      themeLocked: boolean;
      modules: Array<{ id: string }>;
    }>('/api/appearance');
    assert.equal(appearance.status, 200);
    assert.equal(appearance.data.activeTheme.id, 'neutral-gray');
    assert.equal(appearance.data.activeTheme.style, 'neutral');
    assert.equal(appearance.data.appearance.defaultThemeId, 'neutral-gray');
    assert.equal(appearance.data.themeLocked, false);
    assert.ok(appearance.data.modules.length >= 19);
  });

  await t.test('les modules non implémentés ne peuvent pas être activés', async () => {
    const modules = await api<{ modules: Array<{ id: string; implemented: boolean }> }>(
      '/api/admin/modules',
      { token: superToken },
    );
    assert.equal(modules.status, 200);
    const messaging = modules.data.modules.find((module) => module.id === 'messaging');
    assert.ok(messaging);
    assert.equal(messaging.implemented, false);

    const rejected = await api('/api/admin/modules/messaging', {
      method: 'PUT',
      token: superToken,
      body: { enabled: true },
    });
    assert.equal(rejected.status, 400);

    const invalidScope = await api('/api/admin/modules/friends', {
      method: 'PUT',
      token: superToken,
      body: { scope: 'n-importe-quoi' },
    });
    assert.equal(invalidScope.status, 400);
  });

  await t.test('la portée sélectionnée filtre réellement le module côté serveur', async () => {
    const scoped = await api<{ scope: string; userIds: string[] }>(
      '/api/admin/modules/collections',
      {
        method: 'PUT',
        token: superToken,
        body: { enabled: true, scope: 'selected-users', userIds: [playerId] },
      },
    );
    assert.equal(scoped.status, 200);
    assert.equal(scoped.data.scope, 'selected-users');

    const playerAppearance = await api<{ modules: Array<{ id: string; enabled: boolean }> }>(
      '/api/appearance',
      { token: playerToken },
    );
    assert.equal(
      playerAppearance.data.modules.find((module) => module.id === 'collections')?.enabled,
      true,
    );

    const publicAppearance = await api<{ modules: Array<{ id: string; enabled: boolean }> }>(
      '/api/appearance',
    );
    assert.equal(
      publicAppearance.data.modules.find((module) => module.id === 'collections')?.enabled,
      false,
    );

    await api('/api/admin/modules/collections', {
      method: 'PUT',
      token: superToken,
      body: { enabled: true, scope: 'public' },
    });
  });

  await t.test('la désactivation d’un module bloque aussi son API', async () => {
    const disabled = await api('/api/admin/modules/friends', {
      method: 'PUT',
      token: superToken,
      body: { enabled: false },
    });
    assert.equal(disabled.status, 200);

    const blocked = await api('/api/ecosystem/friends/studio_nova/compare', {
      token: playerToken,
    });
    assert.equal(blocked.status, 403);

    await api('/api/admin/modules/friends', {
      method: 'PUT',
      token: superToken,
      body: { enabled: true },
    });
  });

  await t.test('création, publication et activation d’un thème personnalisé', async () => {
    const created = await api<{ id: string; status: string; tokens: { canvas: string } }>(
      '/api/admin/themes',
      {
        token: superToken,
        body: {
          name: 'Control Test Gray',
          description: 'Thème de test du centre de contrôle.',
          style: 'neutral',
          availability: 'public',
          tokens: { canvas: '#101112', surface: '#1b1d20', accentPrimary: '#dfe3e8' },
        },
      },
    );
    assert.equal(created.status, 200);
    assert.equal(created.data.status, 'draft');

    const published = await api<{ status: string }>(
      `/api/admin/themes/${created.data.id}/publish`,
      { method: 'POST', token: superToken, body: {} },
    );
    assert.equal(published.status, 200);
    assert.equal(published.data.status, 'published');

    const applied = await api<{ id: string }>(`/api/admin/themes/${created.data.id}/default`, {
      method: 'POST',
      token: superToken,
      body: {},
    });
    assert.equal(applied.status, 200);

    const publicAppearance = await api<{ activeTheme: { id: string } }>('/api/appearance');
    assert.equal(publicAppearance.data.activeTheme.id, created.data.id);

    await api('/api/admin/themes/neutral-gray/default', {
      method: 'POST',
      token: superToken,
      body: {},
    });

    // Un thème affecté à un rôle ne doit pas pouvoir être archivé sous les pieds des utilisateurs.
    await api('/api/admin/appearance', {
      method: 'PUT',
      token: superToken,
      body: { roleThemes: { Member: created.data.id } },
    });
    const archiveAssigned = await api(`/api/admin/themes/${created.data.id}/archive`, {
      method: 'POST',
      token: superToken,
      body: {},
    });
    assert.equal(archiveAssigned.status, 409);
    await api('/api/admin/appearance', {
      method: 'PUT',
      token: superToken,
      body: { roleThemes: {} },
    });
  });

  await t.test('un thème obligatoire verrouille la préférence personnelle', async () => {
    const locked = await api('/api/admin/appearance', {
      method: 'PUT',
      token: superToken,
      body: { mandatoryThemeId: 'liquid-glass' },
    });
    assert.equal(locked.status, 200);

    const appearance = await api<{
      activeTheme: { id: string };
      themeLocked: boolean;
      themeLockReason: string;
    }>('/api/appearance', { token: playerToken });
    assert.equal(appearance.data.activeTheme.id, 'liquid-glass');
    assert.equal(appearance.data.themeLocked, true);
    assert.match(appearance.data.themeLockReason, /obligatoire/i);

    const rejected = await api('/api/me/preferences', {
      method: 'PUT',
      token: playerToken,
      body: { themeId: 'neutral-gray' },
    });
    assert.equal(rejected.status, 409);

    await api('/api/admin/appearance', {
      method: 'PUT',
      token: superToken,
      body: { mandatoryThemeId: null },
    });

    // Changer le thème par défaut ne doit jamais retirer silencieusement un thème imposé.
    await api('/api/admin/appearance', {
      method: 'PUT',
      token: superToken,
      body: { mandatoryThemeId: 'liquid-glass' },
    });
    await api('/api/admin/themes/neutral-gray/default', {
      method: 'POST',
      token: superToken,
      body: {},
    });
    const themes = await api<{ appearance: { mandatoryThemeId: string | null } }>(
      '/api/admin/themes',
      { token: superToken },
    );
    assert.equal(themes.data.appearance.mandatoryThemeId, 'liquid-glass');
    await api('/api/admin/appearance', {
      method: 'PUT',
      token: superToken,
      body: { mandatoryThemeId: null },
    });
  });

  await t.test('la préférence personnelle est persistée et résolue', async () => {
    const saved = await api<{ activeTheme: { id: string }; preferences: { themeId: string } }>(
      '/api/me/preferences',
      { method: 'PUT', token: playerToken, body: { themeId: 'liquid-glass' } },
    );
    assert.equal(saved.status, 200);
    assert.equal(saved.data.preferences.themeId, 'liquid-glass');
    assert.equal(saved.data.activeTheme.id, 'liquid-glass');

    const reloaded = await api<{ activeTheme: { id: string }; themeLocked: boolean }>(
      '/api/appearance',
      { token: playerToken },
    );
    assert.equal(reloaded.data.activeTheme.id, 'liquid-glass');
    assert.equal(reloaded.data.themeLocked, false);
  });

  await t.test('l’inspecteur utilisateur est réservé et expose des données réelles', async () => {
    const forbidden = await api(`/api/admin/users/${playerId}/inspector`, {
      token: playerToken,
    });
    assert.equal(forbidden.status, 403);

    const inspector = await api<{
      user: { id: string; userName: string };
      stats: { totalPlaytimeMinutes: number };
      effectiveAccess: { themeId: string; theme: { id: string; tokens: { canvas: string } }; modules: unknown[] };
      library: unknown[];
    }>(`/api/admin/users/${playerId}/inspector`, { token: superToken });
    assert.equal(inspector.status, 200);
    assert.equal(inspector.data.user.userName, 'control_player');
    assert.equal(inspector.data.effectiveAccess.themeId, 'liquid-glass');
    assert.equal(inspector.data.effectiveAccess.theme.id, 'liquid-glass');
    assert.ok(inspector.data.effectiveAccess.theme.tokens.canvas.startsWith('#'));
    // Compte réel neuf : aucune session, installation ou statistique fictive.
    assert.equal(inspector.data.stats.totalPlaytimeMinutes, 0);
    assert.equal(inspector.data.library.length, 0);
    assert.ok(
      fs.existsSync(path.join(dataDir, 'ecosystem', `${playerId}.json`)),
      'L’écosystème du compte doit être persisté sur disque.',
    );
    assert.ok(Array.isArray(inspector.data.library));
    assert.ok(Array.isArray(inspector.data.effectiveAccess.modules));
  });

  await t.test('la bibliothèque peut être corrigée avec audit et sans toucher à l’installation', async () => {
    const added = await api<{
      library: Array<{ gameId: string; manuallyAdded?: boolean; addedBy?: string; installed: boolean }>;
    }>(`/api/admin/users/${playerId}/library`, {
      token: superToken,
      body: { gameId: TEST_GAME.id },
    });
    assert.equal(added.status, 200);
    const entry = added.data.library.find((item) => item.gameId === TEST_GAME.id);
    assert.ok(entry);
    assert.equal(entry.manuallyAdded, true);
    assert.equal(entry.addedBy, 'Kenktra_7003');
    assert.equal(entry.installed, false);

    // Le joueur voit immédiatement le jeu ajouté dans sa propre bibliothèque.
    const playerBundle = await api<{ libraryGameIds: string[] }>('/api/ecosystem/me', {
      token: playerToken,
    });
    assert.equal(playerBundle.status, 200);
    assert.ok(playerBundle.data.libraryGameIds.includes(TEST_GAME.id));

    const auditAfterAdd = await api<Array<{ action: string; entityId: string }>>(
      '/api/admin/audit-logs',
      { token: superToken },
    );
    assert.ok(
      auditAfterAdd.data.some(
        (log) => log.action === 'admin.library.game.added' && log.entityId === playerId,
      ),
    );

    const removed = await api<{ library: Array<{ gameId: string }> }>(
      `/api/admin/users/${playerId}/library/${TEST_GAME.id}`,
      { method: 'DELETE', token: superToken },
    );
    assert.equal(removed.status, 200);
    assert.equal(removed.data.library.some((item) => item.gameId === TEST_GAME.id), false);
    const playerAfterRemove = await api<{ libraryGameIds: string[] }>('/api/ecosystem/me', {
      token: playerToken,
    });
    assert.equal(playerAfterRemove.data.libraryGameIds.includes(TEST_GAME.id), false);

    const auditAfterRemove = await api<Array<{ action: string }>>('/api/admin/audit-logs', {
      token: superToken,
    });
    assert.ok(auditAfterRemove.data.some((log) => log.action === 'admin.library.game.removed'));
  });

  await t.test('la restauration par défaut exige une confirmation explicite', async () => {
    const refused = await api('/api/admin/appearance/reset', {
      method: 'POST',
      token: superToken,
      body: {},
    });
    assert.equal(refused.status, 400);

    const reset = await api<{ defaultThemeId: string; mandatoryThemeId: string | null }>(
      '/api/admin/appearance/reset',
      { method: 'POST', token: superToken, body: { confirm: 'RESET' } },
    );
    assert.equal(reset.status, 200);
    assert.equal(reset.data.defaultThemeId, 'neutral-gray');
    assert.equal(reset.data.mandatoryThemeId, null);

    const modules = await api<{ modules: Array<{ id: string; enabled: boolean }> }>(
      '/api/admin/modules/reset',
      { method: 'POST', token: superToken, body: { confirm: 'RESET' } },
    );
    assert.equal(modules.status, 200);
    assert.ok(modules.data.modules.every((module) => !module.enabled || module.id !== 'messaging'));
  });

  await t.test('le tableau de bord agrège les sessions réelles', async () => {
    const started = await api<{ id: string }>('/api/ecosystem/sessions/start', {
      method: 'POST',
      token: playerToken,
      body: { gameId: 'game-control-test', environment: 'web' },
    });
    assert.equal(started.status, 200);
    const ended = await api(`/api/ecosystem/sessions/${started.data.id}/end`, {
      method: 'POST',
      token: playerToken,
      body: { totalActiveSeconds: 90, totalBackgroundSeconds: 0 },
    });
    assert.equal(ended.status, 200);

    const dashboard = await api<{
      totalLaunches: number;
      totalPlaytimeMinutes: number;
      activitySeries: Array<{ launches: number }>;
    }>('/api/admin/dashboard', { token: superToken });
    assert.equal(dashboard.status, 200);
    assert.ok(dashboard.data.totalLaunches >= 1);
    assert.ok(dashboard.data.totalPlaytimeMinutes >= 1);
    assert.ok(dashboard.data.activitySeries.reduce((sum, point) => sum + point.launches, 0) >= 1);
  });

  await t.test('les permissions d’un rôle sont réellement remplacées', async () => {
    const updated = await api<{ name: string; permissions: string[] }>('/api/roles/Member', {
      method: 'PUT',
      token: superToken,
      body: { permissions: ['catalog.read'] },
    });
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.data.permissions, ['catalog.read']);

    const roles = await api<Array<{ name: string; permissions: string[] }>>('/api/roles', {
      token: superToken,
    });
    assert.deepEqual(
      roles.data.find((role) => role.name === 'Member')?.permissions,
      ['catalog.read'],
    );
  });

  await t.test('les actions administratives sont auditées', async () => {
    const audit = await api<Array<{ action: string }>>('/api/admin/audit-logs', {
      token: superToken,
    });
    assert.equal(audit.status, 200);
    const actions = audit.data.map((entry) => entry.action);
    assert.ok(actions.includes('module.updated'));
    assert.ok(actions.includes('module.disabled'));
    assert.ok(actions.includes('theme.created'));
    assert.ok(actions.includes('theme.updated'));
    assert.ok(actions.includes('appearance.default-theme.updated'));
    assert.ok(actions.includes('appearance.updated'));
  });
});

test.after(() => {
  server.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});
