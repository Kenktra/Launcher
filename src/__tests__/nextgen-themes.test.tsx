import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { useWidgetStore } from '@/launcher/widgets/store';
import { useToastStore } from '@/stores/toastStore';
import { useNotificationsStore } from '@/launcher/notifications/store';
import {
  DEFAULT_GLASS_MATERIAL,
  DEFAULT_UI_CUSTOMIZATION,
  LIQUID_GLASS_THEMES,
  LIQUID_GLASS_THEME_LIST,
  useThemeStore,
} from '@/stores/themeStore';
import { contrastRatio, mixHex, rgbaFromHex } from '@/launcher/themes/color';
import { autoFixThemeContrast, checkThemeContrast } from '@/launcher/themes/contrast';
import {
  buildThemeDefinition,
  defaultThemeStyle,
  normalizeOwnTheme,
  normalizeThemeStyle,
  type CustomThemeStyle,
} from '@/launcher/themes/types';
import {
  applyOwnTheme,
  applyThemeStylePreview,
  clearThemeExtras,
  downloadThemeJson,
  restoreSavedThemeDom,
  useOwnThemeStore,
} from '@/launcher/themes/store';
import type { LocalProfile } from '@/launcher/types';

const profile: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
};

const VALID_STYLE: CustomThemeStyle = {
  ...defaultThemeStyle('neutral-gray'),
  accent: '#3CE6B0',
  secondary: '#9AB8FF',
  canvas: '#0B1220',
  surface: '#172033',
  textPrimary: '#F4F7FB',
  textSecondary: '#B6C2D6',
};

function resetThemeDom() {
  clearThemeExtras();
  useThemeStore.setState({
    themeId: 'neutral-gray',
    activeTheme: LIQUID_GLASS_THEMES['neutral-gray'],
    availableThemes: LIQUID_GLASS_THEME_LIST,
    customization: DEFAULT_UI_CUSTOMIZATION,
    hasCustomization: false,
    glassMaterial: DEFAULT_GLASS_MATERIAL,
    customAccentHex: '#D7DBE0',
  });
  useThemeStore.getState().syncCssVariables();
}

beforeEach(() => {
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
  useWidgetStore.setState({
    instances: [{ id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } }],
    community: [],
  });
  useNotificationsStore.setState({ activeAccount: 'local', items: [], pinned: [], prefsByAccount: {} });
  useToastStore.setState({ toasts: [] });
  useOwnThemeStore.setState({ themes: [], activeThemeId: null });
  resetThemeDom();
});

describe('couleurs, contraste et définitions de thème', () => {
  it('calcule les contrastes WCAG et signale les thèmes illisibles', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 1);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
    expect(contrastRatio('nawak', '#000000')).toBeNull();
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(rgbaFromHex('#3CE6B0', 0.5)).toBe('rgba(60, 230, 176, 0.50)');

    const good = checkThemeContrast({ canvas: '#0B1220', textPrimary: '#F4F7FB', textSecondary: '#B6C2D6', accent: '#3CE6B0' });
    expect(good.ok).toBe(true);
    expect(good.issues).toHaveLength(0);

    const bad: CustomThemeStyle = { ...VALID_STYLE, canvas: '#111111', textPrimary: '#222222', textSecondary: '#1A1A1A', accent: '#1C1C1C' };
    const report = checkThemeContrast(bad);
    expect(report.ok).toBe(false);
    expect(report.issues.map((issue) => issue.key)).toEqual(['textPrimary', 'textSecondary', 'accent']);
    expect(report.issues[0].message).toContain('minimum 4.5:1');

    const fixed = autoFixThemeContrast(bad);
    expect(checkThemeContrast(fixed).ok).toBe(true);
    expect(fixed.textPrimary).not.toBe('#222222');
  });

  it('normalise les styles et construit une définition compatible avec le moteur de thèmes', () => {
    const style = normalizeThemeStyle({
      baseThemeId: 'inconnu',
      accent: 'pas une couleur',
      radius: 999,
      blur: -10,
      translucency: 400,
      borderWidth: 9,
      fontFamily: 'alien',
      buttonStyle: 'triangle',
      backgroundId: 'inexistant',
      widgetStyle: 'solid',
    });
    expect(style.baseThemeId).toBe('neutral-gray');
    expect(style.accent).toBe(defaultThemeStyle('neutral-gray').accent);
    expect(style.radius).toBe(28);
    expect(style.blur).toBe(0);
    expect(style.translucency).toBe(95);
    expect(style.borderWidth).toBe(3);
    expect(style.fontFamily).toBe('sans');
    expect(style.buttonStyle).toBe('rounded');
    expect(style.backgroundId).toBe('waves');
    expect(style.widgetStyle).toBe('solid');
    expect(normalizeOwnTheme({ id: '', name: 'x' })).toBeNull();
    expect(normalizeOwnTheme({ id: 'a' })).toBeNull();
    expect(normalizeOwnTheme('x')).toBeNull();

    const def = buildThemeDefinition({ id: 'own-test', name: 'Nébuleuse', description: 'Test', style: { ...VALID_STYLE, fontFamily: 'serif', radius: 18 } });
    expect(def.id).toBe('onyx-own-test');
    expect(def.accentPrimary).toBe('#3CE6B0');
    expect(def.canvas).toBe('#0B1220');
    expect(def.textPrimary).toBe('#F4F7FB');
    expect(def.fontSans).toContain('Georgia');
    expect(def.radiusCard).toBe(18);
    expect(def.previewSwatches).toEqual(['#3CE6B0', '#9AB8FF', '#0B1220']);
    // Couleur de texte sur l'accent toujours lisible.
    expect(contrastRatio(def.accentContrast, def.accentPrimary) ?? 0).toBeGreaterThan(4.5);
  });
});

