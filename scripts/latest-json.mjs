#!/usr/bin/env node
// Construit le manifeste lu par le plugin de mise à jour Tauri.
// Usage : RELEASE_VERSION=1.2.3 node scripts/latest-json.mjs release-assets
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const directory = process.argv[2] ?? 'release-assets';
const version = (process.env.RELEASE_VERSION ?? '').trim();

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`latest-json: version invalide « ${version} »`);
  process.exit(1);
}

const baseUrl = `https://github.com/Kenktra/Launcher/releases/download/v${version}/`;
const assets = [
  ['windows-x86_64', `GameLauncher-${version}-windows-x64-setup.exe`],
  ['linux-x86_64', `GameLauncher-${version}-linux-x86_64.AppImage`],
  ['darwin-aarch64', `GameLauncher-${version}-macos.app.tar.gz`],
  ['darwin-x86_64', `GameLauncher-${version}-macos.app.tar.gz`],
];

const platforms = {};
for (const [target, name] of assets) {
  if (platforms[target]) continue;
  const file = join(directory, name);
  if (!existsSync(file) || !existsSync(`${file}.sig`)) {
    console.warn(`latest-json: ${name} ou sa signature est absent, cible ignorée.`);
    continue;
  }
  platforms[target] = {
    signature: readFileSync(`${file}.sig`, 'utf8').trim(),
    url: `${baseUrl}${encodeURIComponent(name).replace(/%2F/gi, '/')}`,
  };
}

if (Object.keys(platforms).length === 0) {
  console.warn(
    'latest-json: aucune signature trouvée. Les mises à jour en place restent désactivées pour cette release.',
  );
  process.exit(0);
}

const manifest = {
  version,
  notes: process.env.RELEASE_NOTES?.trim() || 'Nouveautés et corrections de Game Launcher.',
  pub_date: new Date().toISOString(),
  platforms,
};

writeFileSync(join(directory, 'latest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`latest-json: ${Object.keys(platforms).length} cible(s) pour la version ${version}.`);
