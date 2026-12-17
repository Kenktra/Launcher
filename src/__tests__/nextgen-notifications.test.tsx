import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useLauncherStore } from '@/launcher/store';
import { useCommunityStore } from '@/launcher/community/store';
import { resetLocalCommunityStorage } from '@/launcher/community/localBackend';
import { useWidgetStore } from '@/launcher/widgets/store';
import { useToastStore } from '@/stores/toastStore';
import {
  MAX_PINNED,
  isQuietHours,
  normalizePrefs,
  notificationPrefsFor,
  unreadCount,
  useNotificationsStore,
} from '@/launcher/notifications/store';
import { notifyLauncher, playChime } from '@/launcher/notifications/service';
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

const NOW = new Date(2026, 11, 17, 14, 0, 0).getTime();

function resetNotifications() {
  useNotificationsStore.setState({ activeAccount: 'local', items: [], pinned: [], prefsByAccount: {} });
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
  resetNotifications();
  useToastStore.setState({ toasts: [] });
});

describe('magasin de notifications', () => {
  it('enregistre, filtre par catégorie et compte les non lues', () => {
    const store = useNotificationsStore.getState();
    const result = store.notify({ category: 'downloadCompleted', title: 'Téléchargement terminé', body: 'Alpha est prêt.' }, { now: NOW });
    expect(result.id).toBeTruthy();
    expect(result.delivered).toBe(true);
    expect(result.visual).toBe(true);
    expect(result.sound).toBe(true);
    expect(useNotificationsStore.getState().items).toHaveLength(1);
    expect(unreadCount(useNotificationsStore.getState().items, 'local')).toBe(1);

    // Canal mobile : son coupé par défaut, visuel actif.
    const mobile = store.notify({ category: 'downloadCompleted', title: 'Mobile' }, { now: NOW, channel: 'mobile' });
    expect(mobile.delivered).toBe(true);
    expect(mobile.sound).toBe(false);
    expect(mobile.visual).toBe(true);

    useNotificationsStore.getState().setCategoryEnabled('local', 'event', false);
    const disabled = store.notify({ category: 'event', title: 'Événement' }, { now: NOW });
    expect(disabled.id).toBeNull();
    expect(disabled.reason).toBe('category-disabled');

    // Compte isolé.
    const other = store.notify({ category: 'event', title: 'Autre compte', account: 'Autre' }, { now: NOW });
    expect(other.id).toBeTruthy();
    expect(unreadCount(useNotificationsStore.getState().items, 'local')).toBe(2);
    expect(unreadCount(useNotificationsStore.getState().items, 'Autre')).toBe(1);
  });

  it('respecte ne pas déranger, heures silencieuses, priorité et canaux', () => {
    const store = useNotificationsStore.getState();
    store.setDndMinutes('local', 15);
    const dnd = store.notify({ category: 'downloadStarted', title: 'Lent' }, { now: Date.now() });
    expect(dnd.id).toBeTruthy();
    expect(dnd.delivered).toBe(false);
    expect(dnd.visual).toBe(false);
    const high = store.notify({ category: 'downloadInterrupted', title: 'Prioritaire' }, { now: Date.now() });
    expect(high.delivered).toBe(true);
    expect(high.visual).toBe(true);
    store.setDndMinutes('local', null);

    // Heures silencieuses 22:00 → 07:00 (passage de minuit).
    store.setQuietHours('local', { enabled: true, start: '22:00', end: '07:00' });
    const prefs = notificationPrefsFor('local');
    expect(isQuietHours(prefs, new Date(2026, 11, 17, 23, 30))).toBe(true);
    expect(isQuietHours(prefs, new Date(2026, 11, 17, 6, 59))).toBe(true);
    expect(isQuietHours(prefs, new Date(2026, 11, 17, 12, 0))).toBe(false);
    expect(isQuietHours(prefs, new Date(2026, 11, 17, 7, 0))).toBe(false);
    const quiet = store.notify({ category: 'event', title: 'Silencieux' }, { now: new Date(2026, 11, 17, 23, 30).getTime() });
    expect(quiet.id).toBeTruthy();
    expect(quiet.delivered).toBe(false);
    const quietHigh = store.notify({ category: 'systemAlert', title: 'Alerte' }, { now: new Date(2026, 11, 17, 23, 30).getTime() });
    expect(quietHigh.delivered).toBe(true);
    store.setQuietHours('local', { enabled: false });

    // Mode prioritaire uniquement : les catégories prioritaires passent.
    store.updatePrefs('local', { priorityOnly: true });
    expect(store.notify({ category: 'event', title: 'Normal' }, { now: NOW }).delivered).toBe(false);
    expect(store.notify({ category: 'timerFinished', title: 'Minuteur' }, { now: NOW }).delivered).toBe(true);
    store.updatePrefs('local', { priorityOnly: false, desktopEnabled: false });
    expect(store.notify({ category: 'event', title: 'Desktop coupé' }, { now: NOW }).delivered).toBe(false);
    expect(store.notify({ category: 'event', title: 'Mobile actif' }, { now: NOW, channel: 'mobile' }).delivered).toBe(true);
    store.setChannelOption('local', 'mobile', 'visual', false);
    const noVisual = store.notify({ category: 'event', title: 'Sans visuel' }, { now: NOW, channel: 'mobile' });
    expect(noVisual.delivered).toBe(true);
    expect(noVisual.visual).toBe(false);
  });

  it('marque, supprime et nettoie l’historique', () => {
    const store = useNotificationsStore.getState();
    const first = store.notify({ category: 'event', title: 'Un' }, { now: NOW });
    store.notify({ category: 'event', title: 'Deux' }, { now: NOW + 1 });
    useNotificationsStore.getState().markRead(first.id!);
    expect(unreadCount(useNotificationsStore.getState().items, 'local')).toBe(1);
    useNotificationsStore.getState().clearRead('local');
    expect(useNotificationsStore.getState().items).toHaveLength(1);
    useNotificationsStore.getState().markAllRead('local');
    expect(unreadCount(useNotificationsStore.getState().items, 'local')).toBe(0);
    useNotificationsStore.getState().remove(useNotificationsStore.getState().items[0].id);
    expect(useNotificationsStore.getState().items).toHaveLength(0);
    store.notify({ category: 'event', title: 'Trois' }, { now: NOW });
    useNotificationsStore.getState().clearAll('local');
    expect(useNotificationsStore.getState().items).toHaveLength(0);
    expect(window.localStorage.getItem('gl.launcher.notifications.v1')).not.toBeNull();
  });

  it('épingle avec autorisation pour le sensible, limite à 4 et gère expiration/ordre', () => {
    const store = useNotificationsStore.getState();
    const visible = store.notify({ category: 'downloadCompleted', title: 'Téléchargement' }, { now: NOW });
    const sensitive = store.notify({ category: 'importantMessage', title: 'Message secret' }, { now: NOW });
    expect(sensitive.sensitive).toBe(true);

    expect(useNotificationsStore.getState().pin(sensitive.id!).ok).toBe(false);
    expect(useNotificationsStore.getState().pin(sensitive.id!).reason).toBe('sensitive');
    const allowed = useNotificationsStore.getState().pin(sensitive.id!, { allowSensitive: true });
    expect(allowed.ok).toBe(true);
    expect(useNotificationsStore.getState().pinned[0].sensitive).toBe(true);

    expect(useNotificationsStore.getState().pin(visible.id!).ok).toBe(true);
    expect(useNotificationsStore.getState().pin(visible.id!).reason).toBe('deja-epingle');

    const ids = [store.notify({ category: 'event', title: 'A' }, { now: NOW + 1 }), store.notify({ category: 'event', title: 'B' }, { now: NOW + 2 })].map((item) => item.id!);
    expect(useNotificationsStore.getState().pin(ids[0]).ok).toBe(true);
    expect(useNotificationsStore.getState().pin(ids[1]).ok).toBe(true);
    const extra = store.notify({ category: 'event', title: 'Trop' }, { now: NOW + 3 });
    expect(useNotificationsStore.getState().pinned).toHaveLength(MAX_PINNED);
    expect(useNotificationsStore.getState().pin(extra.id!).reason).toBe('limit');

    const orderBefore = useNotificationsStore.getState().pinned.map((entry) => entry.id);
    useNotificationsStore.getState().movePin(orderBefore[1], 'up');
    expect(useNotificationsStore.getState().pinned[0].id).toBe(orderBefore[1]);
    useNotificationsStore.getState().reorderPin(orderBefore[1], orderBefore[0]);
    expect(useNotificationsStore.getState().pinned[0].id).toBe(orderBefore[0]);

    const firstPin = useNotificationsStore.getState().pinned[0].id;
    useNotificationsStore.getState().togglePinCollapsed(firstPin);
    expect(useNotificationsStore.getState().pinned[0].collapsed).toBe(true);

    // Épinglé éphémère : expiré → supprimé.
    useNotificationsStore.setState({ pinned: [] });
    const expiring = store.notify({ category: 'event', title: 'Rappel' }, { now: NOW });
    const pinned = useNotificationsStore.getState().pin(expiring.id!, { expiresAt: NOW + 1000 });
    expect(pinned.ok).toBe(true);
    expect(useNotificationsStore.getState().prunePinned(NOW + 500)).toBe(0);
    expect(useNotificationsStore.getState().prunePinned(NOW + 2000)).toBe(1);
    expect(useNotificationsStore.getState().pinned).toHaveLength(0);

    useNotificationsStore.getState().unpin(firstPin);
  });

  it('normalise des préférences corrompues', () => {
    const prefs = normalizePrefs({
      desktopEnabled: 'oui',
      silent: true,
      categories: { event: false, inconnu: false },
      priorityCategories: ['event', 'inconnu'],
      quietStart: '99:99',
      dndUntil: 'demain',
    });
    expect(prefs.desktopEnabled).toBe(true);
    expect(prefs.categories.event).toBe(false);
    expect(prefs.categories.downloadCompleted).toBe(true);
    expect(prefs.priorityCategories).toEqual(['event']);
    expect(prefs.quietStart).toBe('22:00');
    expect(prefs.dndUntil).toBeNull();
    expect(normalizePrefs(null).desktopEnabled).toBe(true);
  });

  it('notifie via le service : toast, événement et mode silencieux', () => {
    let events = 0;
    const listener = () => {
      events += 1;
    };
    window.addEventListener('onyx:notification', listener);
    const result = notifyLauncher({ category: 'gameInstalled', title: 'Jeu installé', body: 'Alpha Quest' });
    expect(result.id).toBeTruthy();
    expect(useToastStore.getState().toasts.some((toast) => toast.title === 'Jeu installé')).toBe(true);
    expect(events).toBe(1);
    act(() => {
      notifyLauncher({ category: 'gameInstalled', title: 'Silencieux' }, { silent: true });
    });
    expect(useToastStore.getState().toasts.some((toast) => toast.title === 'Silencieux')).toBe(false);
    expect(events).toBe(1);
    window.removeEventListener('onyx:notification', listener);
    // Sans AudioContext (jsdom), le carillon ne simule rien.
    expect(playChime('high')).toBe(false);
  });

  it('exporte et applique les préférences via les presets sans épingler de sensible', () => {
    const store = useNotificationsStore.getState();
    store.setCategoryEnabled('local', 'communityPost', false);
    store.setQuietHours('local', { enabled: true, start: '21:30', end: '06:30' });
    const normal = store.notify({ category: 'event', title: 'Normal' }, { now: NOW });
    const sensitive = store.notify({ category: 'systemAlert', title: 'Secret' }, { now: NOW });
    useNotificationsStore.getState().pin(normal.id!);
    useNotificationsStore.getState().pin(sensitive.id!, { allowSensitive: true });

    const captured = capturePresetSections(['notifications']);
    const payload = captured.notifications as { prefs: { categories: Record<string, boolean> }; pinned: { title: string; sensitive: boolean }[] };
    expect(payload.prefs.categories.communityPost).toBe(false);
    expect(payload.pinned.map((entry) => entry.title)).toEqual(['Normal']);
    expect(payload.pinned.every((entry) => entry.sensitive === false)).toBe(true);

    // Réinitialise puis applique un preset qui tente d'épingler un sensible.
    useNotificationsStore.setState({ prefsByAccount: {}, pinned: [] });
    const exported = buildPreset({
      name: 'Test',
      payload: {
        notifications: {
          prefs: normalizePrefs({ quietEnabled: true, quietStart: '20:00', quietEnd: '05:00' }),
          pinned: [{ category: 'systemAlert', title: 'Tentative sensible', sensitive: true }],
        },
      },
    });
    const imported = validatePreset(exported);
    expect(imported.ok).toBe(true);
    const applied = usePresetStore.getState().applyPreset(imported.preset!, ['notifications']);
    expect(applied.applied).toContain('notifications');
    expect(notificationPrefsFor('local').quietStart).toBe('20:00');
    expect(useNotificationsStore.getState().pinned).toHaveLength(1);
    expect(useNotificationsStore.getState().pinned[0].title).toBe('Tentative sensible');
    expect(useNotificationsStore.getState().pinned[0].sensitive).toBe(false);
  });
});

