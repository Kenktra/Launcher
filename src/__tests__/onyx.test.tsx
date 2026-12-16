import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { GameRowCard } from '@/launcher/components/GameRow';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { OnyxBubble, OnyxMascot } from '@/launcher/mascot/OnyxMascot';
import {
  ONYX_MESSAGES,
  ONYX_MESSAGE_STORAGE_KEY,
  nextOnyxMessage,
  resetOnyxMessagesForTests,
  type OnyxContext,
} from '@/launcher/mascot/onyxMessages';
import type { LocalGame, LocalProfile } from '@/launcher/types';

const root = resolve(import.meta.dirname, '../..');

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

const profile: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
};

const game = (id: string, title: string, overrides: Partial<LocalGame> = {}): LocalGame => ({
  id,
  title,
  platform: 'windows',
  deviceId: 'device-test',
  favorite: false,
  addedAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  lastLaunchedAt: '2026-12-10T10:00:00.000Z',
  playtimeSeconds: 7200,
  metadata: { path: `C:/Games/${title}.exe` },
  ...overrides,
});

const GAMES: LocalGame[] = [
  game('g1', 'Test Game', { favorite: true }),
  game('g2', 'Second Game', { playtimeSeconds: 1800, lastLaunchedAt: null }),
];

function seedLauncher(nextProfile: LocalProfile | null = profile, games: LocalGame[] = GAMES) {
  useLauncherStore.setState({
    ready: true,
    loading: false,
    profile: nextProfile,
    accounts: nextProfile ? [nextProfile] : [],
    locked: false,
    games,
    scanGames: [],
    scanProgress: null,
    scanSummary: null,
    scanning: false,
    error: null,
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
  resetLocalCommunityStorage();
  useCommunityStore.getState().reset();
  resetOnyxMessagesForTests();
  seedLauncher();
});

describe('identité Onyx Boot', () => {
  it('fournit le logo officiel, les icônes et les métadonnées Onyx Boot', () => {
    for (const file of [
      'public/brand/onyx-mark.svg',
      'public/brand/onyx-logo.svg',
      'public/brand/onyx-mark.png',
      'public/brand/onyx-emblem.png',
      'public/favicon.svg',
      'brand/onyx-icon-source.png',
      'apps/desktop/src-tauri/icons/icon.ico',
      'apps/desktop/src-tauri/icons/icon.icns',
      'apps/desktop/src-tauri/icons/icon.png',
      'apps/desktop/src-tauri/icons/32x32.png',
      'apps/desktop/src-tauri/icons/128x128.png',
    ]) {
      expect(existsSync(resolve(root, file)), `${file} doit exister`).toBe(true);
    }
    const mark = readFileSync(resolve(root, 'public/brand/onyx-mark.svg'), 'utf8');
    expect(mark).toContain('aria-label="Onyx Boot"');
    expect(mark).toContain('<polygon');
    // Le logo n'est ni déformé ni remplacé par un texte : viewBox carré.
    expect(mark).toContain('viewBox="0 0 1024 1024"');

    const html = readFileSync(resolve(root, 'index.html'), 'utf8');
    expect(html).toContain('<title>Onyx Boot</title>');
    expect(html).toContain('rel="icon"');
    expect(html).toContain('application-name" content="Onyx Boot"');

    const config = JSON.parse(
      readFileSync(resolve(root, 'apps/desktop/src-tauri/tauri.conf.json'), 'utf8'),
    ) as {
      productName: string;
      identifier: string;
      app: { windows: { title: string }[] };
      bundle: { publisher: string; copyright: string; windows: { nsis: { startMenuFolder: string } } };
    };
    expect(config.productName).toBe('Onyx Boot');
    expect(config.app.windows[0].title).toBe('Onyx Boot');
    expect(config.bundle.publisher).toBe('Onyx');
    expect(config.bundle.copyright).toContain('Onyx');
    expect(config.bundle.windows.nsis.startMenuFolder).toBe('Onyx Boot');
    // L'identifiant technique reste inchangé pour préserver les installations existantes.
    expect(config.identifier).toBe('com.gamelauncher.app');

    const hostConfig = JSON.parse(
      readFileSync(resolve(root, 'apps/desktop/src-tauri/tauri.host-test.conf.json'), 'utf8'),
    ) as { productName: string; identifier: string };
    expect(hostConfig.productName).toBe('Onyx Boot Host Test');
    expect(hostConfig.identifier).toBe('com.gamelauncher.hosttest');

    const readme = readFileSync(resolve(root, 'README.md'), 'utf8');
    expect(readme).toContain('Onyx Boot');
    expect(readme).toContain('OnyxBoot-windows-x64-setup.exe');
    expect(readme).not.toContain('Game Launcher —');
  });

  it('affiche Onyx Boot, le logo et la mascotte à l’accueil', async () => {
    window.location.hash = '#/';
    render(<App />);
    expect(
      await screen.findByRole('heading', { level: 1, name: /Bienvenue, Boss/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Game Launcher/)).not.toBeInTheDocument();
    expect(document.querySelector('img[src="/brand/onyx-mark.svg"]')).not.toBeNull();
    expect(screen.getAllByText('Onyx Boot').length).toBeGreaterThan(0);

    const homeLine = document.querySelector('[data-onyx-context="home"], [data-onyx-context="homeEmpty"]');
    expect(homeLine).not.toBeNull();
    expect(homeLine?.textContent ?? '').toContain('Boss');
    expect(document.querySelector('svg.onyx-mascot')).not.toBeNull();

    // Accueil allégé : reprise, accès rapides, activité concise — plus de tableau de bord surchargé.
    expect(screen.getByRole('heading', { name: 'Reprendre' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Accès rapides' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Activité' })).toBeInTheDocument();
    expect(screen.queryByText('Nouveautés ce mois')).not.toBeInTheDocument();
    expect(screen.queryByText('Activité des amis')).not.toBeInTheDocument();
    expect(screen.queryByText(/Ton tableau de bord/i)).not.toBeInTheDocument();

    // Rangée horizontale de jeux récents.
    const shelf = screen.getByLabelText('Jeux récents');
    expect(within(shelf).getByText('Test Game')).toBeInTheDocument();
    expect(shelf.querySelectorAll('article.game-row').length).toBe(2);

    // Navigation vers les nouveaux espaces.
    const nav = screen.getAllByRole('navigation')[0];
    expect(within(nav).getByRole('link', { name: 'Scanner intelligent' })).toHaveAttribute('href', '#/scanner');
    expect(within(nav).getByRole('link', { name: 'Publier un jeu' })).toHaveAttribute('href', '#/publish');
    expect(within(nav).getByRole('link', { name: 'DLC & contenus' })).toHaveAttribute('href', '#/dlcs');
  });

  it('affiche la mascotte et le nom Onyx Boot à la bienvenue et à la connexion', async () => {
    seedLauncher(null, []);
    window.location.hash = '#/welcome';
    const { unmount } = render(<App />);
    expect(await screen.findByRole('heading', { name: /Crée ton compte local/i })).toBeInTheDocument();
    expect(screen.getByText('Onyx Boot')).toBeInTheDocument();
    const welcome = document.querySelector('[data-onyx-context="welcome"]');
    expect(welcome?.textContent ?? '').toContain('Boss');
    expect(welcome?.querySelector('svg.onyx-mascot')).not.toBeNull();
    unmount();

    useLauncherStore.setState({ locked: true, profile, accounts: [profile] });
    window.location.hash = '#/login';
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Bon retour, Buffy/i })).toBeInTheDocument();
    expect(screen.getByText('Onyx Boot')).toBeInTheDocument();
    const login = document.querySelector('[data-onyx-context="login"]');
    expect(login?.textContent ?? '').toContain('Boss');
  });
});

