#!/usr/bin/env node
// Single source of truth for the launcher version.
// Usage:
//   node scripts/version.mjs check
//   node scripts/version.mjs get
//   node scripts/version.mjs set 1.1.0
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

const required = [
  'package.json',
  'apps/desktop/package.json',
  'apps/desktop/src-tauri/tauri.conf.json',
  'apps/desktop/src-tauri/Cargo.toml',
  'Cargo.lock',
  'src/config/env.ts',
];

function path(file) {
  return join(root, file);
}

function read(file) {
  if (!existsSync(path(file))) {
    throw new Error(`Missing file: ${file}`);
  }
  return readFileSync(path(file), 'utf8');
}

function jsonVersion(file) {
  return JSON.parse(read(file)).version;
}

function cargoVersion(file) {
  const match = read(file).match(/(^\[package\][\s\S]*?^version = ")([^"]+)(")/m);
  if (!match) {
    throw new Error(`No [package] version in ${file}`);
  }
  return match[2];
}

function lockVersion(file) {
  const match = read(file).match(
    /(\[\[package\]\]\r?\nname = "gamelauncher-desktop"\r?\nversion = ")([^"]+)(")/,
  );
  if (!match) {
    throw new Error(`No gamelauncher-desktop entry in ${file}`);
  }
  return match[2];
}

function envVersion(file) {
  const match = read(file).match(/(export const APP_VERSION = ')([^']+)(')/);
  if (!match) {
    throw new Error(`No APP_VERSION in ${file}`);
  }
  return match[2];
}

function currentVersions() {
  return [
    { file: 'package.json', version: jsonVersion('package.json') },
    { file: 'apps/desktop/package.json', version: jsonVersion('apps/desktop/package.json') },
    {
      file: 'apps/desktop/src-tauri/tauri.conf.json',
      version: jsonVersion('apps/desktop/src-tauri/tauri.conf.json'),
    },
    {
      file: 'apps/desktop/src-tauri/Cargo.toml',
      version: cargoVersion('apps/desktop/src-tauri/Cargo.toml'),
    },
    { file: 'Cargo.lock', version: lockVersion('Cargo.lock') },
    { file: 'src/config/env.ts', version: envVersion('src/config/env.ts') },
  ];
}

function writeJson(file, version) {
  const value = JSON.parse(read(file));
  value.version = version;
  writeFileSync(path(file), `${JSON.stringify(value, null, 2)}\n`);
}

function writeTauri(version) {
  const next = read('apps/desktop/src-tauri/tauri.conf.json').replace(
    /("version":\s*")[^"]+(")/,
    `$1${version}$2`,
  );
  writeFileSync(path('apps/desktop/src-tauri/tauri.conf.json'), next);
}

function writeCargo(file, version) {
  const next = read(file).replace(
    /(^\[package\][\s\S]*?^version = ")[^"]+(")/m,
    `$1${version}$2`,
  );
  writeFileSync(path(file), next);
}

function writeLock(version) {
  const next = read('Cargo.lock').replace(
    /(\[\[package\]\]\r?\nname = "gamelauncher-desktop"\r?\nversion = ")[^"]+(")/,
    `$1${version}$2`,
  );
  writeFileSync(path('Cargo.lock'), next);
}

function writeEnv(version) {
  const next = read('src/config/env.ts').replace(
    /(export const APP_VERSION = ')[^']+(')/,
    `$1${version}$2`,
  );
  writeFileSync(path('src/config/env.ts'), next);
}

function check() {
  for (const file of required) {
    if (!existsSync(path(file))) {
      throw new Error(`Missing file: ${file}`);
    }
  }
  const versions = currentVersions();
  const unique = [...new Set(versions.map((entry) => entry.version))];
  for (const entry of versions) {
    console.log(`${entry.version.padEnd(12)} ${entry.file}`);
  }
  if (unique.length !== 1) {
    throw new Error(`Version mismatch: ${unique.join(', ')}`);
  }
  console.log(`OK: every version file says ${unique[0]}.`);
}

function get() {
  console.log(jsonVersion('package.json'));
}

function set(version) {
  if (!SEMVER.test(version)) {
    throw new Error(`Invalid version "${version}". Use X.Y.Z, for example 1.1.0.`);
  }
  writeJson('package.json', version);
  writeJson('apps/desktop/package.json', version);
  writeTauri(version);
  writeCargo('apps/desktop/src-tauri/Cargo.toml', version);
  writeLock(version);
  writeEnv(version);
  check();
}

try {
  const [command, argument] = process.argv.slice(2);
  if (command === 'check') {
    check();
  } else if (command === 'get') {
    get();
  } else if (command === 'set') {
    if (!argument) {
      throw new Error('Missing version. Example: node scripts/version.mjs set 1.1.0');
    }
    set(argument);
  } else {
    console.log('Usage: node scripts/version.mjs <check|get|set X.Y.Z>');
    process.exitCode = 2;
  }
} catch (error) {
  console.error(`version: ${error.message}`);
  process.exitCode = 1;
}
