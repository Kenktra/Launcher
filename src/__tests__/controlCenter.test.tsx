import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import {
  ACCOUNT_PREFERENCES_STORAGE_KEY,
  useAccountPreferencesStore,
} from '@/launcher/accountPreferences';
import { useCustomizerStore } from '@/launcher/customizer/store';
import { DEFAULT_UI_CUSTOMIZATION } from '@/stores/themeStore';
import { useToastStore } from '@/stores/toastStore';
import {
  CONTROL_MODULES,
  MODULE_DATA_PREVIEWS,
  PLANNED_PERMISSIONS,
  PLANNED_ROLES,
  SERVER_CAPABILITIES,
  THEME_PRIORITY,
} from '@/launcher/controlCenter/model';
import { SERVER_FEATURE_PAGES } from '@/launcher/controlCenter/featurePages';
import { useEffectiveReducedMotion } from '@/launcher/useEffectiveReducedMotion';
import { ControlCenterOverviewPage } from '@/launcher/pages/controlCenter/OverviewPage';
import { ControlCenterModulesPage } from '@/launcher/pages/controlCenter/ModulesPage';
import { ControlCenterModulePage } from '@/launcher/pages/controlCenter/ModulePage';
import { ProgressPage } from '@/launcher/pages/progress';
import { ControlCenterThemesPage } from '@/launcher/pages/controlCenter/ThemesPage';
import { ControlCenterAccountsPage } from '@/launcher/pages/controlCenter/AccountsPage';
import { ControlCenterPreferencesPage } from '@/launcher/pages/controlCenter/PreferencesPage';
import { ControlCenterSystemPage } from '@/launcher/pages/controlCenter/SystemPage';
import { ControlCenterServerFeaturePage } from '@/launcher/pages/controlCenter/ServerFeaturePage';
import type { LocalGame, LocalProfile } from '@/launcher/types';

const profile: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2026-01-15T10:00:00.000Z',
};

const secondProfile: LocalProfile = {
  pseudo: 'Alex',
  displayName: 'Alex',
  createdAt: '2026-02-20T10:00:00.000Z',
};

const game: LocalGame = {
  id: 'game-1',
  title: 'Test Game',
  platform: 'windows',
  deviceId: 'test-device',
  favorite: true,
  addedAt: '2026-03-01T10:00:00.000Z',
  updatedAt: '2026-03-02T10:00:00.000Z',
  playtimeSeconds: 3720,
  metadata: { path: 'C:/Games/TestGame.exe' },
};

