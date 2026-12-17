import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { useWidgetStore, type WidgetInstance } from '@/launcher/widgets/store';
import { useToastStore } from '@/stores/toastStore';
import { useNotificationsStore } from '@/launcher/notifications/store';
import {
  DEFAULT_LITE_THRESHOLD,
  clampLiteThreshold,
  isLiteActive,
  useLiteStore,
} from '@/launcher/lite/store';
import {
  batteryInfoFrom,
  batteryPercent,
  readBatteryInfo,
  subscribeBatteryInfo,
} from '@/launcher/lite/battery';
import { capturePresetSections } from '@/launcher/presets/registry';
import { buildPreset, validatePreset } from '@/launcher/presets/schema';
import { usePresetStore } from '@/launcher/presets/store';
import '@/launcher/presets/builtinSections';
import type { LocalProfile } from '@/launcher/types';

const profile: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
};

const WIDGETS: WidgetInstance[] = [
  { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
  { id: 'widget-notes', type: 'quickNotes', w: 2, h: 2, config: { text: '' } },
  { id: 'widget-calendar', type: 'calendar', w: 2, h: 2, config: {} },
];

function makeBattery(level: number, charging = false) {
  const listeners = new Map<string, () => void>();
  const battery = {
    level,
    charging,
    addEventListener: vi.fn((type: string, listener: () => void) => {
      listeners.set(type, listener);
    }),
    removeEventListener: vi.fn((type: string) => {
      listeners.delete(type);
    }),
    trigger: (type: string) => listeners.get(type)?.(),
  };
  return battery;
}

function mockGetBattery(battery: ReturnType<typeof makeBattery>) {
  Object.defineProperty(navigator, 'getBattery', {
    configurable: true,
    writable: true,
    value: vi.fn(() => Promise.resolve(battery)),
  });
}

function removeGetBattery() {
  try {
    delete (navigator as unknown as { getBattery?: unknown }).getBattery;
  } catch {
    // ignore
  }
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
  useWidgetStore.setState({ instances: WIDGETS.map((item) => ({ ...item })), community: [] });
  useNotificationsStore.setState({ activeAccount: 'local', items: [], pinned: [], prefsByAccount: {} });
  useToastStore.setState({ toasts: [] });
  useLiteStore.setState({ mode: 'off', batteryThreshold: DEFAULT_LITE_THRESHOLD, batteryLevel: null, batteryCharging: null });
  document.documentElement.classList.remove('lite-mode');
  removeGetBattery();
});

afterEach(() => {
  removeGetBattery();
  document.documentElement.classList.remove('lite-mode');
  vi.restoreAllMocks();
});

