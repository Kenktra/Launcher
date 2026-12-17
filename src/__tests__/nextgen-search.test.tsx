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
import { usePreferencesStore } from '@/launcher/preferences';
import { useMotionStore } from '@/launcher/motion/store';
import { useLiteStore } from '@/launcher/lite/store';
import { useMobileStore } from '@/launcher/mobile/mobileStore';
import { useProfileStore } from '@/launcher/profiles/store';
import { builtinProfiles } from '@/launcher/profiles/types';
import {
  buildGameIndex,
  evaluateExpression,
  formatTimerDuration,
  parseTimerQuery,
  smartSearch,
} from '@/launcher/search/engine';
import type { LocalGame, LocalProfile } from '@/launcher/types';

const player: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
};

function makeGame(id: string, title: string, path = '', platform: LocalGame['platform'] = 'windows'): LocalGame {
  return {
    id,
    title,
    platform,
    deviceId: 'device-1',
    favorite: false,
    addedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    lastLaunchedAt: null,
    playtimeSeconds: 0,
    coverUrl: null,
    metadata: path ? { path } : {},
  };
}

const GAMES: LocalGame[] = [
  makeGame('g-cyber', 'Cyber Quest', 'C:\\Games\\CyberQuest\\game.exe'),
  makeGame('g-hades', 'Hades', '/games/Hades/start.sh', 'linux'),
  makeGame('g-mario', 'Mario Kart', '/games/MarioKart/mario.exe'),
];

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
  resetLocalCommunityStorage();
  useCommunityStore.getState().reset();
  usePreferencesStore.getState().resetAll();
  useMotionStore.getState().resetMotion();
  useLiteStore.getState().resetLite();
  useMobileStore.getState().resetShortcuts();
  useProfileStore.setState({ profiles: builtinProfiles(), activeProfileId: 'custom' });
  useLauncherStore.setState({
    ready: true,
    loading: false,
    profile: player,
    accounts: [player],
    locked: false,
    games: GAMES,
    scanGames: [],
    scanProgress: null,
    scanSummary: null,
    scanning: false,
    error: null,
  });
  useWidgetStore.setState({
    instances: [
      { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
      { id: 'widget-notes', type: 'quickNotes', w: 2, h: 2, config: { text: '' } },
    ],
    community: [],
  });
  useNotificationsStore.setState({
    activeAccount: 'Buffy',
    items: [
      {
        id: 'notif-read',
        account: 'Buffy',
        category: 'event',
        title: 'Déjà lue',
        createdAt: 1,
        read: true,
        priority: 'normal',
        sensitive: false,
      },
      {
        id: 'notif-unread',
        account: 'Buffy',
        category: 'event',
        title: 'À lire',
        createdAt: 2,
        read: false,
        priority: 'normal',
        sensitive: false,
      },
    ],
    pinned: [],
    prefsByAccount: {},
  });
  useToastStore.setState({ toasts: [] });
  useThemeStore.setState({
    themeId: 'neutral-gray',
    activeTheme: LIQUID_GLASS_THEMES['neutral-gray'],
    availableThemes: LIQUID_GLASS_THEME_LIST,
    customization: DEFAULT_UI_CUSTOMIZATION,
    hasCustomization: false,
    glassMaterial: DEFAULT_GLASS_MATERIAL,
    customAccentHex: '#D7DBE0',
  });
});