describe('magasin de thèmes personnels', () => {
  it('enregistre, valide, duplique, applique et supprime des thèmes', () => {
    const store = useOwnThemeStore.getState();
    expect(store.saveTheme({ name: '  ', style: VALID_STYLE }).ok).toBe(false);
    const bad = store.saveTheme({ name: 'Illisible', style: { ...VALID_STYLE, textPrimary: '#101010' } });
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain('Contraste insuffisant');
    expect(useOwnThemeStore.getState().themes).toHaveLength(0);

    const created = store.saveTheme({ name: 'Nébuleuse', description: 'Bleu nuit', author: 'Boss', style: VALID_STYLE });
    expect(created.ok).toBe(true);
    expect(created.id).toBeTruthy();
    expect(useOwnThemeStore.getState().themes).toHaveLength(1);
    expect(window.localStorage.getItem('gl.launcher.themes.v1')).toContain('Nébuleuse');

    // Doublon de nom refusé, mise à jour du même thème acceptée.
    expect(store.saveTheme({ name: 'Nébuleuse', style: VALID_STYLE }).ok).toBe(false);
    const updated = store.saveTheme({ id: created.id, name: 'Nébuleuse', description: 'Version 2', author: 'Boss', style: { ...VALID_STYLE, radius: 22 } });
    expect(updated.ok).toBe(true);
    expect(useOwnThemeStore.getState().themes).toHaveLength(1);
    expect(useOwnThemeStore.getState().themes[0].style.radius).toBe(22);
    expect(useOwnThemeStore.getState().themes[0].description).toBe('Version 2');

    const duplicateId = store.duplicateTheme(created.id!);
    expect(duplicateId).toBeTruthy();
    expect(useOwnThemeStore.getState().themes.map((theme) => theme.name)).toEqual(['Nébuleuse', 'Nébuleuse (copie)']);

    // Application réelle : thème actif, fond animé et attributs DOM.
    expect(useOwnThemeStore.getState().applyTheme(created.id!)).toBe(true);
    expect(useOwnThemeStore.getState().activeThemeId).toBe(created.id);
    expect(useThemeStore.getState().themeId).toBe(`onyx-${created.id}`);
    expect(useThemeStore.getState().activeTheme.name).toBe('Nébuleuse');
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('waves');
    expect(useThemeStore.getState().availableThemes.some((theme) => theme.id === `onyx-${created.id}`)).toBe(true);
    expect(document.documentElement.getAttribute('data-theme-button')).toBe('rounded');
    expect(document.documentElement.getAttribute('data-theme-widget')).toBe('glass');
    expect(document.documentElement.style.getPropertyValue('--radius-card')).toBe('22px');

    // Changer d'avis avec un aperçu puis restaurer le thème enregistré.
    applyThemeStylePreview({ ...VALID_STYLE, canvas: '#201020', radius: 4 });
    expect(document.documentElement.style.getPropertyValue('--radius-card')).toBe('4px');
    restoreSavedThemeDom();
    expect(document.documentElement.style.getPropertyValue('--radius-card')).toBe('22px');

    // Suppression du thème actif : retour au thème neutre, sans attributs résiduels.
    expect(store.deleteTheme(created.id!)).toBe(true);
    expect(useOwnThemeStore.getState().activeThemeId).toBeNull();
    expect(useThemeStore.getState().themeId).toBe('neutral-gray');
    expect(document.documentElement.hasAttribute('data-theme-widget')).toBe(false);
    expect(useOwnThemeStore.getState().themes.map((theme) => theme.id)).toEqual([duplicateId]);
  });

  it('exporte un thème en JSON quand le téléchargement est disponible', () => {
    const theme = { id: 'own-1', name: 'Test', description: '', author: 'Boss', createdAt: '', updatedAt: '', style: VALID_STYLE };
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: undefined });
    expect(downloadThemeJson(theme)).toBe(false);
    const createObjectURL = vi.fn(() => 'blob:theme');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    expect(downloadThemeJson(theme)).toBe(true);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:theme');
    delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
    delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
  });
});

