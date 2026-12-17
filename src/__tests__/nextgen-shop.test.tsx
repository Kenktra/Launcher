import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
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
import { clearThemeExtras, useOwnThemeStore } from '@/launcher/themes/store';
import { defaultThemeStyle, type CustomThemeStyle } from '@/launcher/themes/types';
import { useMobileStore } from '@/launcher/mobile/mobileStore';
import { buildPreset } from '@/launcher/presets/schema';
import { usePresetStore } from '@/launcher/presets/store';
import { useCustomizerStore } from '@/launcher/customizer/store';
import {
  SHOP_CATEGORIES,
  SHOP_STORAGE_KEY,
  ratingSummary,
  type ShopListing,
} from '@/launcher/shop/types';
import { useShopStore, applyShopPacksToDom } from '@/launcher/shop/store';
import { hasShopInstaller } from '@/launcher/shop/installers';
import type { LocalProfile } from '@/launcher/types';

const player: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
};
const admin: LocalProfile = {
  pseudo: 'superadmin',
  displayName: 'Super administrateur',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'super-admin',
};

const THEME_STYLE: CustomThemeStyle = {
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
  document.documentElement.removeAttribute('data-theme-icons');
  document.documentElement.removeAttribute('data-theme-animation');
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

function resetShop() {
  useShopStore.setState({
    listings: [],
    favorites: {},
    ratings: {},
    reports: {},
    installations: {},
    activeIconPack: null,
    activeAnimationPack: null,
  });
}

function themeInput(overrides: Record<string, unknown> = {}) {
  return {
    kind: 'themes' as const,
    name: 'Nébuleuse',
    description: 'Bleu nuit et vert menthe.',
    version: '1.0.0',
    payload: {
      theme: { name: 'Nébuleuse', description: 'Bleu nuit', author: 'Buffy', style: THEME_STYLE },
    },
    ...overrides,
  };
}

const WIDGET_MANIFEST = {
  format: 'onyx.widget',
  version: 1,
  id: 'compteur-test',
  name: 'Compteur test',
  author: 'Buffy',
  description: 'Affiche un compteur.',
  versionTag: '1.0.0',
  permissions: ['time:read'],
  source: "const node = document.createElement('p'); node.textContent = 'ok'; document.body.appendChild(node);",
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
  resetLocalCommunityStorage();
  useCommunityStore.getState().reset();
  useLauncherStore.setState({
    ready: true,
    loading: false,
    profile: player,
    accounts: [player],
    locked: false,
    games: [],
    scanGames: [],
    scanProgress: null,
    scanSummary: null,
    scanning: false,
    error: null,
  });
  useWidgetStore.setState({
    instances: [
      { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
    ],
    community: [],
  });
  useNotificationsStore.setState({ activeAccount: 'local', items: [], pinned: [], prefsByAccount: {} });
  useToastStore.setState({ toasts: [] });
  usePresetStore.setState({ backup: null, lastAppliedAt: null });
  useOwnThemeStore.setState({ themes: [], activeThemeId: null });
  useMobileStore.setState({ shortcuts: ['library', 'catalog', 'downloads', 'scanner'], hapticOnTap: true });
  useCustomizerStore.setState({ activeAccount: 'device', accounts: {}, editing: false, draft: null });
  resetThemeDom();
  resetShop();
});

describe('publications et validation de la boutique', () => {
  it('valide les contenus, publie et met à jour sans fausse donnée', () => {
    const store = useShopStore.getState();
    expect(SHOP_CATEGORIES.map((entry) => entry.id)).toEqual([
      'themes',
      'presets',
      'widgets',
      'backgrounds',
      'icon-packs',
      'animations',
      'mobile',
      'work-profiles',
      'community-packs',
    ]);
    expect(store.listings).toHaveLength(0);

    // Refus explicites.
    expect(store.publish(themeInput({ name: '  ' }), { pseudo: 'Buffy' }).ok).toBe(false);
    expect(store.publish(themeInput({ version: 'v1' }), { pseudo: 'Buffy' }).ok).toBe(false);
    expect(
      store.publish(
        themeInput({ kind: 'backgrounds' as never, payload: { id: 'fond-inconnu' } }),
        { pseudo: 'Buffy' },
      ).ok,
    ).toBe(false);
    const badTheme = store.publish(
      themeInput({
        payload: {
          theme: {
            name: 'Illisible',
            author: 'Buffy',
            style: { ...THEME_STYLE, canvas: '#111111', textPrimary: '#121212' },
          },
        },
      }),
      { pseudo: 'Buffy' },
    );
    expect(badTheme.ok).toBe(false);
    expect(badTheme.error).toContain('Contraste insuffisant');

    const created = store.publish(themeInput(), { pseudo: 'Buffy' });
    expect(created.ok).toBe(true);
    expect(created.updated).toBe(false);
    expect(useShopStore.getState().listings).toHaveLength(1);
    const listing = useShopStore.getState().listings[0];
    expect(listing).toMatchObject({
      kind: 'themes',
      category: 'themes',
      name: 'Nébuleuse',
      author: 'Buffy',
      version: '1.0.0',
      status: 'published',
      price: 0,
      dependencies: [],
      compatibility: { minLauncher: '1.8.0', platforms: ['desktop', 'mobile'] },
    });
    expect(listing.images).toHaveLength(1);
    expect(listing.images[0].startsWith('data:image/svg+xml')).toBe(true);
    expect(window.localStorage.getItem(SHOP_STORAGE_KEY)).toContain('Nébuleuse');

    const updated = store.publish(
      themeInput({ version: '1.1.0', description: 'Mise à jour', dependencies: ['onyx-base'] }),
      { pseudo: 'Buffy' },
    );
    expect(updated.ok).toBe(true);
    expect(updated.updated).toBe(true);
    expect(updated.id).toBe(created.id);
    expect(useShopStore.getState().listings).toHaveLength(1);
    expect(useShopStore.getState().listings[0].version).toBe('1.1.0');
    expect(useShopStore.getState().listings[0].description).toBe('Mise à jour');
    expect(useShopStore.getState().listings[0].dependencies).toEqual(['onyx-base']);

    // Toutes les catégories réelles sont publiable avec un contenu valide.
    const preset = buildPreset({
      name: 'Pack sombre',
      author: 'Buffy',
      payload: { theme: { themeId: 'neutral-gray', customization: DEFAULT_UI_CUSTOMIZATION } },
    });
    const validInputs = [
      { kind: 'presets', payload: { preset } },
      { kind: 'widgets', payload: { widget: WIDGET_MANIFEST } },
      { kind: 'backgrounds', payload: { id: 'aurora', pages: ['home', 'library'] } },
      { kind: 'icon-packs', payload: { iconStyle: 'bold' } },
      { kind: 'animations', payload: { level: 'subtle' } },
      { kind: 'mobile', payload: { shortcuts: ['library', 'friends', 'inconnu'] } },
      { kind: 'work-profiles', payload: { profile: { name: 'Travail' } } },
      {
        kind: 'community-packs',
        payload: {
          items: [
            { kind: 'backgrounds', payload: { id: 'grid', pages: ['home'] } },
            { kind: 'animations', payload: { level: 'none' } },
          ],
        },
      },
    ] as const;
    for (const [index, input] of validInputs.entries()) {
      const result = store.publish(
        {
          kind: input.kind,
          name: `Création ${index + 1}`,
          description: 'Contenu réel',
          version: '1.0.0',
          payload: input.payload as Record<string, unknown>,
        },
        { pseudo: 'Buffy' },
      );
      expect(result.ok, `${input.kind}: ${result.error}`).toBe(true);
    }
    // Les raccourcis invalides sont filtrés à la validation.
    const mobileListing = useShopStore
      .getState()
      .listings.find((entry) => entry.kind === 'mobile')!;
    expect(mobileListing.payload.shortcuts).toEqual(['library', 'friends']);
    expect(useShopStore.getState().listings).toHaveLength(9);

    // Refus des cas invalides par catégorie.
    expect(store.publish({ kind: 'backgrounds', name: 'DedSec', description: '', version: '1.0.0', payload: { id: 'dedsec' } }, { pseudo: 'Buffy' }).ok).toBe(false);
    expect(store.publish({ kind: 'icon-packs', name: 'X', description: '', version: '1.0.0', payload: { iconStyle: 'fluo' } }, { pseudo: 'Buffy' }).ok).toBe(false);
    expect(store.publish({ kind: 'mobile', name: 'X', description: '', version: '1.0.0', payload: { shortcuts: ['inconnu'] } }, { pseudo: 'Buffy' }).ok).toBe(false);
    expect(store.publish({ kind: 'community-packs', name: 'X', description: '', version: '1.0.0', payload: { items: [] } }, { pseudo: 'Buffy' }).ok).toBe(false);
    expect(store.publish({ kind: 'work-profiles', name: 'X', description: '', version: '1.0.0', payload: { profile: {} } }, { pseudo: 'Buffy' }).ok).toBe(false);
    const unsafePayload = JSON.parse(
      '{"__proto__":{"pollue":true},"theme":{"name":"X","author":"Buffy","style":{"accent":"#3CE6B0"}}}',
    ) as Record<string, unknown>;
    expect(store.publish({ kind: 'themes', name: 'X', description: '', version: '1.0.0', payload: unsafePayload }, { pseudo: 'Buffy' }).ok).toBe(false);
  });

  it('installe réellement thèmes, presets, widgets, fonds, packs, animations et raccourcis mobiles', () => {
    const store = useShopStore.getState();
    const publish = (input: Parameters<typeof store.publish>[0]) => {
      const result = store.publish(input, { pseudo: 'Buffy' });
      expect(result.ok, result.error).toBe(true);
      return result.id!;
    };
    const install = (id: string) => store.installListing(id, 'Buffy');

    // Thème : créé, appliqué et mis à jour sans doublon à la réinstallation.
    const themeId = publish(themeInput());
    const themeInstall = install(themeId);
    expect(themeInstall.ok, themeInstall.error).toBe(true);
    expect(useOwnThemeStore.getState().themes).toHaveLength(1);
    const own = useOwnThemeStore.getState().themes[0];
    expect(own.name).toBe('Nébuleuse');
    expect(own.style.accent).toBe('#3CE6B0');
    expect(useOwnThemeStore.getState().activeThemeId).toBe(own.id);
    expect(useThemeStore.getState().themeId).toBe(`onyx-${own.id}`);
    expect(useShopStore.getState().installations.Buffy).toHaveLength(1);
    expect(install(themeId).ok).toBe(true);
    expect(useOwnThemeStore.getState().themes).toHaveLength(1);

    // Preset : appliqué via le moteur de preset avec sauvegarde de secours.
    resetThemeDom();
    useOwnThemeStore.setState({ themes: [], activeThemeId: null });
    const preset = buildPreset({
      name: 'Accueil étoilé',
      author: 'Buffy',
      payload: {
        theme: {
          themeId: 'neutral-gray',
          customization: { ...DEFAULT_UI_CUSTOMIZATION, backgrounds: { home: 'stars' } },
        },
      },
    });
    const presetId = publish({ kind: 'presets', name: 'Accueil étoilé', description: 'Fond étoilé', version: '1.0.0', payload: { preset } });
    const presetInstall = install(presetId);
    expect(presetInstall.ok, presetInstall.error).toBe(true);
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('stars');
    expect(usePresetStore.getState().backup).not.toBeNull();
    expect(presetInstall.message).toContain('Retour arrière');

    // Widget communautaire : installé et ajouté à l'accueil.
    const widgetId = publish({ kind: 'widgets', name: 'Compteur test', description: 'Widget', version: '1.0.0', payload: { widget: WIDGET_MANIFEST } });
    const widgetInstall = install(widgetId);
    expect(widgetInstall.ok, widgetInstall.error).toBe(true);
    expect(useWidgetStore.getState().community.map((entry) => entry.id)).toEqual(['compteur-test']);
    expect(useWidgetStore.getState().instances.some((entry) => entry.type === 'community:compteur-test')).toBe(true);

    // Fonds : appliqué aux pages choisies.
    const bgId = publish({ kind: 'backgrounds', name: 'Aurore', description: 'Fond', version: '1.0.0', payload: { id: 'aurora', pages: ['home', 'library'] } });
    const bgInstall = install(bgId);
    expect(bgInstall.ok, bgInstall.error).toBe(true);
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('aurora');
    expect(useThemeStore.getState().customization.backgrounds?.library).toBe('aurora');

    // Pack d'icônes et animations : attributs racine + référence persistée.
    const iconId = publish({ kind: 'icon-packs', name: 'Icônes marquées', description: 'Pack', version: '1.0.0', payload: { iconStyle: 'bold' } });
    expect(install(iconId).ok).toBe(true);
    expect(document.documentElement.getAttribute('data-theme-icons')).toBe('bold');
    expect(useShopStore.getState().activeIconPack).toEqual({ listingId: iconId, iconStyle: 'bold' });

    const animId = publish({ kind: 'animations', name: 'Animations discrètes', description: 'Pack', version: '1.0.0', payload: { level: 'subtle' } });
    expect(install(animId).ok).toBe(true);
    expect(document.documentElement.getAttribute('data-theme-animation')).toBe('subtle');
    expect(useShopStore.getState().activeAnimationPack).toEqual({ listingId: animId, level: 'subtle' });

    // Les packs sont réappliqués au démarrage si aucun thème personnel n'est actif.
    document.documentElement.removeAttribute('data-theme-icons');
    document.documentElement.removeAttribute('data-theme-animation');
    applyShopPacksToDom();
    expect(document.documentElement.getAttribute('data-theme-icons')).toBe('bold');
    expect(document.documentElement.getAttribute('data-theme-animation')).toBe('subtle');

    // Mobile : raccourcis remplacés.
    const mobileId = publish({ kind: 'mobile', name: 'Raccourcis essentiels', description: 'Mobile', version: '1.0.0', payload: { shortcuts: ['library', 'friends'] } });
    expect(install(mobileId).ok).toBe(true);
    expect(useMobileStore.getState().shortcuts).toEqual(['library', 'friends']);

    // Pack communautaire : installe réellement ses éléments.
    const packId = publish({
      kind: 'community-packs',
      name: 'Pack nuit',
      description: 'Deux éléments',
      version: '1.0.0',
      payload: {
        items: [
          { kind: 'backgrounds', payload: { id: 'grid', pages: ['home'] } },
          { kind: 'animations', payload: { level: 'none' } },
        ],
      },
    });
    const packInstall = install(packId);
    expect(packInstall.ok, packInstall.error).toBe(true);
    expect(useThemeStore.getState().customization.backgrounds?.home).toBe('grid');
    expect(document.documentElement.getAttribute('data-theme-animation')).toBe('none');
    expect(packInstall.message).toContain('2 éléments');

    // Profil de travail : refusé proprement tant qu'aucun installateur n'est enregistré.
    if (!hasShopInstaller('work-profiles')) {
      const profileId = publish({ kind: 'work-profiles', name: 'Travail', description: 'Profil', version: '1.0.0', payload: { profile: { name: 'Travail' } } });
      const profileInstall = install(profileId);
      expect(profileInstall.ok).toBe(false);
      expect(profileInstall.error).toContain('Aucun installateur');
    }

    // Installation inconnue.
    expect(store.installListing('shop-inconnu', 'Buffy').ok).toBe(false);
  });

  it('gère favoris, notes, signalements par compte et modération réservée au Super Admin', () => {
    const store = useShopStore.getState();
    const id = store.publish(themeInput(), { pseudo: 'Buffy' }).id!;
    expect(store.toggleFavorite(id, 'Buffy')).toBe(true);
    expect(store.isFavorite(id, 'Buffy')).toBe(true);
    expect(store.isFavorite(id, 'Ami')).toBe(false);
    expect(store.toggleFavorite(id, 'Ami')).toBe(true);
    expect(store.isFavorite(id, 'Buffy')).toBe(true);
    expect(store.toggleFavorite(id, 'Buffy')).toBe(false);
    expect(store.isFavorite(id, 'Buffy')).toBe(false);

    expect(store.rateListing(id, 'Buffy', 0)).toBe(false);
    expect(store.rateListing(id, 'Buffy', 6)).toBe(false);
    expect(store.rateListing(id, 'Buffy', 4, 'Sympa')).toBe(true);
    expect(ratingSummary(useShopStore.getState().ratings[id])).toEqual({ count: 1, average: 4 });
    expect(store.rateListing(id, 'Buffy', 5)).toBe(true);
    expect(store.rateListing(id, 'Ami', 2)).toBe(true);
    expect(ratingSummary(useShopStore.getState().ratings[id])).toEqual({ count: 2, average: 3.5 });
    expect(useShopStore.getState().ratings[id].Buffy.comment).toBe('');

    expect(store.reportListing(id, 'Buffy', '   ').ok).toBe(false);
    expect(store.reportListing(id, 'Buffy', 'Contenu trompeur')).toEqual({ ok: true });
    expect(store.reportListing(id, 'Buffy', 'Encore').error).toContain('déjà signalé');
    expect(useShopStore.getState().listings[0].status).toBe('published');
    expect(store.reportListing(id, 'Ami', 'Illisible').ok).toBe(true);
    expect(useShopStore.getState().listings[0].status).toBe('pending');
    expect(useShopStore.getState().listings[0].moderationReason).toContain('Signalements');

    // Une publication en attente est bloquée à l'installation.
    const blocked = store.installListing(id, 'Buffy');
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('attente de modération');

    // Modération : réservée au Super Admin local.
    expect(store.moderate(id, 'published', false)).toBe(false);
    expect(store.moderate(id, 'rejected', true, 'Test')).toBe(true);
    expect(useShopStore.getState().listings[0].status).toBe('rejected');
    expect(store.installListing(id, 'Buffy').error).toContain('retirée');
    expect(store.moderate(id, 'published', true)).toBe(true);
    expect(useShopStore.getState().listings[0].status).toBe('published');
    expect(useShopStore.getState().reports[id]).toBeUndefined();
    expect(store.installListing(id, 'Buffy').ok).toBe(true);

    // Suppression : auteur ou admin uniquement.
    expect(store.removeListing(id, { pseudo: 'Ami' })).toBe(false);
    expect(store.removeListing(id, { pseudo: 'Buffy' })).toBe(true);
    expect(useShopStore.getState().listings).toHaveLength(0);
    expect(store.installListing(id, 'Buffy').ok).toBe(false);
  });
});

describe('boutique dans l’interface', () => {
  it('affiche une boutique réellement vide et la navigation dédiée', async () => {
    window.location.hash = '#/shop';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Boutique de personnalisation' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Boutique vide' })).toHaveTextContent('La boutique est vide pour l’instant');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getByText(/Tout est gratuit/)).toBeInTheDocument();
    const shopLink = screen.getAllByRole('link', { name: 'Boutique' })[0];
    expect(shopLink.getAttribute('href')).toContain('/shop');
  });

  it('publie le thème courant depuis l’éditeur vers la boutique locale', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/themes';
    render(<App />);
    await screen.findByRole('heading', { name: 'Éditeur de thèmes' });
    await user.clear(screen.getByLabelText('Nom du thème'));
    await user.type(screen.getByLabelText('Nom du thème'), 'Nébuleuse Boutique');
    fireEvent.change(screen.getByLabelText('Accent principal'), { target: { value: '#3ce6b0' } });
    await user.click(screen.getByRole('button', { name: /Publier dans la boutique/ }));

    expect(await screen.findByText('Thème publié dans la boutique')).toBeInTheDocument();
    expect(useShopStore.getState().listings).toHaveLength(1);
    const listing = useShopStore.getState().listings[0];
    expect(listing.name).toBe('Nébuleuse Boutique');
    expect(listing.author).toBe('Buffy');
    expect(listing.kind).toBe('themes');
    expect(listing.payload).toMatchObject({ theme: { name: 'Nébuleuse Boutique' } });
    expect(useOwnThemeStore.getState().themes).toHaveLength(1);

    // Une seconde publication met à jour la même fiche sans doublon.
    fireEvent.change(screen.getByLabelText('Description du thème'), { target: { value: 'Version publiée' } });
    await user.click(screen.getByRole('button', { name: /Publier dans la boutique/ }));
    expect(await screen.findByText('Publication mise à jour dans la boutique')).toBeInTheDocument();
    expect(useShopStore.getState().listings).toHaveLength(1);
    expect(useShopStore.getState().listings[0].description).toBe('Version publiée');
  });

  it('filtre, prévisualise, installe, note, met en favori et signale une publication', async () => {
    const user = userEvent.setup();
    const themeId = useShopStore.getState().publish(themeInput(), { pseudo: 'Buffy' }).id!;
    useShopStore.getState().publish(
      themeInput({
        kind: 'backgrounds',
        name: 'Aurore polaire',
        description: 'Fond animé',
        payload: { id: 'aurora', pages: ['home', 'library'] },
      }),
      { pseudo: 'AutreAuteur' },
    );
    const preset = buildPreset({
      name: 'Preset incomplet',
      author: 'Buffy',
      payload: { theme: { themeId: 'theme-absent', customization: DEFAULT_UI_CUSTOMIZATION } },
    });
    const presetId = useShopStore
      .getState()
      .publish(
        { kind: 'presets', name: 'Preset incomplet', description: 'Test composants', version: '1.0.0', payload: { preset } },
        { pseudo: 'Buffy' },
      ).id!;

    window.location.hash = '#/shop';
    render(<App />);
    await screen.findByRole('heading', { name: 'Boutique de personnalisation' });
    expect(screen.getByRole('article', { name: 'Nébuleuse' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Aurore polaire' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Preset incomplet' })).toBeInTheDocument();

    // Filtres par catégorie et recherche.
    await user.selectOptions(screen.getByLabelText('Catégorie'), 'backgrounds');
    expect(screen.getByRole('article', { name: 'Aurore polaire' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Nébuleuse' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Catégorie'), 'all');
    await user.type(screen.getByLabelText('Rechercher dans la boutique'), 'polaire');
    expect(screen.getByRole('article', { name: 'Aurore polaire' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Nébuleuse' })).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Rechercher dans la boutique'));

    // Aperçu d'un preset avec composants manquants signalés.
    await user.click(screen.getByRole('button', { name: 'Prévisualiser Preset incomplet' }));
    const presetDialog = screen.getByRole('dialog', { name: 'Aperçu de Preset incomplet' });
    expect(within(presetDialog).getByText('Composants manquants sur ce launcher :')).toBeInTheDocument();
    expect(within(presetDialog).getByText(/Thème de base absent/)).toBeInTheDocument();
    await user.click(within(presetDialog).getByRole('button', { name: 'Fermer l’aperçu' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const card = screen.getByRole('article', { name: 'Nébuleuse' });
    // Favoris.
    await user.click(within(card).getByRole('button', { name: /Ajouter aux favoris/ }));
    expect(useShopStore.getState().favorites.Buffy).toContain(themeId);
    expect(within(card).getByRole('button', { name: /Retirer des favoris/ })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Favoris' }));
    expect(screen.getByRole('article', { name: 'Nébuleuse' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Aurore polaire' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Explorer' }));

    // Notes.
    await user.click(within(card).getByRole('button', { name: /Noter 4 étoiles/ }));
    expect(useShopStore.getState().ratings[themeId].Buffy.rating).toBe(4);
    expect(await screen.findByText('Note enregistrée')).toBeInTheDocument();
    expect(screen.getByTestId(`rating-summary-${themeId}`)).toHaveTextContent('4/5 (1)');

    // Aperçu + installation réelle du thème.
    await user.click(within(card).getByRole('button', { name: 'Prévisualiser Nébuleuse' }));
    const themeDialog = screen.getByRole('dialog', { name: 'Aperçu de Nébuleuse' });
    expect(within(themeDialog).getByText(/Accent : #3CE6B0/i)).toBeInTheDocument();
    await user.click(within(themeDialog).getByRole('button', { name: 'Installer' }));
    expect(await screen.findByText('Personnalisation installée')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(useOwnThemeStore.getState().themes.map((theme) => theme.name)).toEqual(['Nébuleuse']);
    expect(useOwnThemeStore.getState().activeThemeId).toBeTruthy();
    expect(useThemeStore.getState().activeTheme.name).toBe('Nébuleuse');

    // Signalement (premier signalement : la fiche reste publiée).
    await user.click(within(card).getByRole('button', { name: 'Signaler Nébuleuse' }));
    const reportDialog = screen.getByRole('dialog', { name: 'Signaler la publication' });
    await user.click(within(reportDialog).getByRole('button', { name: /Envoyer le signalement/ }));
    expect(within(reportDialog).getByRole('alert')).toHaveTextContent('Indique le motif');
    fireEvent.change(within(reportDialog).getByLabelText('Motif du signalement'), {
      target: { value: 'Description trompeuse' },
    });
    await user.click(within(reportDialog).getByRole('button', { name: /Envoyer le signalement/ }));
    expect(await screen.findByText('Signalement envoyé')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(useShopStore.getState().reports[themeId]).toHaveLength(1);
    expect(useShopStore.getState().listings.find((entry) => entry.id === themeId)?.status).toBe('published');

    // Un second compte signale : la fiche passe en attente, quitte Explorer et
    // n'est plus installable ; l'auteur la retrouve dans « Mes publications ».
    useShopStore.getState().reportListing(themeId, 'Ami', 'Copie suspecte');
    expect(useShopStore.getState().listings.find((entry) => entry.id === themeId)?.status).toBe(
      'pending',
    );
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Nébuleuse' })).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: 'Mes publications' }));
    const pendingCard = screen.getByRole('article', { name: 'Nébuleuse' });
    expect(pendingCard).toHaveTextContent('En attente de modération');
    expect(
      within(pendingCard).queryByRole('button', { name: 'Installer Nébuleuse' }),
    ).not.toBeInTheDocument();
    expect(presetId).toBeTruthy();
  });

  it('permet au Super Admin local de modérer les publications signalées', async () => {
    const user = userEvent.setup();
    useLauncherStore.setState({
      profile: admin,
      accounts: [player, admin],
      ready: true,
      loading: false,
      locked: false,
    });
    const id = useShopStore.getState().publish(themeInput(), { pseudo: 'Buffy' }).id!;
    useShopStore.getState().reportListing(id, 'Buffy', 'Contenu illisible');
    useShopStore.getState().reportListing(id, 'Ami', 'Contenu illisible');
    expect(useShopStore.getState().listings[0].status).toBe('pending');

    window.location.hash = '#/shop';
    render(<App />);
    await screen.findByRole('heading', { name: 'Boutique de personnalisation' });
    // Hors modération, la fiche en attente n'est pas proposée dans Explorer.
    expect(screen.queryByRole('article', { name: 'Nébuleuse' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Modération' }));
    const card = screen.getByRole('article', { name: 'Nébuleuse' });
    expect(card).toHaveTextContent('En attente de modération');
    expect(within(card).getByText('2 signalements')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Valider Nébuleuse' }));
    expect(await screen.findByText('Modération mise à jour')).toBeInTheDocument();
    expect(useShopStore.getState().listings[0].status).toBe('published');
    expect(useShopStore.getState().reports[id]).toBeUndefined();

    await user.click(within(card).getByRole('button', { name: 'Rejeter Nébuleuse' }));
    expect(useShopStore.getState().listings[0].status).toBe('rejected');
    expect(card).toHaveTextContent('Rejetée');
    // Une publication rejetée n'est plus installable ni visible dans Explorer.
    await user.click(screen.getByRole('button', { name: 'Explorer' }));
    expect(screen.queryByRole('article', { name: 'Nébuleuse' })).not.toBeInTheDocument();
  });
});

// Vérifie que les types exportés restent utilisables par les autres modules.
export type ShopListingAlias = ShopListing;
