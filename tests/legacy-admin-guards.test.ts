/**
 * Vérifie que les anciennes routes de console montées par server.ts ne sont
 * plus accessibles sans authentification (défense en profondeur).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gamelauncher-legacy-'));
process.env.PLATFORM_DATA_DIR = dataDir;
process.env.SEED_DEMO_ACCOUNTS = 'false';
process.env.NODE_ENV = 'production'; // évite le middleware Vite, inutile pour ce test HTTP.

const { createApp } = await import('../server');
const { app } = await createApp();
const server = http.createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Serveur de test non démarré.');
const base = `http://127.0.0.1:${address.port}`;

test('les routes admin legacy exigent une authentification', async () => {
  for (const route of [
    '/api/admin/dashboard',
    '/api/admin/reports',
    '/api/admin/settings',
    '/api/admin/storage',
    '/api/admin/pending-publications',
    '/api/admin/publications/pending',
    '/api/admin/audit-logs',
    '/api/admin/system-health',
  ]) {
    const res = await fetch(`${base}${route}`);
    assert.equal(res.status, 401, `${route} doit répondre 401 sans jeton.`);
  }

  const roles = await fetch(`${base}/api/roles`);
  assert.equal(roles.status, 401, 'GET /api/roles doit exiger une authentification.');

  for (const retired of ['/api/notifications', '/api/integrations']) {
    const res = await fetch(`${base}${retired}`);
    assert.equal(res.status, 404, `${retired} a été retiré.`);
  }
});

test('le catalogue et les faux profils legacy ne sont pas publics en production', async () => {
  for (const route of ['/api/games', '/api/developers', '/api/developers/me/games', '/api/users/leaderboard']) {
    const res = await fetch(`${base}${route}`);
    assert.equal(res.status, 200, `${route} doit répondre sans erreur.`);
    const payload = (await res.json()) as { data?: unknown };
    const data = payload.data;
    const empty = Array.isArray(data)
      ? data.length === 0
      : Boolean(data && typeof data === 'object' && 'items' in data && Array.isArray((data as { items: unknown[] }).items) && (data as { items: unknown[] }).items.length === 0);
    assert.equal(empty, true, `${route} ne doit exposer aucun catalogue de démonstration.`);
  }

  // Les favoris sont privés : plus de lecture ni d'écriture anonyme.
  const anonFavorites = await fetch(`${base}/api/favorites`);
  assert.equal(anonFavorites.status, 401);
  const anonFavoriteWrite = await fetch(`${base}/api/favorites/game-void-drift-3d`, {
    method: 'POST',
  });
  assert.equal(anonFavoriteWrite.status, 401);

  const profile = await fetch(`${base}/api/developers/studio-nova`);
  assert.equal(profile.status, 404);
  const quickCreate = await fetch(`${base}/api/admin/games/quick-create`, { method: 'POST' });
  assert.equal(quickCreate.status, 404, 'La création rapide a été retirée.');

  const legacyLaunch = await fetch(`${base}/api/games/game-void-drift-3d/launch`, { method: 'POST' });
  assert.equal(legacyLaunch.status, 404, 'Un jeu legacy ne doit pas être lançable en production.');
  const legacyVersions = await fetch(`${base}/api/versions/game/game-void-drift-3d`);
  assert.equal(legacyVersions.status, 404);
  const legacyPublish = await fetch(`${base}/api/versions/ver-1/publish`, { method: 'POST' });
  assert.equal(legacyPublish.status, 410);
  const legacyManifest = await fetch(`${base}/api/builds/build-void-drift-3d-v1/manifest`);
  assert.equal(legacyManifest.status, 404);
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(dataDir, { recursive: true, force: true });
});