describe('éditeur de thèmes dans l’interface', () => {
  it('affiche un aperçu temps réel, contrôle le contraste et corrige automatiquement', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/themes';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Éditeur de thèmes' })).toBeInTheDocument();
    expect(screen.getByTestId('theme-preview')).toBeInTheDocument();
    const panel = screen.getByTestId('contrast-panel');
    expect(panel).toHaveTextContent('Contraste lisible (WCAG AA)');

    const nameInput = screen.getByLabelText('Nom du thème');
    await user.clear(nameInput);
    await user.type(nameInput, 'Nébuleuse');

    fireEvent.change(screen.getByLabelText('Accent principal'), { target: { value: '#3ce6b0' } });
    await waitFor(() =>
      expect(document.documentElement.style.getPropertyValue('--accent-primary').toLowerCase()).toBe('#3ce6b0'),
    );
    fireEvent.change(screen.getByLabelText('Arrondi des cartes'), { target: { value: '20' } });
    expect(document.documentElement.style.getPropertyValue('--radius-card')).toBe('20px');
    fireEvent.change(screen.getByLabelText('Flou'), { target: { value: '30' } });
    expect(document.documentElement.style.getPropertyValue('--glass-blur')).toBe('30px');
    await user.selectOptions(screen.getByLabelText('Style des widgets'), 'solid');
    expect(document.documentElement.getAttribute('data-theme-widget')).toBe('solid');
    await user.selectOptions(screen.getByLabelText('Typographie'), 'serif');
    expect(document.documentElement.style.getPropertyValue('--font-sans')).toContain('Georgia');
    await user.selectOptions(screen.getByLabelText('Fond animé'), 'aurora');
    expect(screen.getByTestId('theme-preview')).toHaveTextContent('aurora');
    await user.selectOptions(screen.getByLabelText('Style des notifications'), 'minimal');
    expect(document.documentElement.getAttribute('data-theme-notification')).toBe('minimal');

    // Texte trop sombre sur fond sombre : avertissement et blocage.
    fireEvent.change(screen.getByLabelText('Texte principal'), { target: { value: '#101010' } });
    const alertPanel = await screen.findByTestId('contrast-panel');
    expect(alertPanel).toHaveAttribute('role', 'alert');
    expect(within(alertPanel).getByText(/Texte principal sur le fond/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enregistrer et appliquer/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Enregistrer', exact: true })).toBeDisabled();

    await user.click(within(alertPanel).getByRole('button', { name: /Corriger automatiquement/ }));
    await waitFor(() => expect(screen.getByTestId('contrast-panel')).not.toHaveAttribute('role'));
    expect(screen.getByRole('button', { name: /Enregistrer et appliquer/ })).toBeEnabled();
  });

  it('enregistre, applique, duplique, modifie et supprime un thème personnel', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/themes';
    render(<App />);
    await screen.findByRole('heading', { name: 'Éditeur de thèmes' });

    await user.clear(screen.getByLabelText('Nom du thème'));
    await user.type(screen.getByLabelText('Nom du thème'), 'Nébuleuse');
    fireEvent.change(screen.getByLabelText('Accent principal'), { target: { value: '#3ce6b0' } });
    fireEvent.change(screen.getByLabelText('Arrondi des cartes'), { target: { value: '18' } });
    await user.click(screen.getByRole('button', { name: /Enregistrer et appliquer/ }));

    expect(useOwnThemeStore.getState().themes).toHaveLength(1);
    const saved = useOwnThemeStore.getState().themes[0];
    expect(saved.name).toBe('Nébuleuse');
    expect(saved.style.accent).toBe('#3CE6B0');
    expect(saved.style.radius).toBe(18);
    expect(useOwnThemeStore.getState().activeThemeId).toBe(saved.id);
    expect(useThemeStore.getState().themeId).toBe(`onyx-${saved.id}`);
    expect(document.documentElement.getAttribute('data-theme-button')).toBe('rounded');
    expect(await screen.findByText('Thème appliqué')).toBeInTheDocument();

    const list = await screen.findByTestId('own-themes-list');
    expect(within(list).getByText('Nébuleuse')).toBeInTheDocument();

    await user.click(within(list).getByRole('button', { name: 'Dupliquer Nébuleuse' }));
    expect(useOwnThemeStore.getState().themes.map((theme) => theme.name)).toEqual(['Nébuleuse', 'Nébuleuse (copie)']);

    await user.click(within(list).getByRole('button', { name: 'Modifier Nébuleuse (copie)' }));
    await user.clear(screen.getByLabelText('Nom du thème'));
    await user.type(screen.getByLabelText('Nom du thème'), 'Aurore');
    fireEvent.change(screen.getByLabelText('Flou'), { target: { value: '8' } });
    await user.click(screen.getByRole('button', { name: 'Enregistrer', exact: true }));
    expect(useOwnThemeStore.getState().themes.map((theme) => theme.name)).toEqual(['Nébuleuse', 'Aurore']);
    expect(useOwnThemeStore.getState().themes[1].style.blur).toBe(8);
    // Le thème actif reste Nébuleuse tant qu'on n'applique pas Aurore.
    expect(useOwnThemeStore.getState().activeThemeId).toBe(saved.id);

    await user.click(within(list).getByRole('button', { name: 'Appliquer Aurore' }));
    expect(useOwnThemeStore.getState().activeThemeId).toBe(useOwnThemeStore.getState().themes[1].id);
    expect(useThemeStore.getState().activeTheme.name).toBe('Aurore');

    await user.click(within(list).getByRole('button', { name: 'Supprimer Aurore' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Supprimer ce thème ?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer' }));
    expect(useOwnThemeStore.getState().themes.map((theme) => theme.name)).toEqual(['Nébuleuse']);
    expect(useOwnThemeStore.getState().activeThemeId).toBeNull();
    expect(useThemeStore.getState().themeId).toBe('neutral-gray');
    expect(within(screen.getByTestId('own-themes-list')).queryByText('Aurore')).not.toBeInTheDocument();
  });

  it('restaure le thème personnel actif après rechargement du launcher', async () => {
    const id = useOwnThemeStore.getState().saveTheme({ name: 'Nébuleuse', style: VALID_STYLE }).id!;
    useOwnThemeStore.getState().applyTheme(id);
    // Simule un rechargement : le moteur de thèmes revient au thème intégré par défaut.
    resetThemeDom();
    expect(useThemeStore.getState().themeId).toBe('neutral-gray');

    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });
    await waitFor(() => expect(useThemeStore.getState().themeId).toBe(`onyx-${id}`));
    expect(useThemeStore.getState().activeTheme.name).toBe('Nébuleuse');
    expect(document.documentElement.style.getPropertyValue('--radius-card')).toBe(defaultThemeStyle('neutral-gray').radius + 'px');
    expect(document.documentElement.hasAttribute('data-theme-button')).toBe(true);
  });

  it('respecte les styles de thème via les attributs et feuilles de style', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/launcher/themes/themes.css'), 'utf8');
    expect(css).toContain("html[data-theme-button='pill']");
    expect(css).toContain("html[data-theme-button='outline']");
    expect(css).toContain("html[data-theme-widget='solid']");
    expect(css).toContain("html[data-theme-notification='minimal']");
    expect(css).toContain("html[data-theme-icons='bold']");
    expect(css).toContain("html[data-theme-animation='none']");
    expect(applyOwnTheme('inconnu')).toBe(false);
  });
});
