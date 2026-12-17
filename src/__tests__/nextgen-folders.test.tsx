import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { useWidgetStore, type WidgetInstance } from '@/launcher/widgets/store';
import { shortcutApp } from '@/launcher/widgets/catalog';
import { AppFolderIcon } from '@/launcher/widgets/AppFolderIcon';
import { usePreferencesStore } from '@/launcher/preferences';
import { useLiteStore } from '@/launcher/lite/store';
import { useProfileStore } from '@/launcher/profiles/store';
import { builtinProfiles } from '@/launcher/profiles/types';
import { useToastStore } from '@/stores/toastStore';
import type { LocalProfile } from '@/launcher/types';

const player: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
};

const APPS = ['library', 'catalog', 'downloads']
  .map((id) => shortcutApp(id))
  .filter((app): app is NonNullable<typeof app> => Boolean(app));

function shortcutsWidget(config: Record<string, unknown> = {}): WidgetInstance {
  return {
    id: 'widget-shortcuts',
    type: 'shortcuts',
    w: 4,
    h: 2,
    config: { apps: ['library', 'catalog', 'downloads', 'scanner'], ...config },
  };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
  resetLocalCommunityStorage();
  useCommunityStore.getState().reset();
  usePreferencesStore.getState().resetAll();
  useLiteStore.getState().resetLite();
  useProfileStore.setState({ profiles: builtinProfiles(), activeProfileId: 'custom' });
  useToastStore.setState({ toasts: [] });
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
  useWidgetStore.setState({ instances: [shortcutsWidget()], community: [] });
});