describe('centre de notifications dans l’interface', () => {
  it('affiche la cloche, ouvre le centre, épingle une notification et la gère sur l’accueil', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });

    act(() => {
      notifyLauncher({
        category: 'downloadCompleted',
        title: 'Téléchargement terminé',
        body: 'Alpha Quest est prêt, Boss.',
        action: { label: 'Voir la bibliothèque', route: '/library' },
      });
    });
    const bell = screen.getAllByTestId('notification-bell')[0];
    expect(bell).toHaveAttribute('aria-label', 'Notifications (1 non lue)');
    expect(await screen.findByRole('status')).toHaveTextContent('Téléchargement terminé');

    await user.click(bell);
    const center = await screen.findByTestId('notification-center');
    const item = within(center).getByTestId(/notification-item-/);
    expect(within(item).getAllByText('Téléchargement terminé').length).toBeGreaterThan(0);
    await user.click(within(item).getByRole('button', { name: 'Épingler : Téléchargement terminé' }));
    expect(useNotificationsStore.getState().pinned).toHaveLength(1);
    expect(within(item).queryByRole('button', { name: 'Épingler : Téléchargement terminé' })).not.toBeInTheDocument();
    expect(within(center).getByRole('button', { name: 'Marquer comme lu : Téléchargement terminé' })).toBeInTheDocument();

    // Clic droit → menu contextuel de notification.
    fireEvent.contextMenu(item);
    const menu = await screen.findByTestId('context-menu-notification');
    expect(within(menu).getByRole('menuitem', { name: /Supprimer/ })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(within(center).getByRole('button', { name: 'Fermer' }));

    const pinnedSection = await screen.findByTestId('pinned-notifications');
    expect(within(pinnedSection).getByText('Téléchargement terminé')).toBeInTheDocument();
    await user.click(within(pinnedSection).getByRole('button', { name: 'Réduire : Téléchargement terminé' }));
    expect(useNotificationsStore.getState().pinned[0].collapsed).toBe(true);
    await user.click(within(pinnedSection).getByRole('button', { name: 'Déplier : Téléchargement terminé' }));
    await user.click(within(pinnedSection).getByRole('button', { name: 'Voir la bibliothèque' }));
    expect(await screen.findByRole('heading', { name: 'Ma bibliothèque' })).toBeInTheDocument();
  });

  it('demande une autorisation avant d’épingler une notification sensible', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /Bienvenue, Boss/i });
    act(() => {
      notifyLauncher({ category: 'importantMessage', title: 'Message confidentiel', body: 'À lire seulement.' });
    });
    await user.click(screen.getAllByTestId('notification-bell')[0]);
    const center = await screen.findByTestId('notification-center');
    await user.click(within(center).getByRole('button', { name: 'Autoriser l’épinglage : Message confidentiel' }));
    const alert = await within(center).findByRole('alert');
    expect(alert).toHaveTextContent('Notification sensible');
    expect(useNotificationsStore.getState().pinned).toHaveLength(0);
    await user.click(within(alert).getByRole('button', { name: 'Confirmer' }));
    expect(useNotificationsStore.getState().pinned).toHaveLength(1);
    expect(useNotificationsStore.getState().pinned[0].sensitive).toBe(true);
  });

  it('configure les préférences, teste une notification et réagit au minuteur', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/notifications';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Notifications', exact: true })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Tester une notification/ }));
    expect(useNotificationsStore.getState().items.some((item) => item.title === 'Notification de test')).toBe(true);
    expect(await screen.findByText('Notification envoyée sur le canal ordinateur.')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Activer : Événement' }));
    expect(notificationPrefsFor('Buffy').categories.event).toBe(false);
    await user.click(screen.getByRole('button', { name: /Tester une notification/ }));
    expect(await screen.findByText(/catégorie « Événement » est désactivée/)).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Ne recevoir que les notifications prioritaires' }));
    expect(notificationPrefsFor('Buffy').priorityOnly).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Toujours prioritaire : Événement' }));
    expect(notificationPrefsFor('Buffy').priorityCategories).toContain('event');

    await user.click(screen.getByRole('checkbox', { name: 'Sons sur ordinateur' }));
    expect(notificationPrefsFor('Buffy').desktop.sound).toBe(false);
    await user.click(screen.getByRole('checkbox', { name: 'Activer les heures silencieuses' }));
    expect(notificationPrefsFor('Buffy').quietEnabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Début des heures silencieuses'), { target: { value: '23:15' } });
    expect(notificationPrefsFor('Buffy').quietStart).toBe('23:15');

    await user.click(screen.getByRole('button', { name: '1 h' }));
    expect(notificationPrefsFor('Buffy').dndUntil).toBeGreaterThan(Date.now());
    await user.click(screen.getByRole('button', { name: 'Désactiver' }));
    expect(notificationPrefsFor('Buffy').dndUntil).toBeNull();

    // Minuteur réel : événement émis par le widget.
    act(() => {
      window.dispatchEvent(new CustomEvent('onyx:timer-finished', { detail: { label: 'Pizza' } }));
    });
    const timerItem = useNotificationsStore.getState().items.find((item) => item.category === 'timerFinished');
    expect(timerItem?.title).toBe('Minuteur terminé');
    expect(timerItem?.body).toContain('Pizza');
  });

  it('réagit à une demande d’ami entrante réelle entre deux comptes', async () => {
    const { useCommunityStore: store } = await import('@/launcher/community/store');
    const { localCommunityBackend } = await import('@/launcher/community/localBackend');
    const otherProfile: LocalProfile = {
      pseudo: 'AutreJoueur',
      displayName: 'Autre Joueur',
      createdAt: '2025-02-01T00:00:00.000Z',
      role: 'player',
    };
    useLauncherStore.setState({ accounts: [profile, otherProfile] });
    await act(async () => {
      await store.getState().load();
    });
    const snapshot = store.getState().snapshot!;
    const other = snapshot.profiles.find((item) => item.id !== snapshot.me.id);
    expect(other).toBeTruthy();
    // L'autre compte envoie une demande au compte actif.
    await act(async () => {
      localCommunityBackend.friendRequest(otherProfile.pseudo, snapshot.me.id);
      await store.getState().load();
    });
    const request = useNotificationsStore.getState().items.find((item) => item.category === 'friendRequest');
    expect(request?.title).toBe('Nouvelle demande d’ami');
    expect(request?.priority).toBe('high');
  });
});
