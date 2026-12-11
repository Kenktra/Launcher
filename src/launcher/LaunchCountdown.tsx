import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { ListOrdered, Play, X } from 'lucide-react';
import { useLauncherStore } from './store';
import { usePreferencesStore } from './preferences';
import { useToastStore } from '@/stores/toastStore';

export interface LaunchRequest {
  id: string;
  title: string;
  allowScripts?: boolean;
  path?: string | null;
}

interface PendingLaunch extends LaunchRequest {
  token: number;
}

interface LaunchCountdownState {
  active: PendingLaunch | null;
  queue: LaunchRequest[];
  remaining: number;
  request: (request: LaunchRequest) => void;
  cancel: () => void;
  setRemaining: (value: number) => void;
  finishActive: () => void;
  removeFromQueue: (index: number) => void;
}

let tokenSeed = 0;

export const useLaunchCountdownStore = create<LaunchCountdownState>((set, get) => ({
  active: null,
  queue: [],
  remaining: 0,

  request: (request) => {
    const preferences = usePreferencesStore.getState().preferences;
    const delay = Math.max(0, Math.round(preferences.launch.countdownSeconds));
    const state = get();
    if (state.active) {
      if (preferences.launch.queue) {
        set({ queue: [...state.queue, request] });
        useToastStore.getState().pushToast({
          tone: 'info',
          title: 'Ajouté à la file',
          description: `${request.title} sera lancé après ${state.active.title}.`,
        });
        return;
      }
      tokenSeed += 1;
      set({ active: { ...request, token: tokenSeed }, queue: [], remaining: delay });
      return;
    }
    tokenSeed += 1;
    set({ active: { ...request, token: tokenSeed }, remaining: delay });
  },

  cancel: () => {
    const state = get();
    set({ active: null, queue: [], remaining: 0 });
    if (state.active) {
      useToastStore.getState().pushToast({
        tone: 'info',
        title: 'Lancement annulé',
        description: `${state.active.title} n’a pas été lancé.`,
      });
    }
  },

  setRemaining: (value) => set({ remaining: Math.max(0, value) }),

  finishActive: () => {
    const preferences = usePreferencesStore.getState().preferences;
    const state = get();
    if (!preferences.launch.queue || state.queue.length === 0) {
      set({ active: null, remaining: 0 });
      return;
    }
    const [next, ...rest] = state.queue;
    tokenSeed += 1;
    set({
      active: { ...next, token: tokenSeed },
      queue: rest,
      remaining: Math.max(0, Math.round(preferences.launch.countdownSeconds)),
    });
  },

  removeFromQueue: (index) =>
    set((state) => ({ queue: state.queue.filter((_, itemIndex) => itemIndex !== index) })),
}));

/** Demande un lancement : compte à rebours, file d'attente, puis `launchGame`. */
export function requestGameLaunch(request: LaunchRequest): void {
  useLaunchCountdownStore.getState().request(request);
}

export function enqueueGameLaunch(request: LaunchRequest): void {
  const preferences = usePreferencesStore.getState().preferences;
  const state = useLaunchCountdownStore.getState();
  if (!preferences.launch.queue) {
    requestGameLaunch(request);
    return;
  }
  if (!state.active) {
    requestGameLaunch(request);
    return;
  }
  useLaunchCountdownStore.setState({ queue: [...state.queue, request] });
}

export function LaunchCountdownHost() {
  const active = useLaunchCountdownStore((state) => state.active);
  const queue = useLaunchCountdownStore((state) => state.queue);
  const remaining = useLaunchCountdownStore((state) => state.remaining);
  const setRemaining = useLaunchCountdownStore((state) => state.setRemaining);
  const cancel = useLaunchCountdownStore((state) => state.cancel);
  const removeFromQueue = useLaunchCountdownStore((state) => state.removeFromQueue);
  const firedToken = useRef<number | null>(null);

  useEffect(() => {
    if (!active) {
      firedToken.current = null;
      return;
    }
    if (remaining > 0) {
      const timeout = window.setTimeout(() => {
        setRemaining(remaining - 1);
      }, 1000);
      return () => window.clearTimeout(timeout);
    }
    if (firedToken.current === active.token) return;
    firedToken.current = active.token;
    const game = active;
    void (async () => {
      await useLauncherStore.getState().launchGame(game.id, Boolean(game.allowScripts));
      usePreferencesStore.getState().noteLaunch({ id: game.id, title: game.title });
      useLaunchCountdownStore.getState().finishActive();
    })();
  }, [active, remaining, setRemaining]);

  if (!active) return null;

  const total = Math.max(1, usePreferencesStore.getState().preferences.launch.countdownSeconds);
  const progress = Math.max(0, Math.min(1, 1 - remaining / total));

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="launch-countdown-title"
      aria-describedby="launch-countdown-description"
    >
      <div className="w-full max-w-sm rounded-2xl border border-white/14 bg-base/95 p-6 text-center shadow-2xl">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-accent/40 bg-accent/15 text-accent">
          <Play className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <h2 id="launch-countdown-title" className="mt-3 truncate text-base font-semibold text-ink-primary">
          {active.title}
        </h2>
        <p id="launch-countdown-description" className="mt-1 text-xs text-ink-secondary">
          {remaining > 0
            ? `Lancement dans ${remaining} seconde${remaining > 1 ? 's' : ''}.`
            : 'Lancement en cours…'}
        </p>

        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-label="Compte à rebours avant le lancement"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={Math.max(0, total - remaining)}
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-1000 ease-linear"
            style={{ width: `${progress * 100}%` }}
          />
        </div>

        <p className="mt-4 text-3xl font-semibold tabular-nums text-ink-primary" aria-hidden="true">
          {remaining > 0 ? remaining : '•'}
        </p>

        {queue.length > 0 ? (
          <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-2.5 text-left">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
              <ListOrdered className="h-3 w-3" strokeWidth={1.9} aria-hidden="true" />
              File d’attente · {queue.length}
            </p>
            <ul className="mt-1.5 space-y-1">
              {queue.map((item, index) => (
                <li key={`${item.id}-${index}`} className="flex items-center gap-2 text-[11px] text-ink-secondary">
                  <span className="min-w-0 flex-1 truncate">
                    {index + 1}. {item.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFromQueue(index)}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary"
                    aria-label={`Retirer ${item.title} de la file`}
                  >
                    <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <button
          type="button"
          onClick={cancel}
          className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          Annuler
        </button>
      </div>
    </div>
  );
}
