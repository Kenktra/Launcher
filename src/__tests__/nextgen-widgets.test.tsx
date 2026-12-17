import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { useWidgetStore, widgetMeta, type WidgetInstance } from '@/launcher/widgets/store';
import {
  WidgetBridge,
  buildWidgetSrcDoc,
  validateCommunityWidget,
  type CommunityWidgetManifest,
} from '@/launcher/widgets/types';
import {
  CONTEXT_ACTIONS,
  defaultContextMenus,
  enabledActions,
  useContextMenuStore,
} from '@/launcher/widgets/contextMenus';
import { capturePresetSections, collectMissingComponents } from '@/launcher/presets/registry';
import '@/launcher/presets/builtinSections';
import { defaultLayout, useLibraryLayoutStore } from '@/launcher/library/layoutStore';
import type { LocalGame, LocalProfile } from '@/launcher/types';

const profile: LocalProfile = {
  pseudo: 'Buffy',
  displayName: 'Buffy',
  createdAt: '2025-01-01T00:00:00.000Z',
  role: 'player',
};

const GAMES: LocalGame[] = [
  {
    id: 'g1',
    title: 'Alpha Quest',
    platform: 'windows',
    deviceId: 'device-test',
    favorite: false,
    addedAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    lastLaunchedAt: '2026-12-10T10:00:00.000Z',
    playtimeSeconds: 7200,
    metadata: { path: 'C:/Games/Alpha.exe' },
  },
];

function defaultInstances(): WidgetInstance[] {
  return [
    { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
    { id: 'widget-notes', type: 'quickNotes', w: 2, h: 2, config: { text: '' } },
  ];
}

const VALID_WIDGET: CommunityWidgetManifest = {
  format: 'onyx.widget',
  version: 1,
  id: 'test-widget',
  name: 'Widget de test',
  author: 'Boss',
  description: 'Un widget de test.',
  versionTag: '1.0.0',
  permissions: ['storage', 'time:read', 'notifications:post'],
  source: "document.getElementById('root').textContent = 'Salut Boss';",
  defaultSize: { w: 2, h: 1 },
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
    games: GAMES,
    scanGames: [],
    scanProgress: null,
    scanSummary: null,
    scanning: false,
    error: null,
  });
  useWidgetStore.setState({ instances: defaultInstances(), community: [] });
  useContextMenuStore.setState({ config: defaultContextMenus() });
  const layout = defaultLayout('Test');
  useLibraryLayoutStore.setState({ layouts: [layout], activeLayoutId: layout.id });
});