describe('magasin du mode Lite', () => {
  it('active selon le mode et le seuil de batterie', () => {
    expect(isLiteActive({ mode: 'off', batteryLevel: 5, batteryThreshold: 15 })).toBe(false);
    expect(isLiteActive({ mode: 'manual', batteryLevel: 100, batteryThreshold: 15 })).toBe(true);
    expect(isLiteActive({ mode: 'auto', batteryLevel: null, batteryThreshold: 15 })).toBe(false);
    expect(isLiteActive({ mode: 'auto', batteryLevel: 15, batteryThreshold: 15 })).toBe(true);
    expect(isLiteActive({ mode: 'auto', batteryLevel: 16, batteryThreshold: 15 })).toBe(false);
    expect(isLiteActive({ mode: 'auto', batteryLevel: 18, batteryThreshold: 20 })).toBe(true);
    expect(isLiteActive({ mode: 'auto', batteryLevel: 0, batteryThreshold: 15 })).toBe(true);

    expect(clampLiteThreshold(1)).toBe(5);
    expect(clampLiteThreshold(999)).toBe(50);
    expect(clampLiteThreshold(Number.NaN)).toBe(DEFAULT_LITE_THRESHOLD);
    expect(clampLiteThreshold(23.6)).toBe(24);

    useLiteStore.getState().setMode('manual');
    expect(useLiteStore.getState().mode).toBe('manual');
    useLiteStore.getState().setBatteryThreshold(150);
    expect(useLiteStore.getState().batteryThreshold).toBe(50);
    useLiteStore.getState().setBatteryInfo(12.4, false);
    expect(useLiteStore.getState().batteryLevel).toBe(12);
    expect(useLiteStore.getState().batteryCharging).toBe(false);
    useLiteStore.getState().setBatteryInfo(-5, true);
    expect(useLiteStore.getState().batteryLevel).toBe(0);
    expect(useLiteStore.getState().batteryCharging).toBe(true);
    useLiteStore.getState().setBatteryInfo(null, null);
    expect(useLiteStore.getState().batteryLevel).toBeNull();

    useLiteStore.getState().setMode('auto');
    useLiteStore.getState().setBatteryThreshold(15);
    useLiteStore.getState().setBatteryInfo(14, false);
    expect(window.localStorage.getItem('gl.launcher.lite.v1')).toContain('"mode":"auto"');
    useLiteStore.getState().resetLite();
    expect(useLiteStore.getState().mode).toBe('off');
    expect(useLiteStore.getState().batteryThreshold).toBe(DEFAULT_LITE_THRESHOLD);
  });

  it('lit la batterie réelle via getBattery sans inventer de données', async () => {
    expect(batteryPercent(0.146)).toBe(15);
    expect(batteryPercent(1.5)).toBe(100);
    expect(batteryPercent(-1)).toBe(0);
    expect(batteryPercent('0.5')).toBeNull();
    expect(batteryInfoFrom({ level: 0.2, charging: true })).toEqual({ level: 20, charging: true });
    expect(batteryInfoFrom({})).toBeNull();

    expect(await readBatteryInfo()).toBeNull();
    const unsupported = vi.fn();
    const unsubscribeUnsupported = subscribeBatteryInfo(unsupported);
    expect(unsupported).toHaveBeenCalledWith(null);
    unsubscribeUnsupported();

    const battery = makeBattery(0.12, false);
    mockGetBattery(battery);
    expect(await readBatteryInfo()).toEqual({ level: 12, charging: false });

    const onChange = vi.fn();
    const unsubscribe = subscribeBatteryInfo(onChange);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ level: 12, charging: false }));
    battery.level = 0.08;
    battery.charging = true;
    battery.trigger('levelchange');
    expect(onChange).toHaveBeenLastCalledWith({ level: 8, charging: true });
    battery.trigger('chargingchange');
    expect(onChange).toHaveBeenLastCalledWith({ level: 8, charging: true });
    expect(battery.addEventListener).toHaveBeenCalledWith('levelchange', expect.any(Function));
    unsubscribe();
    expect(battery.removeEventListener).toHaveBeenCalledWith('levelchange', expect.any(Function));

    // API en échec : signalée comme indisponible.
    Object.defineProperty(navigator, 'getBattery', {
      configurable: true,
      writable: true,
      value: vi.fn(() => Promise.reject(new Error('refusé'))),
    });
    expect(await readBatteryInfo()).toBeNull();
  });

  it('s’exporte et s’applique via les presets', () => {
    useLiteStore.getState().setMode('auto');
    useLiteStore.getState().setBatteryThreshold(25);
    const payload = capturePresetSections(['lite']);
    expect(payload.lite).toEqual({ mode: 'auto', batteryThreshold: 25 });

    const preset = buildPreset({
      name: 'Lite',
      payload: { lite: { mode: 'manual', batteryThreshold: 10 } },
    });
    const parsed = validatePreset(preset);
    expect(parsed.ok).toBe(true);
    const applied = usePresetStore.getState().applyPreset(parsed.preset!, ['lite']);
    expect(applied.applied).toContain('lite');
    expect(useLiteStore.getState().mode).toBe('manual');
    expect(useLiteStore.getState().batteryThreshold).toBe(10);
  });
});