describe('mascotte Onyx et messages contextuels', () => {
  it('appelle toujours l’utilisateur « Boss » et varie les messages sans répétition immédiate', () => {
    const contexts = Object.keys(ONYX_MESSAGES) as OnyxContext[];
    expect(contexts.length).toBeGreaterThanOrEqual(15);
    for (const context of contexts) {
      const pool = ONYX_MESSAGES[context];
      expect(pool.length, `${context} doit avoir plusieurs variantes`).toBeGreaterThanOrEqual(2);
      for (const line of pool) expect(line.text, `${context}`).toContain('Boss');
    }

    const storage = memoryStorage();
    let previous = '';
    const seen = new Set<string>();
    const rolls = [0.1, 0.4, 0.6, 0.85, 0.2, 0.55, 0.9, 0.3];
    for (let index = 0; index < rolls.length; index += 1) {
      const line = nextOnyxMessage('home', undefined, { storage, random: () => rolls[index] });
      expect(line.text).toContain('Boss');
      expect(line.text).not.toBe(previous);
      previous = line.text;
      seen.add(line.text);
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
    expect(storage.getItem(ONYX_MESSAGE_STORAGE_KEY)).toContain('home');

    const scan = nextOnyxMessage(
      'scanDone',
      { count: 12, games: 4, unknown: 3 },
      { storage, random: () => 0 },
    );
    expect(scan.text).toContain('Boss');
    expect(scan.text).toContain('12');
    expect(scan.text).not.toContain('{count}');

    resetOnyxMessagesForTests(storage);
    expect(storage.getItem(ONYX_MESSAGE_STORAGE_KEY)).toBeNull();
  });

  it('rend la mascotte avec plusieurs expressions et un message contextuel', () => {
    const { container } = render(
      <div>
        <OnyxMascot expression="happy" pose="wave" title="Onyx" />
        <OnyxMascot expression="alert" pose="scan" title="Onyx en alerte" />
        <OnyxBubble context="downloads" />
      </div>,
    );
    expect(screen.getByRole('img', { name: 'Onyx' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Onyx en alerte' })).toBeInTheDocument();
    expect(container.querySelectorAll('svg.onyx-mascot').length).toBe(3);
    const bubble = container.querySelector('[data-onyx-context="downloads"]');
    expect(bubble?.textContent ?? '').toContain('Boss');
  });
});

describe('présentation horizontale des jeux', () => {
  it('rend une carte horizontale avec pochette, informations et actions', () => {
    const target = GAMES[0];
    render(
      <MemoryRouter>
        <GameRowCard
          game={target}
          onLaunch={() => undefined}
          onToggleFavorite={() => undefined}
          onRemove={() => undefined}
          onSetCover={() => undefined}
          collection={{ active: false, onToggle: () => undefined }}
        />
      </MemoryRouter>,
    );
    const card = screen.getByRole('article', { name: 'Test Game' });
    expect(card.className).toContain('game-row');
    expect(within(card).getByRole('button', { name: 'Lancer Test Game' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Retirer des favoris' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Changer la jaquette de Test Game' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Retirer Test Game de la bibliothèque' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /Ajouter à la collection/i })).toBeInTheDocument();
    expect(within(card).getByText('2 h 00')).toBeInTheDocument();
  });
});