function resetAccountTheme() {
  useCustomizerStore.setState({
    activeAccount: 'buffy',
    accounts: {
      buffy: {
        initialized: true,
        selectedThemeId: 'neutral-gray',
        ui: DEFAULT_UI_CUSTOMIZATION,
        baseUi: { 'neutral-gray': DEFAULT_UI_CUSTOMIZATION },
        customThemes: [],
        baseOverrides: {},
      },
    },
    editing: false,
    draft: null,
    undoStack: [],
    redoStack: [],
    selectedKey: null,
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = '#/control-center/preferences';
  useLauncherStore.setState({
    ready: true,
    loading: false,
    profile,
    accounts: [profile, secondProfile],
    locked: false,
    games: [game],
    scanGames: [],
    scanProgress: null,
    scanSummary: null,
    scanning: false,
    error: null,
  });
  useAccountPreferencesStore.getState().resetAll();
  useToastStore.setState({ toasts: [] });
  resetAccountTheme();
});

describe('Centre de contrôle', () => {
  it('sépare les préférences par compte et les persiste localement', () => {
    const store = useAccountPreferencesStore.getState();
    expect(store.byAccount).toEqual({});

    store.update('Buffy', {
      compactNavigation: true,
      reducedMotion: true,
      notifications: { inApp: false },
    });

    const persisted = JSON.parse(
      window.localStorage.getItem(ACCOUNT_PREFERENCES_STORAGE_KEY) ?? '{}',
    ) as { version?: number; state?: { byAccount?: Record<string, unknown> } };
    expect(persisted.version).toBe(1);
    expect(persisted.state?.byAccount?.buffy).toMatchObject({
      compactNavigation: true,
      reducedMotion: true,
      notifications: { inApp: false },
    });
    expect(useAccountPreferencesStore.getState().byAccount.alex).toBeUndefined();

    store.update('Alex', { compactNavigation: true });
    expect(useAccountPreferencesStore.getState().byAccount.buffy).toMatchObject({
      reducedMotion: true,
      notifications: { inApp: false },
    });
    expect(useAccountPreferencesStore.getState().byAccount.alex).toMatchObject({
      compactNavigation: true,
      reducedMotion: false,
      notifications: { inApp: true },
    });

    store.reset('Buffy');
    expect(useAccountPreferencesStore.getState().byAccount.buffy).toBeUndefined();
  });

  it('applique les interrupteurs de préférences au compte courant', () => {
    render(
      <MemoryRouter>
        <ControlCenterPreferencesPage />
      </MemoryRouter>,
    );

    const compact = screen.getByRole('switch', { name: /Navigation compacte/i });
    expect(compact).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(compact);
    expect(compact).toHaveAttribute('aria-checked', 'true');
    expect(useAccountPreferencesStore.getState().byAccount.buffy.compactNavigation).toBe(true);

    const notifications = screen.getByRole('switch', {
      name: /Notifications dans l’application/i,
    });
    fireEvent.click(notifications);
    expect(useAccountPreferencesStore.getState().byAccount.buffy.notifications.inApp).toBe(false);
    expect(useAccountPreferencesStore.getState().byAccount.alex).toBeUndefined();
  });

  it('ouvre tous les modules et indique leur source de données', () => {
    render(
      <MemoryRouter>
        <ControlCenterModulesPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('19 modules actifs')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bibliothèque', level: 3 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ouvrir la page du module/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Activer le module/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByText('Non livré')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Rechercher un module'), {
      target: { value: 'messagerie' },
    });
    expect(screen.getByText(/1 module affiché sur 19/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Messagerie/i }));
    expect(screen.getAllByText('Données serveur').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: /Ouvrir la page du module/i })).toBeInTheDocument();
  });

  it('affiche un tableau vide et indisponible sur une page de module web', () => {
    render(
      <MemoryRouter initialEntries={['/control-center/modules/messaging']}>
        <Routes>
          <Route path="/control-center/modules/:moduleId" element={<ControlCenterModulePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Messagerie' })).toBeInTheDocument();
    expect(screen.getByText('Module actif · serveur')).toBeInTheDocument();
    expect(screen.getByText('Impossible de récupérer les données')).toBeInTheDocument();
    expect(screen.getByText('Conversation')).toBeInTheDocument();
    expect(screen.getByText('Serveur central non connecté')).toBeInTheDocument();
  });

  it('ouvre les modules Amis et Communauté sur leurs pages locales réelles', () => {
    render(
      <MemoryRouter initialEntries={['/control-center/modules/friends']}>
        <Routes>
          <Route path="/control-center/modules/:moduleId" element={<ControlCenterModulePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Amis' })).toBeInTheDocument();
    expect(screen.getByText('Module actif · local')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ouvrir \/friends/i })).toBeInTheDocument();
    expect(screen.queryByText('Impossible de récupérer les données')).not.toBeInTheDocument();
  });

  it('affiche les vraies statistiques locales sur une page de module', () => {
    render(
      <MemoryRouter initialEntries={['/control-center/modules/statistics']}>
        <Routes>
          <Route path="/control-center/modules/:moduleId" element={<ControlCenterModulePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Statistiques' })).toBeInTheDocument();
    expect(screen.getByText('Module actif · local')).toBeInTheDocument();
    expect(screen.getByText('Test Game')).toBeInTheDocument();
    expect(screen.getAllByText('1 h 02').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Réel · local')).toBeInTheDocument();
    expect(screen.queryByText('Impossible de récupérer les données')).not.toBeInTheDocument();
  });

  it('calcule la barre d’XP avec le temps de jeu local', () => {
    render(
      <MemoryRouter>
        <ProgressPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Ma progression' })).toBeInTheDocument();
    expect(screen.getByText('72 XP au total')).toBeInTheDocument();
    expect(screen.getByText('Niveau 1 · Débutant')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: /Progression vers le niveau/i }),
    ).toHaveAttribute('aria-valuenow', '72');
    expect(screen.getByText('Test Game')).toBeInTheDocument();
  });

  it('sélectionne et duplique un thème pour le compte local', () => {
    render(
      <MemoryRouter>
        <ControlCenterThemesPage />
      </MemoryRouter>,
    );

    const duplicateNeutral = screen.getByRole('button', {
      name: /Dupliquer le thème Neutral Gray/i,
    });
    fireEvent.click(duplicateNeutral);

    const account = useCustomizerStore.getState().accounts.buffy;
    expect(account.customThemes).toHaveLength(1);
    expect(account.selectedThemeId).toMatch(/^custom-/);

    const useButtons = screen.getAllByRole('button', { name: /^Utiliser le thème /i });
    fireEvent.click(useButtons[0]);
    expect(useCustomizerStore.getState().accounts.buffy.selectedThemeId).not.toBe(
      account.selectedThemeId,
    );
  });

  it('ne propose pas de modifier les préférences d’un autre compte', () => {
    render(
      <MemoryRouter>
        <ControlCenterAccountsPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /Modifier/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Alex/ }));

    expect(screen.queryByRole('link', { name: /Modifier/i })).not.toBeInTheDocument();
    expect(screen.getByText('Lecture seule')).toBeInTheDocument();
    expect(screen.getByText(/Les préférences d’un autre compte/i)).toBeInTheDocument();
  });

  it('affiche la vraie base d’un thème personnel dans la fiche compte', () => {
    const customTheme = {
      id: 'custom-test',
      name: 'Mon thème argent',
      baseThemeId: 'silver-mist',
      createdAt: '2026-04-01T10:00:00.000Z',
      ui: DEFAULT_UI_CUSTOMIZATION,
      overrides: {},
    };
    const account = useCustomizerStore.getState().accounts.buffy;
    useCustomizerStore.setState({
      accounts: {
        ...useCustomizerStore.getState().accounts,
        buffy: {
          ...account,
          selectedThemeId: customTheme.id,
          customThemes: [customTheme],
        },
      },
    });

    render(
      <MemoryRouter>
        <ControlCenterAccountsPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Mon thème argent')).toBeInTheDocument();
    expect(screen.getByText('Argent froid & verre givré')).toBeInTheDocument();
    expect(screen.getByText('Thème personnel du compte')).toBeInTheDocument();
  });

  it('applique la réduction des animations du compte connecté', () => {
    function MotionProbe() {
      return <span>{useEffectiveReducedMotion() ? 'réduit' : 'complet'}</span>;
    }

    render(<MotionProbe />);
    expect(screen.getByText('complet')).toBeInTheDocument();

    act(() => {
      useAccountPreferencesStore.getState().update(profile.pseudo, { reducedMotion: true });
    });
    expect(screen.getByText('réduit')).toBeInTheDocument();
  });

  it('rend chaque page serveur avec des champs vides et des actions désactivées', () => {
    expect(SERVER_FEATURE_PAGES).toHaveLength(8);

    for (const feature of SERVER_FEATURE_PAGES) {
      const { unmount } = render(
        <MemoryRouter>
          <ControlCenterServerFeaturePage featureId={feature.id} />
        </MemoryRouter>,
      );

      expect(screen.getByRole('heading', { name: feature.title })).toBeInTheDocument();
      expect(screen.getByText(feature.permission)).toBeInTheDocument();
      expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(feature.fields.length);
      for (const action of feature.actions) {
        expect(screen.getByRole('button', { name: action.label })).toBeDisabled();
      }
      unmount();
    }
  });

  it('raccorde les pages serveur dans le routeur', async () => {
    window.location.hash = '#/control-center/audit';
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Journal d’audit' }),
    ).toBeInTheDocument();
  });

  it('affiche les comptes locaux sans inventer de sessions ni de statistiques serveur', () => {
    render(
      <MemoryRouter>
        <ControlCenterAccountsPage />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('@Buffy').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Sessions')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(9);
    expect(screen.getByText('Aucune permission serveur')).toBeInTheDocument();
    expect(screen.getByText('Bibliothèque administrative')).toBeInTheDocument();
    expect(screen.queryByText(/Dernière connexion : hier/i)).not.toBeInTheDocument();
  });

  it('affiche les métriques serveur indisponibles et les vraies données locales', () => {
    render(
      <MemoryRouter>
        <ControlCenterOverviewPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Sessions actives')).toBeInTheDocument();
    expect(screen.getByText('1 h 02')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(5);
    expect(screen.getByText('Non connecté')).toBeInTheDocument();
  });

  it('présente la matrice RBAC et les réglages système comme non appliqués', () => {
    render(
      <MemoryRouter>
        <ControlCenterSystemPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Matrice des rôles')).toBeInTheDocument();
    expect(screen.getByText('Mode maintenance')).toBeInTheDocument();
    expect(screen.getAllByText('Non appliqué').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Anciens contrôles non réintroduits')).toBeInTheDocument();
  });

  it('conserve un plan de modules et de rôles cohérent', () => {
    expect(CONTROL_MODULES.every((module) => module.enabled)).toBe(true);
    expect(CONTROL_MODULES.every((module) => MODULE_DATA_PREVIEWS[module.id])).toBe(true);
    expect(
      CONTROL_MODULES.every(
        (module) => module.availability === 'local' || module.availability === 'reference',
      ),
    ).toBe(true);
    const ids = new Set(CONTROL_MODULES.map((module) => module.id));
    for (const module of CONTROL_MODULES) {
      for (const dependency of module.dependencies) {
        expect(ids.has(dependency)).toBe(true);
      }
    }
    const permissionIds = new Set(PLANNED_PERMISSIONS.map((permission) => permission.id));
    for (const role of PLANNED_ROLES) {
      for (const permission of role.permissions) {
        expect(permissionIds.has(permission)).toBe(true);
      }
    }
    const superAdmin = PLANNED_ROLES.find((role) => role.id === 'super-admin');
    expect(superAdmin?.permissions).toHaveLength(PLANNED_PERMISSIONS.length);
    expect(THEME_PRIORITY.map((priority) => priority.level)).toEqual([1, 2, 3, 4]);

    const capabilityPages = new Set(SERVER_CAPABILITIES.map((capability) => capability.page));
    for (const feature of SERVER_FEATURE_PAGES) {
      expect(capabilityPages.has(feature.path)).toBe(true);
      expect(permissionIds.has(feature.permission)).toBe(true);
    }
  });

  it('raccorde la route et applique navigation compacte, animations et notifications', async () => {
    useAccountPreferencesStore.getState().update(profile.pseudo, {
      compactNavigation: true,
      reducedMotion: true,
      notifications: { inApp: false },
    });
    useToastStore.setState({
      toasts: [{ id: 'toast-test', tone: 'info', title: 'Message de test' }],
    });

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: /Préférences du compte/i }),
    ).toBeInTheDocument();
    const aside = document.querySelector('aside');
    expect(aside?.className).toContain('lg:w-56');
    await waitFor(() => {
      expect(document.documentElement.classList.contains('reduce-motion')).toBe(true);
    });
    expect(screen.queryByText('Message de test')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Centre de contrôle/i })).toBeInTheDocument();
  });

  it('garde la bibliothèque locale réelle et annonce les fonctions serveur en attente', async () => {
    window.location.hash = '#/library';
    render(<App />);

    expect(await screen.findByRole('heading', { name: /Ma bibliothèque/i })).toBeInTheDocument();
    expect(screen.getByText('Test Game')).toBeInTheDocument();
    const notice = screen.getByText(/Les jeux issus des collections/i);
    expect(notice).toBeInTheDocument();
    expect(within(document.body).getByRole('link', { name: 'Ajouter' })).toBeInTheDocument();
  });
});
