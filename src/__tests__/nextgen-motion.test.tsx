import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { useWidgetStore } from '@/launcher/widgets/store';
import { useToastStore } from '@/stores/toastStore';
import { useNotificationsStore } from '@/launcher/notifications/store';
import {
  SPRING_PRESETS,
  isSpringSettled,
  simulateSpring,
  springDurationMs,
  stepSpring,
} from '@/launcher/motion/spring';
import {
  HAPTIC_PATTERNS,
  hapticsSupported,
  triggerHaptic,
} from '@/launcher/motion/haptics';
import { useMotionStore } from '@/launcher/motion/store';
import { notifyLauncher } from '@/launcher/notifications/service';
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

function removeVibrate() {
  try {
    delete (navigator as unknown as { vibrate?: unknown }).vibrate;
  } catch {
    // ignore
  }
}

function setVibrate(mock: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: mock });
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
  useMotionStore.setState({ hapticsEnabled: true, springAnimations: true, visualFallback: true });
  document.documentElement.classList.remove('no-spring', 'reduce-motion');
  removeVibrate();
});

afterEach(() => {
  removeVibrate();
  vi.restoreAllMocks();
});

describe('simulateur de ressort', () => {
  it('avance selon la physique masse-ressort-frottement', () => {
    const next = stepSpring({ position: 0, velocity: 0 }, 1, 1 / 60, SPRING_PRESETS.snappy);
    expect(next.position).toBeGreaterThan(0);
    expect(next.position).toBeLessThan(1);
    expect(next.velocity).toBeGreaterThan(0);
    // Pas nul ou négatif : aucun changement.
    expect(stepSpring(next, 1, 0)).toEqual(next);
    expect(stepSpring(next, 1, -1)).toEqual(next);
    // Configuration invalide : valeurs de secours, pas de NaN.
    const fallback = stepSpring({ position: 0, velocity: 0 }, 1, 1 / 60, { stiffness: 0, damping: -5, mass: 0 });
    expect(Number.isFinite(fallback.position)).toBe(true);
    // Grand dt borné pour rester stable.
    const huge = stepSpring({ position: 0, velocity: 0 }, 1, 10, SPRING_PRESETS.snappy);
    expect(Number.isFinite(huge.position)).toBe(true);
    expect(Math.abs(huge.position)).toBeLessThan(10);
  });

  it('se stabilise pour chaque préréglage et le ressort « bouncy » dépasse la cible', () => {
    const snappy = simulateSpring(0, 1, { config: SPRING_PRESETS.snappy });
    expect(snappy.settled).toBe(true);
    expect(snappy.positions[0]).toBe(0);
    expect(snappy.positions[snappy.positions.length - 1]).toBeCloseTo(1, 2);
    expect(snappy.steps).toBeGreaterThan(5);
    expect(snappy.steps).toBeLessThan(240);

    const bouncy = simulateSpring(0, 1, { config: SPRING_PRESETS.bouncy });
    expect(bouncy.settled).toBe(true);
    expect(Math.max(...bouncy.positions)).toBeGreaterThan(1.02);

    const gentle = simulateSpring(0, 1, { config: SPRING_PRESETS.gentle });
    expect(gentle.settled).toBe(true);
    expect(gentle.durationMs).toBeGreaterThan(0);
    expect(springDurationMs(0, 1, SPRING_PRESETS.snappy)).toBe(snappy.durationMs);

    // Déjà sur la cible : aucun pas nécessaire.
    const idle = simulateSpring(1, 1);
    expect(idle.steps).toBe(0);
    expect(idle.settled).toBe(true);
    expect(idle.positions).toEqual([1]);
    // Non stabilisé si loin ou trop rapide.
    expect(isSpringSettled({ position: 0.5, velocity: 0 }, 1)).toBe(false);
    expect(isSpringSettled({ position: 0.9995, velocity: 0.05 }, 1)).toBe(false);
    expect(isSpringSettled({ position: 0.9995, velocity: 0.001 }, 1)).toBe(true);
  });
});