describe('mode Lite dans l’interface', () => {
  it('en mode manuel : classe globale, indicateur discret et widgets secondaires suspendus', async () => {
    useLiteStore.getState().setMode('manual');
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });

    await waitFor(() => expect(document.documentElement.classList.contains('lite-mode')).toBe(true));
    expect(screen.getAllByTestId('lite-indicator').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('lite-indicator')[0]).toHaveAttribute('aria-label', 'Mode Lite actif');

    const board = screen.getByTestId('widget-board');
    expect(within(board).getByRole('article', { name: 'Widget Horloge' })).toBeInTheDocument();
    expect(within(board).getByRole('article', { name: 'Widget Notes rapides' })).toBeInTheDocument();
    expect(within(board).queryByRole('article', { name: 'Widget Calendrier' })).not.toBeInTheDocument();
    const notice = within(board).getByTestId('lite-widgets-suspended');
    expect(notice).toHaveTextContent('Mode Lite : 1 widget secondaire suspendu (Calendrier)');

    act(() => {
      useLiteStore.getState().setMode('off');
    });
    await waitFor(() => expect(document.documentElement.classList.contains('lite-mode')).toBe(false));
    expect(within(board).getByRole('article', { name: 'Widget Calendrier' })).toBeInTheDocument();
    expect(within(board).queryByTestId('lite-widgets-suspended')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('lite-indicator')).toHaveLength(0);
  });

  it('en mode automatique : suit la batterie réelle et le seuil', async () => {
    const battery = makeBattery(0.12, false);
    mockGetBattery(battery);
    useLiteStore.getState().setMode('auto');
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });

    await waitFor(() => expect(useLiteStore.getState().batteryLevel).toBe(12));
    await waitFor(() => expect(document.documentElement.classList.contains('lite-mode')).toBe(true));
    expect(screen.getAllByTestId('lite-indicator').length).toBeGreaterThan(0);

    // Seuil sous le niveau de batterie : le mode Lite automatique se coupe.
    act(() => {
      useLiteStore.getState().setBatteryThreshold(10);
    });
    await waitFor(() => expect(document.documentElement.classList.contains('lite-mode')).toBe(false));

    // La batterie chute sous le seuil : il se réactive tout seul.
    act(() => {
      battery.level = 0.09;
      battery.trigger('levelchange');
    });
    await waitFor(() => expect(useLiteStore.getState().batteryLevel).toBe(9));
    await waitFor(() => expect(document.documentElement.classList.contains('lite-mode')).toBe(true));

    // Batterie remontée : plus de mode Lite.
    act(() => {
      battery.level = 0.5;
      battery.trigger('chargingchange');
    });
    await waitFor(() => expect(document.documentElement.classList.contains('lite-mode')).toBe(false));
  });

  it('sans informations de batterie, le mode automatique reste inactif', async () => {
    useLiteStore.getState().setMode('auto');
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });
    await waitFor(() => expect(useLiteStore.getState().batteryLevel).toBeNull());
    expect(document.documentElement.classList.contains('lite-mode')).toBe(false);
  });

  it('bascule le mode Lite depuis le menu du bord', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });

    await user.click(screen.getByTestId('edge-menu-button'));
    let menu = await screen.findByTestId('context-menu-edge');
    await user.click(within(menu).getByRole('menuitem', { name: /Basculer le mode Lite/ }));
    expect(useLiteStore.getState().mode).toBe('manual');
    await waitFor(() => expect(document.documentElement.classList.contains('lite-mode')).toBe(true));
    expect(await screen.findByText('Mode Lite activé')).toBeInTheDocument();

    await user.click(screen.getByTestId('edge-menu-button'));
    menu = await screen.findByTestId('context-menu-edge');
    await user.click(within(menu).getByRole('menuitem', { name: /Basculer le mode Lite/ }));
    expect(useLiteStore.getState().mode).toBe('off');
    await waitFor(() => expect(document.documentElement.classList.contains('lite-mode')).toBe(false));
  });

  it('configure le mode, le seuil et affiche l’état de la batterie dans les réglages', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/settings';
    const { unmount } = render(<App />);
    expect(await screen.findByRole('heading', { name: 'Réglages' })).toBeInTheDocument();
    const section = screen.getByRole('region', { name: 'Mode Lite' });

    const manual = within(section).getByRole('radio', { name: 'Manuel' });
    const auto = within(section).getByRole('radio', { name: 'Automatique' });
    const off = within(section).getByRole('radio', { name: 'Désactivé' });
    expect(off).toHaveAttribute('aria-checked', 'true');
    await user.click(manual);
    expect(useLiteStore.getState().mode).toBe('manual');
    expect(manual).toHaveAttribute('aria-checked', 'true');
    expect(within(section).getByText(/Mode Lite actif/)).toBeInTheDocument();
    await user.click(auto);
    expect(useLiteStore.getState().mode).toBe('auto');
    expect(within(section).getByText(/Informations de batterie non disponibles/)).toBeInTheDocument();

    const threshold = within(section).getByRole('slider', { name: 'Seuil de batterie du mode Lite' });
    fireEvent.change(threshold, { target: { value: '25' } });
    expect(useLiteStore.getState().batteryThreshold).toBe(25);
    expect(within(section).getByText('25 %')).toBeInTheDocument();
    unmount();

    const battery = makeBattery(0.12, true);
    mockGetBattery(battery);
    render(<App />);
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Mode Lite' })).getByText(/Batterie : 12 % \(en charge\)/)).toBeInTheDocument());
    // 12 % ≤ seuil 25 % : mode automatique actif.
    await waitFor(() => expect(document.documentElement.classList.contains('lite-mode')).toBe(true));
  });

  it('fige les arrière-plans, le flou et les transitions en mode Lite', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/launcher/lite/lite.css'), 'utf8');
    expect(css).toContain('html.lite-mode .liquid-wave-layer-1');
    expect(css).toContain('html.lite-mode .liquid-wave-orb-slow');
    expect(css).toContain('backdrop-filter: none !important');
    expect(css).toContain('animation: none !important');
    expect(css).toContain('scroll-behavior: auto !important');
  });
});