describe('calculatrice sûre et minuteurs', () => {
  it('évalue les calculs sans eval et refuse les entrées invalides', () => {
    expect(evaluateExpression('2+2')).toBe('4');
    expect(evaluateExpression('12×4')).toBe('48');
    expect(evaluateExpression('10 / 4')).toBe('2.5');
    expect(evaluateExpression('(3+4)*2')).toBe('14');
    expect(evaluateExpression('-5+2')).toBe('-3');
    expect(evaluateExpression('7%3')).toBe('1');
    expect(evaluateExpression('0.1+0.2')).toBe('0.3');
    expect(evaluateExpression('2,5*4')).toBe('10');
    expect(evaluateExpression('1/0')).toBeNull();
    expect(evaluateExpression('5%0')).toBeNull();
    expect(evaluateExpression('2+')).toBeNull();
    expect(evaluateExpression('(2+3')).toBeNull();
    expect(evaluateExpression('2**3')).toBeNull();
    expect(evaluateExpression('42')).toBeNull();
    expect(evaluateExpression('alert(1)')).toBeNull();
    expect(evaluateExpression('2+2=4')).toBeNull();
    expect(evaluateExpression('1e5+1')).toBeNull();
    expect(evaluateExpression('9'.repeat(90))).toBeNull();
    expect(evaluateExpression('999999999999999999+1')).toBeNull();
  });

  it('reconnaît les demandes de minuteur et formate les durées', () => {
    expect(parseTimerQuery('timer 5 min')).toEqual({ seconds: 300, label: 'Minuteur 5 min' });
    expect(parseTimerQuery('minuteur 90 s')).toEqual({ seconds: 90, label: 'Minuteur 90 s' });
    expect(parseTimerQuery('chrono 2 heures')).toEqual({ seconds: 7200, label: 'Minuteur 2 h' });
    expect(parseTimerQuery('Timer 1,5 min')).toEqual({ seconds: 90, label: 'Minuteur 1,5 min' });
    expect(parseTimerQuery('timer 30')).toEqual({ seconds: 30, label: 'Minuteur 30 s' });
    expect(parseTimerQuery('timer 999 h')?.seconds).toBe(86400);
    expect(parseTimerQuery('timer')).toBeNull();
    expect(parseTimerQuery('timer 0 min')).toBeNull();
    expect(parseTimerQuery('timer -5 min')).toBeNull();
    expect(parseTimerQuery('minuteur beaucoup')).toBeNull();
    expect(formatTimerDuration(300)).toBe('05:00');
    expect(formatTimerDuration(90)).toBe('01:30');
    expect(formatTimerDuration(3600)).toBe('1:00:00');
    expect(formatTimerDuration(3661)).toBe('1:01:01');
  });
});