describe('retour haptique', () => {
  it('ne simule jamais de vibration sans support et émet une alternative visuelle', () => {
    expect(hapticsSupported()).toBe(false);
    const visual = vi.fn();
    window.addEventListener('onyx:haptic-visual', visual);
    const performed = triggerHaptic('success');
    expect(performed).toBe(false);
    expect(visual).toHaveBeenCalledTimes(1);
    expect((visual.mock.calls[0][0] as CustomEvent).detail).toEqual({ pattern: 'success' });
    window.removeEventListener('onyx:haptic-visual', visual);
  });

  it('vibre réellement si l’appareil le prend en charge, avec le bon motif', () => {
    const vibrate = vi.fn(() => true);
    setVibrate(vibrate);
    expect(hapticsSupported()).toBe(true);
    const visual = vi.fn();
    window.addEventListener('onyx:haptic-visual', visual);
    expect(triggerHaptic('success')).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERNS.success);
    expect(HAPTIC_PATTERNS.success).toEqual([12, 40, 18]);
    expect(visual).not.toHaveBeenCalled();

    // Refus de l'appareil : retourne false et bascule sur l'alternative visuelle.
    const refused = vi.fn(() => false);
    setVibrate(refused);
    expect(triggerHaptic('error')).toBe(false);
    expect(refused).toHaveBeenCalledWith(HAPTIC_PATTERNS.error);
    expect(visual).toHaveBeenCalledTimes(1);

    // Exception : pas de crash, alternative visuelle.
    setVibrate(vi.fn(() => {
      throw new Error('bloqué');
    }));
    expect(triggerHaptic('notification')).toBe(false);
    expect(visual).toHaveBeenCalledTimes(2);

    // Désactivé par l'utilisateur : aucune vibration, aucun événement.
    const active = vi.fn(() => true);
    setVibrate(active);
    useMotionStore.setState({ hapticsEnabled: false });
    expect(triggerHaptic('light')).toBe(false);
    expect(active).not.toHaveBeenCalled();
    expect(visual).toHaveBeenCalledTimes(2);
    window.removeEventListener('onyx:haptic-visual', visual);
  });

  it('s’exporte et s’applique via les presets', () => {
    useMotionStore.getState().setSpringAnimations(false);
    useMotionStore.getState().setVisualFallback(false);
    expect(window.localStorage.getItem('gl.launcher.motion.v1')).toContain('"springAnimations":false');
    const payload = capturePresetSections(['motion']);
    expect(payload.motion).toEqual({ hapticsEnabled: true, springAnimations: false, visualFallback: false });

    const preset = buildPreset({
      name: 'Mouvement',
      payload: { motion: { hapticsEnabled: false, springAnimations: true, visualFallback: true } },
    });
    const parsed = validatePreset(preset);
    expect(parsed.ok).toBe(true);
    const applied = usePresetStore.getState().applyPreset(parsed.preset!, ['motion']);
    expect(applied.applied).toContain('motion');
    expect(useMotionStore.getState().springAnimations).toBe(true);
    expect(useMotionStore.getState().hapticsEnabled).toBe(false);
  });
});

describe('animations et haptique dans l’interface', () => {
  it('désactive les ressorts depuis les réglages et affiche l’état du retour haptique', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/settings';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Réglages' })).toBeInTheDocument();
    const section = screen.getByRole('region', { name: 'Mouvement et retour haptique' });
    expect(within(section).getByText(/Vibration non disponible sur cet appareil/)).toBeInTheDocument();

    const springToggle = within(section).getByRole('checkbox', { name: 'Animations à ressort' });
    expect(springToggle).toBeChecked();
    await user.click(springToggle);
    expect(useMotionStore.getState().springAnimations).toBe(false);
    expect(document.documentElement.classList.contains('no-spring')).toBe(true);
    await user.click(springToggle);
    expect(document.documentElement.classList.contains('no-spring')).toBe(false);

    const hapticToggle = within(section).getByRole('checkbox', { name: 'Retour haptique' });
    await user.click(hapticToggle);
    expect(useMotionStore.getState().hapticsEnabled).toBe(false);
    await user.click(hapticToggle);

    const fallbackToggle = within(section).getByRole('checkbox', { name: 'Alternative visuelle aux vibrations' });
    await user.click(fallbackToggle);
    expect(useMotionStore.getState().visualFallback).toBe(false);
  });

  it('affiche une alternative visuelle quand la vibration n’est pas prise en charge', async () => {
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });
    act(() => {
      triggerHaptic('success');
    });
    const fallback = await screen.findByTestId('haptic-fallback');
    expect(fallback).toHaveAttribute('data-pattern', 'success');
    expect(fallback.textContent).toBe('✓');

    act(() => {
      useMotionStore.setState({ visualFallback: false });
      triggerHaptic('light');
    });
    expect(screen.queryByTestId('haptic-fallback')).not.toBeInTheDocument();
  });

  it('déclenche une vibration réelle sur une notification importante et sur un menu', async () => {
    const user = userEvent.setup();
    const vibrate = vi.fn(() => true);
    setVibrate(vibrate);
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });

    act(() => {
      notifyLauncher({ category: 'timerFinished', title: 'Minuteur terminé', body: 'Pizza' });
    });
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERNS.success);

    vibrate.mockClear();
    await user.click(screen.getByTestId('edge-menu-button'));
    const menu = await screen.findByTestId('context-menu-edge');
    await user.click(within(menu).getByRole('menuitem', { name: /Recherche instantanée/ }));
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERNS.light);
    expect(await screen.findByRole('dialog', { name: 'Recherche rapide' })).toBeInTheDocument();
  });

  it('déclare les ressorts, le reduced-motion et le mode sans animation dans la feuille de style', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/launcher/motion/motion.css'), 'utf8');
    expect(css).toContain('--motion-spring');
    expect(css).toContain('@keyframes onyx-spring-in');
    expect(css).toContain('@keyframes onyx-spring-pop');
    expect(css).toContain('@keyframes onyx-menu-in');
    expect(css).toContain('prefers-reduced-motion');
    expect(css).toContain('html.reduce-motion .spring-in');
    expect(css).toContain('html.no-spring .spring-in');
    expect(css).toContain('html.lite-mode .spring-in');
    expect(css).toContain('dialog[open]');
    expect(css).toContain('.widget-card');
    expect(css).toContain('.library-cover-card');
  });
});