describe('icône de dossier d’applications', () => {
  it('affiche le logo de l’application principale et un minuscule indicateur de coin', () => {
    const PrimaryIcon = APPS[0].icon;
    const { container } = render(
      <MemoryRouter>
        <AppFolderIcon apps={APPS} name="Jeux" />
        <PrimaryIcon data-testid="primary-reference" />
      </MemoryRouter>,
    );
    const button = screen.getByRole('button', { name: 'Dossier Jeux — 3 applications' });
    // Un seul logo : celui de l'application principale (Bibliothèque).
    const icons = button.querySelectorAll('svg');
    expect(icons).toHaveLength(1);
    expect(icons[0].innerHTML).toBe(screen.getByTestId('primary-reference').innerHTML);
    // Libellé du dossier et indicateur minuscule dans un coin, sans icône supplémentaire.
    expect(button).toHaveTextContent('Jeux');
    const indicator = within(button).getByTestId('folder-indicator');
    expect(indicator).toHaveAttribute('aria-hidden', 'true');
    expect(indicator.className).toContain('h-2.5');
    expect(indicator.className).toContain('w-2.5');
    expect(indicator.querySelector('svg')).toBeNull();
    expect(indicator.className).toContain('-bottom-1');
    expect(indicator.className).toContain('-right-1');
    expect(button).toHaveAttribute('title', 'Dossier Jeux · 3 applications : Bibliothèque, Catalogue, Téléchargements');
    expect(container.querySelectorAll('[data-testid="folder-indicator"]')).toHaveLength(1);
  });

  it('explique le contenu au survol ou au focus et ouvre la liste au clic', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AppFolderIcon apps={APPS} name="Jeux" />
      </MemoryRouter>,
    );
    const button = screen.getByRole('button', { name: 'Dossier Jeux — 3 applications' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.mouseEnter(button);
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveTextContent('Dossier · 3 applications');
    expect(tooltip).toHaveTextContent('Bibliothèque, Catalogue, Téléchargements');
    expect(button).toHaveAttribute('aria-describedby', tooltip.id);
    fireEvent.mouseLeave(button);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.focus(button);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.blur(button);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('menu', { name: 'Applications du dossier Jeux' });
    expect(menu).toHaveTextContent('Dossier Jeux · 3 applications');
    const items = within(menu).getAllByRole('menuitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('Bibliothèque');
    expect(items[0]).toHaveAttribute('href', '/library');
    expect(items[1]).toHaveAttribute('href', '/catalog');
    expect(items[2]).toHaveAttribute('href', '/downloads');

    // Échap referme le dossier.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Un clic à l'extérieur referme aussi.
    await user.click(button);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('peut déléguer l’ouverture d’une application du dossier', async () => {
    const user = userEvent.setup();
    const onOpenApp = vi.fn();
    render(
      <MemoryRouter>
        <AppFolderIcon apps={APPS} name="Outils" onOpenApp={onOpenApp} />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Dossier Outils — 3 applications' }));
    const menu = screen.getByRole('menu', { name: 'Applications du dossier Outils' });
    await user.click(within(menu).getByRole('menuitem', { name: /Catalogue/ }));
    expect(onOpenApp).toHaveBeenCalledTimes(1);
    expect(onOpenApp.mock.calls[0][0]).toMatchObject({ id: 'catalog', to: '/catalog' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('dossiers dans le widget Raccourcis', () => {
  it('regroupe des applications via la configuration, affiche le logo principal et persiste', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });
    const article = screen.getByRole('article', { name: 'Widget Raccourcis vers les applications' });
    // Avant configuration : quatre raccourcis simples, aucun dossier.
    expect(within(article).queryByRole('button', { name: /^Dossier / })).not.toBeInTheDocument();
    expect(within(article).getAllByRole('link')).toHaveLength(4);

    await user.click(
      within(article).getByRole('button', { name: 'Configurer Raccourcis vers les applications' }),
    );
    const createButton = within(article).getByRole('button', { name: 'Créer le dossier' });
    expect(createButton).toBeDisabled();

    await user.click(within(article).getByLabelText('Inclure Bibliothèque dans le dossier'));
    expect(createButton).toBeDisabled();
    await user.click(within(article).getByLabelText('Inclure Catalogue dans le dossier'));
    expect(createButton).toBeEnabled();
    await user.type(within(article).getByLabelText('Nom du dossier d’applications'), 'Jeux');
    await user.click(createButton);

    const configured = useWidgetStore.getState().instances.find((entry) => entry.id === 'widget-shortcuts')!;
    expect(configured.config.folders).toEqual([{ name: 'Jeux', apps: ['library', 'catalog'] }]);
    expect(window.localStorage.getItem('gl.launcher.widgets.v1')).toContain('Jeux');

    // Ferme la configuration : le contenu du widget réapparaît avec le dossier.
    await user.click(
      within(article).getByRole('button', { name: 'Configurer Raccourcis vers les applications' }),
    );
    // Le dossier remplace les deux icônes : logo principal + minuscule indicateur.
    const folderButton = await within(article).findByRole('button', {
      name: 'Dossier Jeux — 2 applications',
    });
    expect(within(folderButton).getByTestId('folder-indicator')).toBeInTheDocument();
    expect(folderButton.querySelectorAll('svg')).toHaveLength(1);
    // Les applications groupées ne sont plus affichées seules.
    const standaloneLinks = within(article)
      .getAllByRole('link')
      .filter((link) => !link.closest('[role="menu"]'));
    expect(standaloneLinks.map((link) => link.getAttribute('title'))).toEqual([
      'Téléchargements — Installés',
      'Scanner — Analyser',
    ]);

    // Vérifie les infos au survol et au clic.
    fireEvent.mouseEnter(folderButton);
    expect(within(article).getByRole('tooltip')).toHaveTextContent('Dossier · 2 applications');
    expect(within(article).getByRole('tooltip')).toHaveTextContent('Bibliothèque, Catalogue');
    fireEvent.mouseLeave(folderButton);
    await user.click(folderButton);
    const menu = within(article).getByRole('menu', { name: 'Applications du dossier Jeux' });
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(2);
    expect(within(menu).getByRole('menuitem', { name: /Bibliothèque/ })).toHaveAttribute('href', '#/library');
    await user.click(within(menu).getByRole('menuitem', { name: /Catalogue/ }));
    // Le clic navigue réellement vers le catalogue.
    expect(await screen.findByRole('heading', { name: /Catalogue/i })).toBeInTheDocument();

    // Revenir à l'accueil : le dossier est toujours là (persistance en mémoire + stockage).
    window.location.hash = '#/';
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });
    const articleAfter = await screen.findByRole('article', {
      name: 'Widget Raccourcis vers les applications',
    });
    expect(
      within(articleAfter).getByRole('button', { name: 'Dossier Jeux — 2 applications' }),
    ).toBeInTheDocument();

    // Supprimer le dossier restaure les deux icônes séparées.
    await user.click(
      within(articleAfter).getByRole('button', { name: 'Configurer Raccourcis vers les applications' }),
    );
    await user.click(within(articleAfter).getByRole('button', { name: 'Supprimer le dossier Jeux' }));
    expect(useWidgetStore.getState().instances[0].config.folders).toEqual([]);
    // Ferme la configuration : les quatre raccourcis simples sont de retour.
    await user.click(
      within(articleAfter).getByRole('button', { name: 'Configurer Raccourcis vers les applications' }),
    );
    expect(
      within(articleAfter).queryByRole('button', { name: /^Dossier / }),
    ).not.toBeInTheDocument();
    expect(
      within(articleAfter)
        .getAllByRole('link')
        .filter((link) => !link.closest('[role="menu"]')),
    ).toHaveLength(4);
  });

  it('ignore les dossiers invalides ou réduits à une seule application', async () => {
    useWidgetStore.setState({
      instances: [
        shortcutsWidget({
          folders: [
            { name: 'Trop petit', apps: ['library'] },
            { name: 'Avec inconnu', apps: ['catalog', 'application-inconnue'] },
            'pas un objet',
            { name: 'Valide', apps: ['downloads', 'scanner', 'bibliotheque-bis'] },
          ],
        }),
      ],
      community: [],
    });
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });
    const article = screen.getByRole('article', { name: 'Widget Raccourcis vers les applications' });
    const folder = within(article).getByRole('button', { name: 'Dossier Valide — 2 applications' });
    expect(folder).toBeInTheDocument();
    expect(within(article).queryByRole('button', { name: /Trop petit/ })).not.toBeInTheDocument();
    expect(within(article).queryByRole('button', { name: /Avec inconnu/ })).not.toBeInTheDocument();
    // Les applications non groupées restent affichées séparément.
    const standaloneTitles = within(article)
      .getAllByRole('link')
      .filter((link) => !link.closest('[role="menu"]'))
      .map((link) => link.getAttribute('title'));
    expect(standaloneTitles).toEqual(['Bibliothèque — Tes jeux', 'Catalogue — Découvrir']);
  });
});