describe('moteur de recherche intelligente', () => {
  it('classe calculs, minuteurs et commandes en résultat instantané séparé', () => {
    const profiles = [
      { id: 'gaming', name: 'Gaming' },
      { id: 'work', name: 'Travail' },
    ];
    const calc = smartSearch('12×4', { games: GAMES, profiles });
    expect(calc.instant).toMatchObject({ kind: 'calculation', result: '48', label: '12×4 = 48' });

    const timer = smartSearch('timer 5 min', { games: GAMES });
    expect(timer.instant).toMatchObject({ kind: 'timer', seconds: 300, label: 'Minuteur 5 min' });

    const lite = smartSearch('lite', { games: GAMES });
    expect(lite.instant).toMatchObject({ kind: 'command' });
    if (lite.instant?.kind === 'command') {
      expect(lite.instant.command.id).toBe('lite-toggle');
      expect(lite.instant.command.sensitive).toBeUndefined();
    }
    // Les résultats classiques restent présents en dessous (paramètre Mode Lite).
    expect(lite.results.some((entry) => entry.kind === 'setting' && entry.label === 'Mode Lite')).toBe(true);

    const profile = smartSearch('mode gaming', { games: GAMES, profiles });
    expect(profile.instant).toMatchObject({ kind: 'command', label: 'Activer le mode Gaming' });
    if (profile.instant?.kind === 'command') expect(profile.instant.command.id).toBe('profile-gaming');

    const sensitive = smartSearch('réinitialiser widgets', { games: GAMES });
    expect(sensitive.instant).toMatchObject({ kind: 'command' });
    if (sensitive.instant?.kind === 'command') {
      expect(sensitive.instant.command.id).toBe('reset-widgets');
      expect(sensitive.instant.command.sensitive).toBe(true);
    }

    const clearRead = smartSearch('vider notifications', { games: GAMES });
    expect(clearRead.instant).toMatchObject({ kind: 'command' });
    if (clearRead.instant?.kind === 'command') {
      expect(clearRead.instant.command.id).toBe('clear-read-notifications');
      expect(clearRead.instant.command.sensitive).toBe(true);
    }
  });

  it('trouve applications, jeux, fichiers, paramètres, widgets et raccourcis avec le meilleur résultat en tête', () => {
    const shop = smartSearch('boutique', { games: GAMES });
    expect(shop.instant).toMatchObject({ kind: 'match' });
    if (shop.instant?.kind === 'match') {
      expect(shop.instant.match).toMatchObject({ kind: 'app', label: 'Boutique', to: '/shop', actionLabel: 'Ouvrir' });
    }
    // Le meilleur résultat est retiré de la liste classique pour éviter le doublon.
    expect(shop.results.some((entry) => entry.id === 'app-shop')).toBe(false);

    const gameResult = smartSearch('cyber', { games: GAMES });
    expect(gameResult.instant).toMatchObject({ kind: 'match' });
    if (gameResult.instant?.kind === 'match') {
      expect(gameResult.instant.match).toMatchObject({
        kind: 'game',
        label: 'Cyber Quest',
        gameId: 'g-cyber',
        actionLabel: 'Lancer le jeu',
      });
    }

    const fileResult = smartSearch('game.exe', { games: GAMES });
    expect(fileResult.instant).toMatchObject({ kind: 'match' });
    if (fileResult.instant?.kind === 'match') {
      expect(fileResult.instant.match).toMatchObject({
        kind: 'file',
        label: 'game.exe',
        actionLabel: 'Copier le chemin',
      });
      expect(fileResult.instant.match.hint).toContain('Cyber Quest');
      expect(fileResult.instant.match.filePath).toContain('game.exe');
    }

    const widgetResult = smartSearch('calendrier', { games: GAMES });
    expect(widgetResult.instant).toMatchObject({ kind: 'match' });
    if (widgetResult.instant?.kind === 'match') {
      expect(widgetResult.instant.match).toMatchObject({
        kind: 'widget',
        label: 'Calendrier',
        widgetType: 'calendar',
        actionLabel: 'Ajouter à l’accueil',
      });
    }

    const settingResult = smartSearch('haptique', { games: GAMES });
    expect(settingResult.instant).toMatchObject({ kind: 'match' });
    if (settingResult.instant?.kind === 'match') {
      expect(settingResult.instant.match).toMatchObject({
        kind: 'setting',
        label: 'Mouvement et retour haptique',
        to: '/settings',
      });
    }

    const shortcuts = smartSearch('amis', { games: GAMES, mobileShortcuts: ['friends', 'library'] });
    expect(shortcuts.results.concat(shortcuts.instant?.kind === 'match' ? [shortcuts.instant.match] : [])).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'shortcut', label: 'Amis', to: '/friends' }),
      ]),
    );

    // Requête vide : liste par défaut sans carte instantanée.
    const empty = smartSearch('', { games: GAMES });
    expect(empty.instant).toBeNull();
    expect(empty.results.filter((entry) => entry.kind === 'app').length).toBeGreaterThanOrEqual(12);
    expect(empty.results.filter((entry) => entry.kind === 'game')).toHaveLength(3);
  });

  it('borne les résultats pour rester rapide avec une grande bibliothèque', () => {
    const manyGames = Array.from({ length: 600 }, (_, index) =>
      makeGame(`g-${index}`, `Jeu Test ${index}`, `/games/jeu-${index}/run-${index}.exe`),
    );
    const index = buildGameIndex(manyGames);
    const started = Date.now();
    const response = smartSearch('jeu test 499', {
      gameIndex: index,
      mobileShortcuts: ['library', 'catalog', 'downloads', 'scanner'],
    });
    const elapsed = Date.now() - started;
    expect(elapsed).toBeLessThan(1000);
    expect(response.results.filter((entry) => entry.kind === 'game').length).toBeLessThanOrEqual(8);
    expect(response.results.filter((entry) => entry.kind === 'file').length).toBeLessThanOrEqual(4);
    expect(response.results.filter((entry) => entry.kind === 'app').length).toBeLessThanOrEqual(6);
    expect(response.instant).not.toBeNull();
    if (response.instant?.kind === 'match') {
      expect(response.instant.match.kind).toBe('game');
    }
  });
});

