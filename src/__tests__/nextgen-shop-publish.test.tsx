import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { useWidgetStore } from '@/launcher/widgets/store';
import { shortcutApp } from '@/launcher/widgets/catalog';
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
import { useMobileStore, mobileShortcut } from '@/launcher/mobile/mobileStore';
import { usePresetStore } from '@/launcher/presets/store';
import { useCustomizerStore } from '@/launcher/customizer/store';
import { useProfileStore } from '@/launcher/profiles/store';
import { builtinProfiles } from '@/launcher/profiles/types';
import { listPresetSections } from '@/launcher/presets/registry';
import '@/launcher/presets/builtinSections';
import '@/launcher/profiles/shopInstaller';
import { useShopStore } from '@/launcher/shop/store';
import { validateShopPayload } from '@/launcher/shop/validation';
import { buildShopPayloadDraft } from '@/launcher/shop/ShopPublishDialog';
import { SHOP_CATEGORIES, SHOP_STORAGE_KEY } from '@/launcher/shop/types';
import type { LocalProfile } from '@/launcher/types';

const player: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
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

function themeInput() {
  return {
    kind: 'themes' as const,
    name: 'Nébuleuse',
    description: 'Bleu nuit et vert menthe.',
    version: '1.0.0',
    payload: {
      theme: { name: 'Nébuleuse', description: 'Bleu nuit', author: 'Buffy', style: THEME_STYLE },
    },
  };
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
  useProfileStore.setState({ profiles: builtinProfiles(), activeProfileId: 'custom' });
  resetThemeDom();
  resetShop();
});