describe('magasin de widgets', () => {
  it('ajoute, déplace, redimensionne, configure, réduit et supprime des widgets', () => {
    const store = useWidgetStore.getState();
    expect(store.instances.map((item) => item.type)).toEqual(['clock', 'quickNotes']);
    expect(store.addWidget('inconnu')).toBeNull();

    const timerId = store.addWidget('timer');
    expect(timerId).toBeTruthy();
    expect(useWidgetStore.getState().instances).toHaveLength(3);
    // Un seul minuteur à la fois.
    expect(useWidgetStore.getState().addWidget('timer')).toBe(timerId);

    useWidgetStore.getState().resizeWidget(timerId!, 5, 5);
    let timer = useWidgetStore.getState().instances.find((item) => item.id === timerId)!;
    expect({ w: timer.w, h: timer.h }).toEqual({ w: 4, h: 3 });
    useWidgetStore.getState().resizeWidget(timerId!, -10, -10);
    timer = useWidgetStore.getState().instances.find((item) => item.id === timerId)!;
    expect({ w: timer.w, h: timer.h }).toEqual({ w: 1, h: 1 });

    // Taille minimale du calendrier (2 × 2).
    const calendarId = useWidgetStore.getState().addWidget('calendar')!;
    useWidgetStore.getState().resizeWidget(calendarId, -5, -5);
    const calendar = useWidgetStore.getState().instances.find((item) => item.id === calendarId)!;
    expect({ w: calendar.w, h: calendar.h }).toEqual({ w: 2, h: 2 });

    useWidgetStore.getState().configureWidget(timerId!, { seconds: 60, remaining: 60 });
    expect(useWidgetStore.getState().instances.find((item) => item.id === timerId)?.config.seconds).toBe(60);
    useWidgetStore.getState().toggleCollapse(timerId!);
    expect(useWidgetStore.getState().instances.find((item) => item.id === timerId)?.collapsed).toBe(true);

    const before = useWidgetStore.getState().instances.map((item) => item.id);
    useWidgetStore.getState().moveWidget(before[0], 'forward');
    expect(useWidgetStore.getState().instances.map((item) => item.id)).toEqual([before[1], before[0], ...before.slice(2)]);
    useWidgetStore.getState().reorderWidgets(before[0], before[1]);
    expect(useWidgetStore.getState().instances[0].id).toBe(before[0]);

    useWidgetStore.getState().removeWidget(timerId!);
    expect(useWidgetStore.getState().instances.some((item) => item.id === timerId)).toBe(false);
    useWidgetStore.getState().resetWidgets();
    expect(useWidgetStore.getState().instances.map((item) => item.type)).toEqual(['clock', 'quickNotes']);
  });

  it('démarre un minuteur réel et gère les widgets communautaires', () => {
    const id = useWidgetStore.getState().startTimer(120, 'Pause');
    const timer = useWidgetStore.getState().instances.find((item) => item.id === id)!;
    expect(timer.type).toBe('timer');
    expect(timer.config.running).toBe(true);
    expect(timer.config.remaining).toBe(120);
    expect(typeof timer.config.endsAt).toBe('number');
    const second = useWidgetStore.getState().startTimer(30);
    expect(second).toBe(id);
    expect(useWidgetStore.getState().instances.filter((item) => item.type === 'timer')).toHaveLength(1);

    expect(useWidgetStore.getState().installCommunityWidget({ format: 'autre' }).ok).toBe(false);
    const installed = useWidgetStore.getState().installCommunityWidget(VALID_WIDGET);
    expect(installed.ok).toBe(true);
    expect(useWidgetStore.getState().community).toHaveLength(1);
    expect(widgetMeta('community:test-widget', useWidgetStore.getState().community)?.name).toBe('Widget de test');
    expect(widgetMeta('community:test-widget', useWidgetStore.getState().community)?.priority).toBe('low');

    const communityInstance = useWidgetStore.getState().addWidget('community:test-widget');
    expect(communityInstance).toBeTruthy();
    useWidgetStore.getState().uninstallCommunityWidget('test-widget');
    expect(useWidgetStore.getState().community).toHaveLength(0);
    expect(useWidgetStore.getState().instances.some((item) => item.type === 'community:test-widget')).toBe(false);
  });
});

