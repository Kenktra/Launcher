import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBytes,
  formatSpeed,
  formatPlayTime,
  generateFallbackCoverSvg,
  resolveAssetUrl,
} from './env.ts';
import {
  LIQUID_GLASS_THEMES,
  LIQUID_GLASS_THEME_LIST,
  DEFAULT_GLASS_MATERIAL,
  useThemeStore,
} from '../stores/themeStore.ts';

test('formatBytes formats byte sizes cleanly in French units', () => {
  assert.equal(formatBytes(0), '0 o');
  assert.equal(formatBytes(-50), '0 o');
  assert.equal(formatBytes(512), '512 o');
  assert.equal(formatBytes(1024), '1.0 Ko');
  assert.equal(formatBytes(1024 * 1024 * 45), '45.0 Mo');
});

test('formatSpeed formats transfer rates in French units', () => {
  assert.equal(formatSpeed(0), '0.0 Mo/s');
  assert.equal(formatSpeed(2048), '2 Ko/s');
  assert.equal(formatSpeed(1024 * 1024 * 5), '5.0 Mo/s');
});

test('formatPlayTime formats minutes into readable French durations', () => {
  assert.equal(formatPlayTime(0), '0 min');
  assert.equal(formatPlayTime(35), '35 min');
  assert.equal(formatPlayTime(120), '2 h');
  assert.equal(formatPlayTime(145), '2 h 25 min');
});

test('generateFallbackCoverSvg and resolveAssetUrl produce bespoke Studio Liquid Glass vector compositions', () => {
  const nebulaUri = resolveAssetUrl('/assets/covers/nebula-vanguard.png');
  assert.ok(nebulaUri.startsWith('data:image/svg+xml;utf8,'));
  const decodedNebula = decodeURIComponent(nebulaUri.replace('data:image/svg+xml;utf8,', ''));
  assert.ok(decodedNebula.includes('Nebula Vanguard'));
  assert.ok(decodedNebula.includes('ORBITAL EXPEDITION'));

  const genericUri = generateFallbackCoverSvg('Custom Title', 'DEMO');
  assert.ok(genericUri.startsWith('data:image/svg+xml;utf8,'));
  const decodedGeneric = decodeURIComponent(genericUri.replace('data:image/svg+xml;utf8,', ''));
  assert.ok(decodedGeneric.includes('Custom Title'));
});

test('Centralized theme system defines the neutral default plus all 8 Liquid Glass themes', () => {
  assert.equal(LIQUID_GLASS_THEME_LIST.length, 9);
  const expectedIds = [
    'neutral-gray',
    'silver-mist',
    'arctic-cyan',
    'crimson',
    'turquoise-abyss',
    'champagne-gold',
    'amethyst',
    'obsidian',
    'emerald',
  ] as const;
  for (const id of expectedIds) {
    assert.ok(LIQUID_GLASS_THEMES[id], `Missing theme ${id}`);
    assert.ok(LIQUID_GLASS_THEMES[id].accentPrimary.startsWith('#'));
    assert.equal(LIQUID_GLASS_THEMES[id].previewSwatches.length, 3);
  }

  const state = useThemeStore.getState();
  assert.equal(state.themeId, 'neutral-gray');
  assert.equal(state.glassMaterial.blurPercent, DEFAULT_GLASS_MATERIAL.blurPercent);

  state.setThemeId('arctic-cyan');
  assert.equal(useThemeStore.getState().themeId, 'arctic-cyan');

  state.setThemeId('silver-mist');
  assert.equal(useThemeStore.getState().themeId, 'silver-mist');
});
