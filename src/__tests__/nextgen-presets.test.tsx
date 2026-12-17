import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { DEFAULT_UI_CUSTOMIZATION, useThemeStore } from '@/stores/themeStore';
import { usePreferencesStore } from '@/launcher/preferences';
import { defaultLayout, useLibraryLayoutStore } from '@/launcher/library/layoutStore';
import {
  PRESET_FORMAT,
  buildPreset,
  canonicalJson,
  exportPresetJson,
  isCompatibleLauncher,
  isSafeJson,
  presetChecksum,
  validatePreset,
} from '@/launcher/presets/schema';
import {
  applyPresetSections,
  capturePresetSections,
  listPresetSections,
  presetSectionIds,
  registerPresetSection,
  unregisterPresetSection,
  diffPresetPayload,
  collectMissingComponents,
} from '@/launcher/presets/registry';
import { PRESET_STORE_KEY, usePresetStore } from '@/launcher/presets/store';
import type { LocalProfile } from '@/launcher/types';

const profile: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
};

function resetAll() {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
  resetLocalCommunityStorage();
  useCommunityStore.getState().reset();
  useLauncherStore.setState({
    ready: true,
    loading: false,
    profile,
    accounts: [profile],
    locked: false,
    games: [],
    scanGames: [],
    scanProgress: null,
    scanSummary: null,
    scanning: false,
    error: null,
  });
  useThemeStore.getState().applyThemeSelection('neutral-gray', DEFAULT_UI_CUSTOMIZATION);
  usePreferencesStore.getState().resetAll();
  const layout = defaultLayout('Test');
  useLibraryLayoutStore.setState({ layouts: [layout], activeLayoutId: layout.id });
  usePresetStore.setState({ backup: null, lastAppliedAt: null });
}

beforeEach(() => {
  resetAll();
});

function makePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    theme: { themeId: 'crimson', customization: { ...DEFAULT_UI_CUSTOMIZATION, accent: '#ff3366' } },
    display: { library: { density: 'spacious', showPlatform: false } },
    ...overrides,
  };
}

describe('format de preset onyx.preset', () => {
  it('valide un preset, calcule son empreinte et refuse toute altération', () => {
    const preset = buildPreset({ name: 'Rouge rubis', author: 'Boss', payload: makePayload() });
    expect(preset.format).toBe(PRESET_FORMAT);
    expect(preset.version).toBe(1);
    expect(preset.checksum).toBe(presetChecksum(preset.payload));

    const parsed = validatePreset(exportPresetJson(preset), presetSectionIds());
    expect(parsed.ok).toBe(true);
    expect(parsed.preset?.name).toBe('Rouge rubis');

    const tampered = { ...preset, payload: makePayload({ theme: { themeId: 'obsidian', customization: {} } }) };
    const bad = validatePreset(tampered, presetSectionIds());
    expect(bad.ok).toBe(false);
    expect(bad.errors.join(' ')).toContain('Empreinte');

    expect(validatePreset('pas du json', presetSectionIds()).ok).toBe(false);
    expect(validatePreset({ ...preset, format: 'autre.format' }, presetSectionIds()).ok).toBe(false);
    expect(validatePreset({ ...preset, version: 99 }, presetSectionIds()).ok).toBe(false);
    expect(validatePreset({ ...preset, name: '' }, presetSectionIds()).ok).toBe(false);
    // L'image non conforme est ignorée sans casser l'import.
    const withImage = { ...preset, image: 'javascript:alert(1)' };
    const checked = validatePreset(withImage, presetSectionIds());
    expect(checked.ok).toBe(true);
    expect(checked.preset?.image).toBeUndefined();
    expect(checked.warnings.join(' ')).toContain('Image');
  });

  it('retire les sections inconnues et refuse les données non sûres', () => {
    const payload = makePayload({ inconnue: { valeur: 1 } });
    const preset = { ...buildPreset({ name: 'Test', payload }), checksum: presetChecksum(payload) };
    const result = validatePreset(preset, presetSectionIds());
    expect(result.ok).toBe(true);
    expect(result.preset?.payload).not.toHaveProperty('inconnue');
    expect(result.warnings.join(' ')).toContain('inconnue');

    expect(isSafeJson({ fn: () => 1 })).toBe(false);
    expect(isSafeJson(JSON.parse('{"__proto__": {"pollue": true}}'))).toBe(false);
    expect(isSafeJson({ ok: [1, 'texte', true, null] })).toBe(true);
    expect(isCompatibleLauncher('1.8.0', '1.8.0')).toBe(true);
    expect(isCompatibleLauncher('1.9.0', '1.8.0')).toBe(false);
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
  });
});

