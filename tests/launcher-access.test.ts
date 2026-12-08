/**
 * Vérifie que la page d'accès ne propose que des installateurs réellement
 * présents, avec une empreinte SHA-256 calculée par le serveur, et que le
 * téléchargement ne permet pas de sortir du dossier public/releases.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';

import { buildLauncherAccessIndex } from '../src/server/launcherReleases';

const releasesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gamelauncher-releases-'));
const windowsBinary = Buffer.from('fake-windows-installer-binary');
const linuxBinary = Buffer.from('fake-linux-appimage-binary');

fs.writeFileSync(path.join(releasesDir, 'GameLauncher-1.2.0-windows-x64.exe'), windowsBinary);
fs.writeFileSync(path.join(releasesDir, 'GameLauncher-1.0.0-windows-x64.zip'), Buffer.from('old'));
fs.writeFileSync(path.join(releasesDir, 'GameLauncher-1.2.0-linux-x64.AppImage'), linuxBinary);
fs.writeFileSync(path.join(releasesDir, 'GameLauncher-9.9.9-windows-x64.exe.bak'), 'ignore');
fs.writeFileSync(path.join(releasesDir, 'notes.txt'), 'ignore');

process.env.LAUNCHER_RELEASES_DIR = releasesDir;
process.env.PLATFORM_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gamelauncher-launcher-data-'));
process.env.SEED_DEMO_ACCOUNTS = 'false';
process.env.NODE_ENV = 'production';

const { createApp } = await import('../server');
const { app } = await createApp();
const server = http.createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Serveur de test non démarré.');
const base = `http://127.0.0.1:${address.port}`;

after(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

interface LauncherPayload {
  latestVersion: string | null;
  installers: Array<{
    fileName: string;
    version: string;
    platform: string;
    architecture: string;
    sha256: string;
    sizeBytes: number;
    downloadUrl: string;
  }>;
  webEntry: { available: boolean; path: string };
  desktopClient: { sourceAvailable: boolean; sourcePath: string; buildGuide: string };
}

test('l’inventaire launcher ne liste que les fichiers valides et fournit leur SHA-256', async () => {
  const response = await fetch(`${base}/api/public/launcher`);
  assert.equal(response.status, 200);
  const payload = (await response.json()) as { success: boolean; data: LauncherPayload };

  assert.equal(payload.success, true);
  assert.equal(payload.data.latestVersion, '1.2.0');
  assert.equal(payload.data.webEntry.available, true);
  assert.equal(payload.data.installers.length, 3);

  const windows = payload.data.installers.find((item) =>
    item.fileName.endsWith('windows-x64.exe'),
  );
  assert.ok(windows, 'installateur Windows présent');
  assert.equal(windows.platform, 'windows');
  assert.equal(windows.architecture, 'x64');
  assert.equal(windows.sizeBytes, windowsBinary.length);
  assert.equal(windows.sha256, crypto.createHash('sha256').update(windowsBinary).digest('hex'));
  assert.equal(windows.downloadUrl, '/releases/GameLauncher-1.2.0-windows-x64.exe');
});

test('latestVersion prend la version maximale, quel que soit l’ordre des plateformes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gamelauncher-versions-'));
  fs.writeFileSync(path.join(dir, 'GameLauncher-1.0.0-windows-x64.exe'), 'old-windows');
  fs.writeFileSync(path.join(dir, 'GameLauncher-2.0.0-rc1-linux-x64.AppImage'), 'rc-linux');
  fs.writeFileSync(path.join(dir, 'GameLauncher-2.0.0-linux-x64.AppImage'), 'stable-linux');

  try {
    const index = buildLauncherAccessIndex(dir);
    assert.equal(index.latestVersion, '2.0.0');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('le téléchargement sert les octets exacts en pièce jointe', async () => {
  const response = await fetch(`${base}/releases/GameLauncher-1.2.0-windows-x64.exe`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-disposition') ?? '', /attachment/i);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), windowsBinary);
});

test('un fichier non-installateur du dossier releases n’est jamais exposé', async () => {
  const response = await fetch(`${base}/releases/notes.txt`);
  assert.equal(response.status, 404);
  assert.equal((await response.text()).includes('ignore'), false);
});

test('une tentative de traversée de dossier reste hors du dossier des releases', async () => {
  const response = await fetch(`${base}/releases/..%2f..%2fpackage.json`);
  assert.ok(
    response.status === 403 || response.status === 404,
    `traversée refusée (statut reçu : ${response.status})`,
  );
  const body = await response.text();
  assert.equal(body.includes('"name"'), false);
});