describe('sécurité des widgets communautaires', () => {
  it('valide strictement le manifeste', () => {
    expect(validateCommunityWidget(VALID_WIDGET).ok).toBe(true);
    expect(validateCommunityWidget({ ...VALID_WIDGET, format: 'x' }).ok).toBe(false);
    expect(validateCommunityWidget({ ...VALID_WIDGET, id: 'A B' }).ok).toBe(false);
    expect(validateCommunityWidget({ ...VALID_WIDGET, versionTag: 'v1' }).ok).toBe(false);
    expect(validateCommunityWidget({ ...VALID_WIDGET, permissions: ['system:admin'] }).ok).toBe(false);
    expect(validateCommunityWidget({ ...VALID_WIDGET, source: '<script>alert(1)</script>' }).ok).toBe(false);
    expect(validateCommunityWidget({ ...VALID_WIDGET, source: 'x'.repeat(20_001) }).ok).toBe(false);
    expect(validateCommunityWidget('pas du json').ok).toBe(false);
    const minimal = validateCommunityWidget({ ...VALID_WIDGET, permissions: undefined });
    expect(minimal.ok).toBe(true);
    expect(minimal.manifest?.permissions).toEqual([]);
  });

  it('filtre les messages : permissions, quota et débit', () => {
    let now = 1_000_000;
    const bridge = new WidgetBridge(VALID_WIDGET, () => now);
    expect(bridge.handle({ onnxWidget: true, type: 'ready' }, false).error).toBe('source-refusee');
    expect(bridge.handle({ type: 'ready' }, true).error).toBe('message-invalide');
    expect(bridge.handle({ onnxWidget: true, type: 'ready' }, true).reply).toMatchObject({ type: 'init' });
    expect(bridge.handle({ onnxWidget: true, type: 'time:get' }, true).reply).toMatchObject({ type: 'time' });

    expect(bridge.handle({ onnxWidget: true, type: 'storage:set', key: 'a', value: 'bonjour' }, true).reply).toEqual({ type: 'storage:set', ok: true });
    expect(bridge.handle({ onnxWidget: true, type: 'storage:get', key: 'a' }, true).reply).toEqual({ type: 'storage', key: 'a', value: 'bonjour' });
    expect(bridge.handle({ onnxWidget: true, type: 'storage:set', key: 'big', value: 'x'.repeat(17_000) }, true).error).toBe('quota-depasse');

    const notify = bridge.handle({ onnxWidget: true, type: 'notifications:post', text: 'Coucou Boss' }, true);
    expect(notify.notify).toEqual({ title: 'Widget de test', body: 'Coucou Boss' });

    // Sans permission : refus.
    const restricted = new WidgetBridge({ ...VALID_WIDGET, permissions: [] }, () => now);
    expect(restricted.handle({ onnxWidget: true, type: 'storage:get', key: 'a' }, true).error).toBe('permission-refusee');
    expect(restricted.handle({ onnxWidget: true, type: 'notifications:post', text: 'x' }, true).error).toBe('permission-refusee');
    expect(restricted.handle({ onnxWidget: true, type: 'time:get' }, true).error).toBe('permission-refusee');

    // Débit : au-delà de 40 messages dans la même seconde.
    const flood = new WidgetBridge(VALID_WIDGET, () => now);
    for (let index = 0; index < 40; index += 1) {
      expect(flood.handle({ onnxWidget: true, type: 'ready' }, true).error).toBeUndefined();
    }
    expect(flood.handle({ onnxWidget: true, type: 'ready' }, true).error).toBe('debit-depasse');
    now += 1500;
    expect(flood.handle({ onnxWidget: true, type: 'ready' }, true).error).toBeUndefined();
  });

  it('construit un document isolé avec CSP stricte', () => {
    const html = buildWidgetSrcDoc({ ...VALID_WIDGET, source: "const x = '</script><img src=x>';" }, {
      accent: '#ff2d55',
      text: '#f5f7fa',
      muted: '#6f7785',
      surface: 'rgba(21,24,30,0.62)',
      radius: 12,
    });
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('window.OnyxWidget');
    expect(html).toContain('notifications:post');
    expect(html).not.toContain("'</script><img");
  });
});

describe('menus contextuels', () => {
  it('active, réordonne et réinitialise les actions', () => {
    const config = defaultContextMenus();
    expect(enabledActions('library', config).map((action) => action.id)).toEqual(
      CONTEXT_ACTIONS.library.map((action) => action.id),
    );
    useContextMenuStore.getState().toggleAction('library', 'favorite');
    expect(enabledActions('library', useContextMenuStore.getState().config).map((action) => action.id)).not.toContain('favorite');
    useContextMenuStore.getState().moveAction('library', 'launch', 'down');
    expect(useContextMenuStore.getState().config.library[0].id).toBe('favorite');
    expect(useContextMenuStore.getState().config.library[1].id).toBe('launch');
    useContextMenuStore.getState().resetContextMenus();
    expect(useContextMenuStore.getState().config.library[0].id).toBe('launch');
  });

  it('inclut les widgets dans les presets et signale les widgets manquants', () => {
    const payload = capturePresetSections(['widgets']);
    expect(Array.isArray((payload.widgets as { instances: unknown[] }).instances)).toBe(true);
    const missing = collectMissingComponents({
      widgets: { instances: [{ id: 'x', type: 'community:absent', w: 2, h: 1, config: {} }] },
    });
    expect(missing.some((item) => item.section === 'widgets' && item.item === 'absent')).toBe(true);
  });
});

