import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { useWidgetStore } from '@/launcher/widgets/store';
import {
  DEFAULT_MOBILE_SHORTCUTS,
  MOBILE_MAX_SHORTCUTS,
  MOBILE_SHORTCUTS,
  useMobileStore,
} from '@/launcher/mobile/mobileStore';
import { capturePresetSections } from '@/launcher/presets/registry';
import '@/launcher/presets/builtinSections';
import type { LocalProfile } from '@/launcher/types';

const profile: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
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
  useMobileStore.setState({ shortcuts: [...DEFAULT_MOBILE_SHORTCUTS], hapticOnTap: true });
});

describe('magasin mobile', () => {
  it('personnalise les raccourcis avec un minimum de 1 et un maximum de 6', () => {
    const store = useMobileStore.getState();
    expect(store.shortcuts).toEqual(DEFAULT_MOBILE_SHORTCUTS);
    expect(store.toggleShortcut('inconnu')).toBe(false);
    expect(store.toggleShortcut('widgets')).toBe(true);
    expect(useMobileStore.getState().shortcuts).toContain('widgets');
    expect(store.toggleShortcut('widgets')).toBe(true);
    expect(useMobileStore.getState().shortcuts).not.toContain('widgets');

    // Maximum 6 raccourcis.
    for (const shortcut of MOBILE_SHORTCUTS) {
      useMobileStore.getState().toggleShortcut(shortcut.id);
    }
    expect(useMobileStore.getState().shortcuts.length).toBeLessThanOrEqual(MOBILE_MAX_SHORTCUTS);
    expect(useMobileStore.getState().shortcuts.length).toBe(MOBILE_MAX_SHORTCUTS);

    // Minimum 1 raccourci.
    for (const id of [...useMobileStore.getState().shortcuts]) {
      useMobileStore.getState().toggleShortcut(id);
    }
    expect(useMobileStore.getState().shortcuts).toHaveLength(1);

    useMobileStore.getState().setShortcuts(['widgets', 'widgets', 'inconnu', 'presets']);
    expect(useMobileStore.getState().shortcuts).toEqual(['widgets', 'presets']);
    useMobileStore.getState().resetShortcuts();
    expect(useMobileStore.getState().shortcuts).toEqual(DEFAULT_MOBILE_SHORTCUTS);
  });

  it('persiste les raccourcis et les inclut dans les presets', () => {
    useMobileStore.getState().setShortcuts(['widgets', 'presets']);
    const raw = window.localStorage.getItem('gl.launcher.mobile.v1');
    expect(raw).toContain('widgets');
    const payload = capturePresetSections(['mobile']);
    expect(payload.mobile).toMatchObject({ shortcuts: ['widgets', 'presets'], hapticOnTap: true });
  });
});

describe('navigation mobile à une main', () => {
  it('affiche la barre inférieure, ouvre le panneau Plus et personnalise les raccourcis', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/';
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Bienvenue, Boss/i })).toBeInTheDocument();

    const nav = screen.getByTestId('mobile-bottom-nav');
    expect(within(nav).getByRole('link', { name: 'Accueil' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Bibliothèque' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Téléchargements' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Rechercher' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Plus' })).toBeInTheDocument();
    // L'ancien tiroir latéral mobile a disparu au profit du panneau bas.
    expect(screen.queryByRole('button', { name: 'Ouvrir le menu' })).not.toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: 'Plus' }));
    const sheet = await screen.findByTestId('mobile-bottom-sheet');
    expect(within(sheet).getByRole('heading', { name: 'Plus' })).toBeInTheDocument();
    const shortcutsRegion = within(sheet).getByRole('region', { name: 'Raccourcis rapides' });
    expect(within(shortcutsRegion).getByRole('button', { name: /Bibliothèque/ })).toBeInTheDocument();

    await user.click(within(sheet).getByRole('button', { name: 'Personnaliser' }));
    const widgetsToggle = within(sheet).getByRole('checkbox', { name: 'Raccourci Widgets' });
    expect(widgetsToggle).not.toBeChecked();
    await user.click(widgetsToggle);
    expect(useMobileStore.getState().shortcuts).toContain('widgets');
    await user.click(within(sheet).getByRole('button', { name: 'Terminer' }));
    expect(within(shortcutsRegion).getByRole('button', { name: /Widgets/ })).toBeInTheDocument();

    // Fermeture par Échap.
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('mobile-bottom-sheet')).not.toBeInTheDocument();
  });

  it('ouvre la recherche et navigue depuis la barre inférieure', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });

    await user.click(within(screen.getByTestId('mobile-bottom-nav')).getByRole('button', { name: 'Rechercher' }));
    expect(await screen.findByRole('dialog', { name: 'Recherche rapide' })).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(within(screen.getByTestId('mobile-bottom-nav')).getByRole('link', { name: 'Bibliothèque' }));
    expect(await screen.findByRole('heading', { name: 'Ma bibliothèque' })).toBeInTheDocument();
  });

  it('déclare les zones sûres, le pouce et les panneaux bas dans la feuille de style', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/launcher/mobile/mobile.css'), 'utf8');
    expect(css).toContain('env(safe-area-inset-bottom)');
    expect(css).toContain('env(safe-area-inset-top)');
    expect(css).toContain('orientation: landscape');
    expect(css).toContain('prefers-reduced-motion');
    expect(css).toContain('touch-action: manipulation');
    expect(css).toContain('onyx-sheet-up');
    expect(css).toContain('.mobile-thumb-main');
  });
});