describe('publication de bout en bout dans la boutique', () => {
  it('produit un brouillon réel valide pour chacune des 9 catégories', () => {
    for (const category of SHOP_CATEGORIES) {
      const draft = buildShopPayloadDraft(category.id);
      const checked = validateShopPayload(category.id, draft);
      expect(checked.ok, `${category.id} : ${checked.error ?? ''}`).toBe(true);
    }
  });

  it('conserve le statut de modération et les signalements lors d’une mise à jour par l’auteur', () => {
    const store = useShopStore.getState();
    const created = store.publish(themeInput(), { pseudo: 'Buffy' });
    expect(created.ok).toBe(true);
    const id = created.id!;

    // Deux signalements distincts placent la publication en attente.
    expect(store.reportListing(id, 'Buffy', 'Contraste douteux').ok).toBe(true);
    expect(store.reportListing(id, 'Alice', 'Contenu trompeur').ok).toBe(true);
    let listing = useShopStore.getState().listings.find((entry) => entry.id === id)!;
    expect(listing.status).toBe('pending');
    expect(useShopStore.getState().reports[id]).toHaveLength(2);
    const pendingReason = listing.moderationReason;

    // L'auteur met à jour son contenu : impossible de repasser en « published » ou d'effacer les signalements.
    const republished = useShopStore.getState().publish(
      themeInput(),
      { pseudo: 'Buffy' },
    );
    expect(republished.ok).toBe(true);
    expect(republished.updated).toBe(true);
    expect(republished.id).toBe(id);
    listing = useShopStore.getState().listings.find((entry) => entry.id === id)!;
    expect(listing.status).toBe('pending');
    expect(listing.moderationReason).toBe(pendingReason);
    expect(useShopStore.getState().reports[id]).toHaveLength(2);

    // Rejetée puis masquée par un admin : la republication ne lève pas la sanction.
    expect(useShopStore.getState().moderate(id, 'rejected', true, 'Contenu non conforme')).toBe(true);
    expect(useShopStore.getState().publish(themeInput(), { pseudo: 'Buffy' }).ok).toBe(true);
    listing = useShopStore.getState().listings.find((entry) => entry.id === id)!;
    expect(listing.status).toBe('rejected');
    expect(listing.moderationReason).toBe('Contenu non conforme');

    expect(useShopStore.getState().moderate(id, 'hidden', true, 'Masquée')).toBe(true);
    expect(useShopStore.getState().publish(themeInput(), { pseudo: 'Buffy' }).ok).toBe(true);
    listing = useShopStore.getState().listings.find((entry) => entry.id === id)!;
    expect(listing.status).toBe('hidden');

    // Une publication saine reste publiée lors d'une mise à jour normale.
    const healthy = useShopStore.getState().publish(
      { ...themeInput(), name: 'Saine' },
      { pseudo: 'Buffy' },
    );
    expect(healthy.ok).toBe(true);
    expect(useShopStore.getState().publish({ ...themeInput(), name: 'Saine' }, { pseudo: 'Buffy' }).ok).toBe(true);
    expect(
      useShopStore.getState().listings.find((entry) => entry.id === healthy.id)?.status,
    ).toBe('published');
    expect(window.localStorage.getItem(SHOP_STORAGE_KEY)).toContain('Nébuleuse');
  });

  it('publie une création depuis la boutique avec le contenu réel de la catégorie choisie', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/shop';
    render(<App />);
    await screen.findByRole('heading', { name: 'Boutique de personnalisation' });

    await user.click(screen.getByRole('button', { name: 'Publier une création' }));
    const dialog = screen.getByRole('dialog', { name: 'Publier dans la boutique' });
    const select = within(dialog).getByLabelText('Catégorie de la publication');
    expect(select).toHaveValue('themes');

    fireEvent.change(select, { target: { value: 'icon-packs' } });
    expect(select).toHaveValue('icon-packs');
    const payloadField = within(dialog).getByLabelText('Contenu JSON de la publication');
    expect((payloadField as HTMLTextAreaElement).value).toContain('"iconStyle"');

    // JSON invalide : erreur explicite, rien n'est publié.
    fireEvent.change(payloadField, { target: { value: '{' } });
    await user.type(within(dialog).getByLabelText('Nom de la publication'), 'Icônes fines');
    await user.click(within(dialog).getByRole('button', { name: 'Publier' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('invalide');
    expect(useShopStore.getState().listings).toHaveLength(0);

    fireEvent.change(payloadField, {
      target: { value: JSON.stringify({ iconStyle: 'line' }, null, 2) },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Publier' }));
    await waitFor(() => expect(useShopStore.getState().listings).toHaveLength(1));
    const listing = useShopStore.getState().listings[0];
    expect(listing).toMatchObject({
      kind: 'icon-packs',
      name: 'Icônes fines',
      version: '1.0.0',
      status: 'published',
      price: 0,
    });
    expect(
      await screen.findByRole('heading', { name: 'Icônes fines' }),
    ).toBeInTheDocument();
  });

  it('publie un preset depuis Presets & configurations puis le retrouve dans la boutique', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/presets';
    render(<App />);
    await screen.findByRole('heading', { name: 'Presets & configurations' });
    fireEvent.change(screen.getByLabelText('Nom du preset'), { target: { value: 'Mon preset réel' } });
    await user.click(screen.getByRole('button', { name: 'Publier dans la boutique' }));

    const dialog = screen.getByRole('dialog', { name: 'Publier dans la boutique' });
    expect(within(dialog).getByLabelText('Catégorie de la publication')).toHaveValue('presets');
    expect(within(dialog).getByLabelText('Nom de la publication')).toHaveValue('Mon preset réel');
    await user.click(within(dialog).getByRole('button', { name: 'Publier' }));

    await waitFor(() => expect(useShopStore.getState().listings).toHaveLength(1));
    const listing = useShopStore.getState().listings[0];
    expect(listing.kind).toBe('presets');
    expect(listing.name).toBe('Mon preset réel');
    expect(listing.status).toBe('published');
    expect(screen.queryByRole('dialog', { name: 'Publier dans la boutique' })).not.toBeInTheDocument();
  });

  it('publie un widget installé depuis Widgets puis exige le consentement pour l’installer depuis la boutique', async () => {
    const user = userEvent.setup();
    expect(useWidgetStore.getState().installCommunityWidget(WIDGET_MANIFEST).ok).toBe(true);
    window.location.hash = '#/widgets';
    render(<App />);
    await screen.findByRole('heading', { name: 'Widgets & menus contextuels' });

    await user.click(screen.getByRole('button', { name: 'Publier Compteur test dans la boutique' }));
    const publishDialog = screen.getByRole('dialog', { name: 'Publier dans la boutique' });
    expect(within(publishDialog).getByLabelText('Catégorie de la publication')).toHaveValue('widgets');
    await user.click(within(publishDialog).getByRole('button', { name: 'Publier' }));
    await waitFor(() => expect(useShopStore.getState().listings).toHaveLength(1));
    const listing = useShopStore.getState().listings[0];
    expect(listing.kind).toBe('widgets');
    expect(listing.payload.widget).toMatchObject({ id: 'compteur-test', permissions: ['time:read'] });

    // Côté boutique, l'installation rapide ouvre l'aperçu et demande l'accord explicite.
    window.location.hash = '#/shop';
    await screen.findByRole('heading', { name: 'Boutique de personnalisation' });
    const listings = useShopStore.getState().listings;
    expect(listings).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Installer Compteur test' }));
    const preview = await screen.findByRole('dialog', { name: 'Aperçu de Compteur test' });
    expect(within(preview).getByText('Widget communautaire isolé')).toBeInTheDocument();
    const installButton = within(preview).getByRole('button', { name: /Installer$/ });
    expect(installButton).toBeDisabled();
    // Rien n'a été installé tant que la case n'est pas cochée.
    expect(
      useShopStore.getState().installations.Buffy ?? [],
    ).toHaveLength(0);

    const consent = within(preview).getByRole('checkbox', { name: /J’ai lu les permissions/ });
    await user.click(consent);
    expect(installButton).toBeEnabled();
    await user.click(installButton);
    await waitFor(() => expect(useShopStore.getState().installations.Buffy).toHaveLength(1));
    expect(useWidgetStore.getState().community.some((entry) => entry.id === 'compteur-test')).toBe(true);
  });

  it('publie puis installe un profil d’usage depuis la page Profils', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/profiles';
    render(<App />);
    await screen.findByRole('heading', { name: 'Profils d’usage' });

    await user.click(
      screen.getByRole('button', { name: 'Publier le profil Personnalisé dans la boutique' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Publier dans la boutique' });
    expect(within(dialog).getByLabelText('Catégorie de la publication')).toHaveValue('work-profiles');
    await user.click(within(dialog).getByRole('button', { name: 'Publier' }));

    await waitFor(() => expect(useShopStore.getState().listings).toHaveLength(1));
    const listing = useShopStore.getState().listings[0];
    expect(listing.kind).toBe('work-profiles');
    expect(listing.name).toBe('Personnalisé');
    expect(listing.status).toBe('published');

    // L'installateur réel importe le profil et l'active sans redémarrage.
    const before = useProfileStore.getState().profiles.length;
    const installed = useShopStore.getState().installListing(listing.id, 'Buffy');
    expect(installed.ok, installed.error).toBe(true);
    expect(useProfileStore.getState().profiles.length).toBe(before + 1);
  });
});

describe('cohérence des identifiants et tailles minimales', () => {
  it('les profils intégrés n’utilisent que des applications et raccourcis mobiles valides', () => {
    for (const profile of builtinProfiles()) {
      for (const id of profile.favoriteApps) {
        expect(shortcutApp(id), `${profile.id} favoriteApps ${id}`).toBeTruthy();
      }
      for (const shortcut of profile.mobileShortcuts) {
        expect(mobileShortcut(shortcut), `${profile.id} mobile ${shortcut}`).toBeTruthy();
      }
      for (const instance of profile.widgets) {
        if (instance.type !== 'shortcuts') continue;
        const apps = Array.isArray(instance.config.apps) ? (instance.config.apps as string[]) : [];
        for (const id of apps) {
          expect(shortcutApp(id), `${profile.id} widget shortcuts ${id}`).toBeTruthy();
        }
      }
    }
  });

  it('un preset ne peut pas réduire un widget sous sa taille minimale', () => {
    const section = listPresetSections().find((entry) => entry.id === 'widgets');
    expect(section).toBeTruthy();
    section!.apply({
      instances: [
        { id: 'widget-calendar', type: 'calendar', w: 1, h: 1, config: {} },
        { id: 'widget-clock', type: 'clock', w: 1, h: 1, config: {} },
      ],
    });
    const instances = useWidgetStore.getState().instances;
    const calendar = instances.find((entry) => entry.id === 'widget-calendar')!;
    expect(calendar).toMatchObject({ w: 2, h: 2 });
    const clock = instances.find((entry) => entry.id === 'widget-clock')!;
    expect(clock).toMatchObject({ w: 1, h: 1 });
  });
});
