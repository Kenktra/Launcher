import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import {
  LIBRARY_LAYOUT_STORAGE_KEY,
  applyLayoutOrder,
  defaultLayout,
  useLibraryLayoutStore,
  type LibraryLayout,
} from '@/launcher/library/layoutStore';
import type { LocalGame, LocalProfile } from '@/launcher/types';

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

const GAMES = [
  game('g1', 'Alpha Quest', { favorite: true }),
  game('g2', 'Beta Racer', { playtimeSeconds: 1800 }),
  game('g3', 'Gamma Tactics'),
];

function resetLayout(layout?: Partial<LibraryLayout>) {
  const base = { ...defaultLayout('Ma disposition'), ...layout };
  useLibraryLayoutStore.setState({ layouts: [base], activeLayoutId: base.id });
  return base;
}

function seedLauncher() {
  useLauncherStore.setState({
    ready: true,
    loading: false,
    profile,
    accounts: [profile],
    locked: false,
    games: GAMES,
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
  seedLauncher();
  resetLayout();
});

describe('dispositions de bibliothèque', () => {
  it('enregistre, duplique, renomme et supprime des dispositions', () => {
    const store = useLibraryLayoutStore.getState();
    const initialId = store.activeLayoutId;
    const created = store.createLayout('Soirée', true);
    expect(created).toBeTruthy();
    expect(useLibraryLayoutStore.getState().layouts).toHaveLength(2);
    expect(useLibraryLayoutStore.getState().activeLayoutId).toBe(created);
    // Doublon de nom refusé.
    expect(useLibraryLayoutStore.getState().createLayout('Soirée')).toBeNull();

    useLibraryLayoutStore.getState().setView('list');
    useLibraryLayoutStore.getState().setCardSize('sm');
    useLibraryLayoutStore.getState().toggleInfo('playtime');
    const active = useLibraryLayoutStore.getState().layouts.find((layout) => layout.id === created)!;
    expect(active.view).toBe('list');
    expect(active.cardSize).toBe('sm');
    expect(active.info.playtime).toBe(false);

    useLibraryLayoutStore.getState().renameLayout(created!, 'Soirée rétro');
    expect(useLibraryLayoutStore.getState().layouts.find((layout) => layout.id === created)?.name).toBe('Soirée rétro');

    const copy = useLibraryLayoutStore.getState().duplicateLayout(created!, 'Copie');
    expect(copy).toBeTruthy();
    expect(useLibraryLayoutStore.getState().layouts).toHaveLength(3);

    useLibraryLayoutStore.getState().deleteLayout(created!);
    expect(useLibraryLayoutStore.getState().layouts).toHaveLength(2);
    useLibraryLayoutStore.getState().deleteLayout(copy!);
    useLibraryLayoutStore.getState().deleteLayout(initialId);
    // La dernière disposition ne peut pas être supprimée.
    expect(useLibraryLayoutStore.getState().layouts).toHaveLength(1);
    expect(window.localStorage.getItem(LIBRARY_LAYOUT_STORAGE_KEY)).toContain('layouts');
  });

  it('épingle, masque, réordonne et applique l’ordre personnalisé', () => {
    const store = useLibraryLayoutStore.getState();
    store.togglePinned('g3');
    store.togglePinned('g1');
    store.hideGame('g2');
    let layout = useLibraryLayoutStore.getState().layouts[0];
    expect(layout.pinned).toEqual(['g3', 'g1']);
    expect(layout.hidden).toEqual(['g2']);

    const ordered = applyLayoutOrder(GAMES, layout, false);
    expect(ordered.map((item) => item.id)).toEqual(['g3', 'g1', 'g2']);

    useLibraryLayoutStore.getState().reorder(['g2', 'g1', 'g3']);
    layout = useLibraryLayoutStore.getState().layouts[0];
    const custom = applyLayoutOrder(GAMES, layout, true);
    // Les épinglés restent devant, dans leur ordre d'épinglage.
    expect(custom.map((item) => item.id)).toEqual(['g3', 'g1', 'g2']);

    useLibraryLayoutStore.getState().togglePinned('g3');
    useLibraryLayoutStore.getState().togglePinned('g1');
    layout = useLibraryLayoutStore.getState().layouts[0];
    expect(applyLayoutOrder(GAMES, layout, true).map((item) => item.id)).toEqual(['g2', 'g1', 'g3']);

    useLibraryLayoutStore.getState().moveGame('g3', 'up', ['g2', 'g1', 'g3']);
    expect(useLibraryLayoutStore.getState().layouts[0].order).toEqual(['g2', 'g3', 'g1']);

    useLibraryLayoutStore.getState().unhideGame('g2');
    expect(useLibraryLayoutStore.getState().layouts[0].hidden).toEqual([]);
  });
});

describe('bibliothèque personnalisable (interface)', () => {
  it('affiche la vue pochettes compacte et permet de changer vue, taille et disposition', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/library';
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Ma bibliothèque/i })).toBeInTheDocument();

    const covers = await screen.findByTestId('library-covers');
    expect(within(covers).getByRole('article', { name: 'Alpha Quest' })).toBeInTheDocument();
    expect(within(covers).getAllByRole('article')).toHaveLength(3);

    // Changer de vue.
    await user.click(screen.getByRole('button', { name: 'Vue Cartes' }));
    expect(screen.queryByTestId('library-covers')).not.toBeInTheDocument();
    expect(screen.getAllByRole('article', { name: /Alpha Quest|Beta Racer|Gamma Tactics/ }).length).toBe(3);
    await user.click(screen.getByRole('button', { name: 'Vue Liste' }));
    expect(screen.queryByTestId('library-covers')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Vue Pochettes' }));
    expect(screen.getByTestId('library-covers')).toBeInTheDocument();

    // Taille des cartes.
    await user.click(screen.getByRole('button', { name: 'Taille petite' }));
    expect(useLibraryLayoutStore.getState().layouts[0].cardSize).toBe('sm');

    // Informations affichées.
    await user.click(screen.getByRole('button', { name: 'Temps de jeu' }));
    expect(useLibraryLayoutStore.getState().layouts[0].info.playtime).toBe(false);

    // Enregistrer une nouvelle disposition.
    await user.click(screen.getByRole('button', { name: /Enregistrer$/ }));
    await user.type(screen.getByLabelText('Nom de la nouvelle disposition'), 'Soirée');
    await user.click(screen.getByRole('button', { name: 'Enregistrer la disposition' }));
    expect(useLibraryLayoutStore.getState().layouts.map((item) => item.name)).toContain('Soirée');
    expect(useLibraryLayoutStore.getState().layouts).toHaveLength(2);
  });

  it('épingle, masque et réorganise les jeux', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/library';
    render(<App />);
    await screen.findByTestId('library-covers');

    await user.click(screen.getByRole('button', { name: 'Épingler Alpha Quest' }));
    expect(useLibraryLayoutStore.getState().layouts[0].pinned).toEqual(['g1']);
    expect(screen.getByRole('button', { name: 'Désépingler Alpha Quest' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Masquer Beta Racer' }));
    expect(useLibraryLayoutStore.getState().layouts[0].hidden).toEqual(['g2']);
    expect(screen.queryByRole('article', { name: 'Beta Racer' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Afficher les jeux masqués \(1\)/ }));
    expect(screen.getByRole('article', { name: 'Beta Racer' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Afficher Beta Racer' }));
    expect(useLibraryLayoutStore.getState().layouts[0].hidden).toEqual([]);

    // Réorganisation : passer Gamma Tactics avant Beta Racer.
    await user.click(screen.getByRole('button', { name: 'Réorganiser' }));
    const covers = screen.getByTestId('library-covers');
    const articles = within(covers).getAllByRole('article');
    expect(articles.map((item) => item.getAttribute('aria-label'))).toEqual(['Alpha Quest', 'Beta Racer', 'Gamma Tactics']);
    await user.click(screen.getByRole('button', { name: 'Monter Gamma Tactics' }));
    const after = within(screen.getByTestId('library-covers')).getAllByRole('article');
    expect(after.map((item) => item.getAttribute('aria-label'))).toEqual(['Alpha Quest', 'Gamma Tactics', 'Beta Racer']);
    expect(useLibraryLayoutStore.getState().layouts[0].order).toEqual(['g1', 'g3', 'g2']);
  });

  it('affiche les jeux épinglés sur l’accueil et masque les jeux cachés', async () => {
    resetLayout({ pinned: ['g2'], hidden: ['g3'] });
    window.location.hash = '#/';
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Bienvenue, Boss/i })).toBeInTheDocument();
    const pinnedShelf = screen.getByLabelText('Jeux épinglés');
    expect(within(pinnedShelf).getByText('Beta Racer')).toBeInTheDocument();
    const recentShelf = screen.getByLabelText('Jeux récents');
    expect(within(recentShelf).queryByText('Gamma Tactics')).not.toBeInTheDocument();
  });
});