describe('recherche intelligente dans l’interface', () => {
  async function openPalette() {
    const user = userEvent.setup();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await screen.findByRole('dialog', { name: 'Recherche rapide' });
    return user;
  }

  it('affiche la carte instantanée en tête, copie un calcul et démarre un minuteur', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });
    await openPalette();
    const input = screen.getByRole('combobox');

    // Calcul : carte tout en haut de la liste.
    fireEvent.change(input, { target: { value: '12×4' } });
    const card = await screen.findByTestId('instant-result-card');
    const list = screen.getByRole('listbox', { name: 'Résultats' });
    expect(list.firstElementChild).toBe(card);
    expect(card).toHaveTextContent('Résultat instantané');
    expect(card).toHaveTextContent('Calcul');
    expect(screen.getByTestId('instant-calculation-result')).toHaveTextContent('= 48');

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    await user.click(within(card).getByRole('button', { name: 'Copier le résultat' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('48'));
    expect(await screen.findByText('Résultat copié')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledTimes(1);
    delete (navigator as unknown as { clipboard?: unknown }).clipboard;

    // Minuteur : démarre réellement le widget et ferme la recherche.
    fireEvent.change(input, { target: { value: 'timer 5 min' } });
    const timerCard = await screen.findByTestId('instant-result-card');
    expect(timerCard).toHaveTextContent('Minuteur 5 min');
    expect(timerCard).toHaveTextContent('Minuteur');
    await user.click(within(timerCard).getByRole('button', { name: 'Démarrer le minuteur' }));
    expect(await screen.findByText('Minuteur démarré')).toBeInTheDocument();
    const timer = useWidgetStore.getState().instances.find((instance) => instance.type === 'timer');
    expect(timer?.config.seconds).toBe(300);
    expect(timer?.config.running).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Recherche rapide' })).not.toBeInTheDocument();
  });

  it('ouvre une application, ajoute un widget, lance un jeu et exécute les commandes avec confirmation pour les actions sensibles', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });

    // Meilleur résultat : application Boutique ouverte en un clic.
    await openPalette();
    let input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'boutique' } });
    let card = await screen.findByTestId('instant-result-card');
    expect(card).toHaveTextContent('Meilleur résultat');
    expect(card).toHaveTextContent('Boutique');
    await user.click(within(card).getByRole('button', { name: 'Ouvrir' }));
    await waitFor(() => expect(window.location.hash).toContain('/shop'));
    expect(await screen.findByRole('heading', { name: 'Boutique de personnalisation' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Recherche rapide' })).not.toBeInTheDocument();

    // Widget : ajout réel à l'accueil.
    await openPalette();
    input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'calendrier' } });
    card = await screen.findByTestId('instant-result-card');
    expect(card).toHaveTextContent('Calendrier');
    await user.click(within(card).getByRole('button', { name: 'Ajouter à l’accueil' }));
    expect(await screen.findByText('Widget ajouté à l’accueil')).toBeInTheDocument();
    expect(useWidgetStore.getState().instances.some((instance) => instance.type === 'calendar')).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Recherche rapide' })).not.toBeInTheDocument();

    // Jeu : lancement via l'action rapide (compte à rebours réel).
    await openPalette();
    input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'cyber' } });
    card = await screen.findByTestId('instant-result-card');
    expect(card).toHaveTextContent('Cyber Quest');
    await user.click(within(card).getByRole('button', { name: 'Lancer le jeu' }));
    expect(await screen.findByRole('dialog', { name: /Cyber Quest/i })).toBeInTheDocument();
    expect(screen.getByText(/Lancement dans/)).toBeInTheDocument();
    // Annule le compte à rebours pour ne pas lancer de processus dans le test.
    const cancel = screen.queryByRole('button', { name: /Annuler/i });
    if (cancel) await user.click(cancel);

    // Commande non sensible : mode Lite immédiat.
    await openPalette();
    input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'lite' } });
    card = await screen.findByTestId('instant-result-card');
    expect(card).toHaveTextContent('Basculer le mode Lite');
    expect(card).toHaveTextContent('Commande');
    await user.click(within(card).getByRole('button', { name: 'Exécuter' }));
    expect(useLiteStore.getState().mode).toBe('manual');
    expect(await screen.findByText('Mode Lite activé')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Recherche rapide' })).not.toBeInTheDocument();

    // Commande sensible : confirmation obligatoire avant réinitialisation des widgets.
    useWidgetStore.getState().addWidget('calendar');
    expect(useWidgetStore.getState().instances.some((instance) => instance.type === 'calendar')).toBe(true);
    await openPalette();
    input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'réinitialiser widgets' } });
    card = await screen.findByTestId('instant-result-card');
    expect(card).toHaveTextContent('Réinitialiser les widgets');
    await user.click(within(card).getByRole('button', { name: 'Exécuter' }));
    let confirm = await screen.findByRole('dialog', { name: /Confirmer : Réinitialiser les widgets/ });
    // Refuser : rien ne change.
    await user.click(within(confirm).getByRole('button', { name: 'Annuler' }));
    expect(useWidgetStore.getState().instances.some((instance) => instance.type === 'calendar')).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Recherche rapide' })).toBeInTheDocument();
    // Confirmer : les widgets par défaut reviennent.
    await user.click(within(card).getByRole('button', { name: 'Exécuter' }));
    confirm = await screen.findByRole('dialog', { name: /Confirmer : Réinitialiser les widgets/ });
    await user.click(within(confirm).getByRole('button', { name: 'Confirmer' }));
    expect(await screen.findByText('Widgets réinitialisés')).toBeInTheDocument();
    expect(useWidgetStore.getState().instances.map((instance) => instance.type)).toEqual(['clock', 'quickNotes']);
    expect(screen.queryByRole('dialog', { name: 'Recherche rapide' })).not.toBeInTheDocument();

    // Commande sensible : vider les notifications lues, sur confirmation.
    await openPalette();
    input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'vider notifications' } });
    card = await screen.findByTestId('instant-result-card');
    expect(card).toHaveTextContent('Vider les notifications lues');
    await user.click(within(card).getByRole('button', { name: 'Exécuter' }));
    confirm = await screen.findByRole('dialog', { name: /Confirmer : Vider les notifications lues/ });
    await user.click(within(confirm).getByRole('button', { name: 'Confirmer' }));
    await waitFor(() =>
      expect(useNotificationsStore.getState().items.map((item) => item.id)).toEqual(['notif-unread']),
    );
  });

  it('affiche les résultats classiques (application, jeu, fichier) sous la carte et copie le chemin d’un fichier', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });
    await openPalette();
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'game.exe' } });
    const card = await screen.findByTestId('instant-result-card');
    expect(card).toHaveTextContent('game.exe');
    expect(card).toHaveTextContent('Copier le chemin');

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    await user.click(within(card).getByRole('button', { name: 'Copier le chemin' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('C:\\Games\\CyberQuest\\game.exe'));
    expect(await screen.findByText('Chemin copié')).toBeInTheDocument();
    delete (navigator as unknown as { clipboard?: unknown }).clipboard;

    // Liste classique : options accessibles au clavier et à la souris.
    await openPalette();
    const input2 = screen.getByRole('combobox');
    fireEvent.change(input2, { target: { value: 'bibliothèque' } });
    const options = screen.getAllByRole('option');
    expect(options.length).toBeGreaterThan(0);
    expect(options[0]).toHaveTextContent(/Ma bibliothèque/i);
    await user.click(options[0]);
    await waitFor(() => expect(window.location.hash).toContain('/library'));
  });
});