describe('application sélective, différences et retour arrière', () => {
  it('applique uniquement les sections choisies, sauvegarde puis restaure', () => {
    expect(listPresetSections().map((section) => section.id)).toEqual(
      expect.arrayContaining(['theme', 'backgrounds', 'libraryLayout', 'display', 'animations', 'navigation']),
    );
    const preset = buildPreset({ name: 'Rubis', payload: makePayload() });
    const result = applyPresetSections(preset.payload, ['theme']);
    expect(result.applied).toEqual(['theme']);
    expect(useThemeStore.getState().themeId).toBe('crimson');
    expect(useThemeStore.getState().customization.accent).toBe('#ff3366');
    // La section affichage n'a pas été choisie : rien ne change.
    expect(usePreferencesStore.getState().preferences.library.density).toBe('comfortable');

    const store = usePresetStore.getState();
    const applied = store.applyPreset(preset, ['display']);
    expect(applied.applied).toEqual(['display']);
    expect(usePreferencesStore.getState().preferences.library.density).toBe('spacious');
    expect(usePresetStore.getState().backup).not.toBeNull();
    expect(usePresetStore.getState().backup?.payload.display).toBeTruthy();

    const rolled = usePresetStore.getState().rollback();
    expect(rolled?.applied).toContain('display');
    expect(usePreferencesStore.getState().preferences.library.density).toBe('comfortable');
    expect(usePresetStore.getState().backup).toBeNull();
    expect(window.localStorage.getItem(PRESET_STORE_KEY)).toContain('lastAppliedAt');
  });

  it('signale les composants manquants sans remplacer silencieusement la configuration', () => {
    const payload = makePayload({
      theme: { themeId: 'theme-inexistant', customization: { accent: '#ff0000' } },
      backgrounds: { home: 'fond-inexistant', library: 'stars' },
      widgets: { instances: [{ type: 'widget-inconnu' }] },
    });
    const missing = collectMissingComponents(payload);
    expect(missing.some((item) => item.section === 'theme' && item.item === 'theme-inexistant')).toBe(true);
    expect(missing.some((item) => item.section === 'backgrounds')).toBe(true);

    const result = applyPresetSections(payload, ['theme', 'backgrounds']);
    expect(result.skipped).toContain('theme');
    expect(result.applied).toContain('backgrounds');
    expect(useThemeStore.getState().themeId).toBe('neutral-gray');
    // Seul le fond valide est conservé.
    expect(useThemeStore.getState().customization.backgrounds).toEqual({ library: 'stars' });
  });

  it('calcule les différences avec la configuration actuelle', () => {
    const current = capturePresetSections();
    const preset = buildPreset({ name: 'Diff', payload: makePayload() });
    const diff = diffPresetPayload(current, preset.payload);
    expect(diff.map((entry) => entry.id)).toEqual(expect.arrayContaining(['theme', 'display']));
    expect(diff.find((entry) => entry.id === 'theme')?.changes.join(' ')).toContain('Crimson');
    expect(diffPresetPayload(current, current)).toEqual([]);

    const customAdapter = {
      id: 'test-section',
      label: 'Section de test',
      description: 'Test',
      capture: () => ({ on: true }),
      apply: () => undefined,
      checkComponents: () => [{ section: 'test-section', item: 'x', reason: 'absent' }],
    };
    registerPresetSection(customAdapter);
    expect(presetSectionIds()).toContain('test-section');
    unregisterPresetSection('test-section');
    expect(presetSectionIds()).not.toContain('test-section');
  });
});

describe('page Presets (interface)', () => {
  it('exporte, analyse, applique la sélection et revient en arrière', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/presets';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Presets & configurations' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nom du preset'), 'Ambiance test');
    await user.click(screen.getByRole('button', { name: /Exporter le preset/ }));
    const exported = (screen.getByLabelText('JSON du preset exporté') as HTMLTextAreaElement).value;
    expect(exported).toContain('"format": "onyx.preset"');
    expect(exported).toContain('"name": "Ambiance test"');
    expect(exported).toContain('"checksum"');

    // Prépare un preset entrant qui change le thème pour Arctic Cyan.
    const payload = { ...capturePresetSections(), theme: { themeId: 'arctic-cyan', customization: { ...DEFAULT_UI_CUSTOMIZATION, accent: '#38bdf8' } } };
    const incoming = buildPreset({ name: 'Glace polaire', author: 'Onyx', payload });
    fireEvent.change(screen.getByLabelText('Ou coller le JSON du preset'), {
      target: { value: exportPresetJson(incoming) },
    });
    await user.click(screen.getByRole('button', { name: /Analyser le preset/ }));

    const preview = await screen.findByTestId('preset-preview');
    expect(within(preview).getByText('Glace polaire')).toBeInTheDocument();
    expect(within(preview).getByText(/Empreinte vérifiée/)).toBeInTheDocument();
    expect(within(preview).getByText('Différences avec ta configuration')).toBeInTheDocument();
    expect(within(preview).getByText(/Thème : Arctic Cyan/)).toBeInTheDocument();

    await user.click(within(preview).getByRole('button', { name: /Appliquer la sélection/ }));
    expect(useThemeStore.getState().themeId).toBe('arctic-cyan');
    expect(usePresetStore.getState().backup?.source).toBe('Glace polaire');

    const rollbackButton = await screen.findByRole('button', { name: /Revenir à la configuration précédente/ });
    await user.click(rollbackButton);
    expect(useThemeStore.getState().themeId).toBe('neutral-gray');
  });

  it('affiche les erreurs d’un fichier invalide sans rien appliquer', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/presets';
    render(<App />);
    await screen.findByRole('heading', { name: 'Presets & configurations' });
    fireEvent.change(screen.getByLabelText('Ou coller le JSON du preset'), {
      target: { value: '{"format":"autre","version":1}' },
    });
    await user.click(screen.getByRole('button', { name: /Analyser le preset/ }));
    expect(await screen.findByText(/Format inconnu/)).toBeInTheDocument();
    expect(screen.queryByTestId('preset-preview')).not.toBeInTheDocument();
    expect(useThemeStore.getState().themeId).toBe('neutral-gray');
  });
});