describe('interface des widgets', () => {
  it('affiche les widgets sur l’accueil et permet d’en ajouter, redimensionner et supprimer', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/';
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Bienvenue, Boss/i })).toBeInTheDocument();
    const board = screen.getByTestId('widget-board');
    expect(within(board).getByRole('article', { name: 'Widget Horloge' })).toBeInTheDocument();
    expect(within(board).getByRole('article', { name: 'Widget Notes rapides' })).toBeInTheDocument();

    await user.click(within(board).getByRole('button', { name: /Ajouter un widget/ }));
    const picker = screen.getByTestId('widget-picker');
    await user.click(within(picker).getByRole('button', { name: /Minuteur/ }));
    const timerCard = await within(board).findByRole('article', { name: 'Widget Minuteur' });
    expect(timerCard).toBeInTheDocument();

    await user.click(within(timerCard).getByRole('button', { name: 'Agrandir Minuteur' }));
    expect(useWidgetStore.getState().instances.find((item) => item.type === 'timer')?.w).toBe(3);

    await user.click(within(timerCard).getByRole('button', { name: 'Configurer Minuteur' }));
    const minutes = within(timerCard).getByLabelText('Durée du minuteur en minutes');
    fireEvent.change(minutes, { target: { value: '10' } });
    await user.click(within(timerCard).getByRole('button', { name: 'Régler le minuteur' }));
    expect(useWidgetStore.getState().instances.find((item) => item.type === 'timer')?.config.remaining).toBe(600);

    await user.click(within(board).getByRole('button', { name: 'Supprimer Horloge' }));
    expect(within(board).queryByRole('article', { name: 'Widget Horloge' })).not.toBeInTheDocument();
  });

  it('installe un widget communautaire avec consentement et l’exécute en sandbox', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/widgets';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Widgets & menus contextuels' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remplir avec un exemple' }));
    await user.click(screen.getByRole('button', { name: 'Analyser le widget' }));
    const candidate = await screen.findByTestId('widget-candidate');
    expect(within(candidate).getByText('Horloge communautaire')).toBeInTheDocument();
    expect(within(candidate).getByText(/Lire le thème actif/)).toBeInTheDocument();
    const installButton = within(candidate).getByRole('button', { name: /Installer le widget/ });
    expect(installButton).toBeDisabled();
    await user.click(within(candidate).getByRole('checkbox'));
    expect(installButton).toBeEnabled();
    await user.click(installButton);

    expect(useWidgetStore.getState().community.map((item) => item.id)).toEqual(['exemple-horloge']);
    const frame = await screen.findByTitle('Widget communautaire Horloge communautaire');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
    expect(frame.getAttribute('srcdoc')).toContain("connect-src 'none'");

    await user.click(screen.getByRole('button', { name: 'Désinstaller Horloge communautaire' }));
    expect(useWidgetStore.getState().community).toHaveLength(0);
  });

  it('configure les menus contextuels et ouvre le menu du bord', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/widgets';
    render(<App />);
    await screen.findByRole('heading', { name: 'Widgets & menus contextuels' });

    await user.click(screen.getByRole('tab', { name: 'Widgets' }));
    const toggle = screen.getByRole('checkbox', { name: 'Activer Configurer' });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(useContextMenuStore.getState().config.widget.find((entry) => entry.id === 'configure')?.enabled).toBe(false);

    await user.click(screen.getByTestId('edge-menu-button'));
    const menu = await screen.findByTestId('context-menu-edge');
    expect(within(menu).getByRole('menuitem', { name: /Recherche instantanée/ })).toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', { name: /Recherche instantanée/ }));
    expect(await screen.findByRole('dialog', { name: 'Recherche rapide' })).toBeInTheDocument();
  });

  it('ouvre le menu contextuel d’un jeu dans la bibliothèque', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/library';
    render(<App />);
    const card = await screen.findByRole('article', { name: 'Alpha Quest' });
    fireEvent.contextMenu(card);
    const menu = await screen.findByTestId('context-menu-library');
    await user.click(within(menu).getByRole('menuitem', { name: /Épingler/ }));
    expect(useLibraryLayoutStore.getState().layouts[0].pinned).toEqual(['g1']);
  });
});
