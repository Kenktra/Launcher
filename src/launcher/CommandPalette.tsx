import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AppWindow,
  Calculator,
  Compass,
  Copy,
  CornerDownRight,
  Download,
  FileText,
  Gamepad2,
  Gauge,
  Globe2,
  Home,
  Library,
  Play,
  PlusCircle,
  Puzzle,
  Search,
  Settings,
  Terminal,
  Timer,
  TrendingUp,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { useLauncherStore } from './store';
import { usePreferencesStore } from './preferences';
import { requestGameLaunch } from './LaunchCountdown';
import { useWidgetStore } from './widgets/store';
import { useProfileStore } from './profiles/store';
import { useMobileStore } from './mobile/mobileStore';
import { useToastStore } from '@/stores/toastStore';
import { isLiteActive, useLiteStore } from './lite/store';
import { useNotificationsStore } from './notifications/store';
import {
  buildGameIndex,
  formatTimerDuration,
  smartSearch,
  type InstantResult,
  type SearchCommand,
  type SearchResultItem,
} from './search/engine';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

function isScriptPath(path: unknown): boolean {
  return typeof path === 'string' && /\.(sh|command|bat|cmd)$/i.test(path);
}

const KIND_ICONS: Record<SearchResultItem['kind'], LucideIcon> = {
  app: AppWindow,
  game: Gamepad2,
  setting: Settings,
  widget: Puzzle,
  command: Terminal,
  shortcut: CornerDownRight,
  file: FileText,
};

const APP_ICONS: Record<string, LucideIcon> = {
  '/': Home,
  '/library': Library,
  '/catalog': Compass,
  '/downloads': Download,
  '/scanner': Compass,
  '/community': Globe2,
  '/friends': Users,
  '/profile': UserRound,
  '/progress': TrendingUp,
  '/control-center': Gauge,
  '/settings': Settings,
  '/publish': PlusCircle,
};

const INSTANT_BADGES: Record<InstantResult['kind'], string> = {
  calculation: 'Calcul',
  timer: 'Minuteur',
  command: 'Commande',
  match: 'Meilleur résultat',
};

function iconFor(item: SearchResultItem): LucideIcon {
  if (item.kind === 'app' && item.to) return APP_ICONS[item.to] ?? AppWindow;
  if (item.kind === 'setting' && item.to) return APP_ICONS[item.to] ?? Settings;
  return KIND_ICONS[item.kind];
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const games = useLauncherStore((state) => state.games);
  const profiles = useProfileStore((state) => state.profiles);
  const mobileShortcuts = useMobileStore((state) => state.shortcuts);
  const pushToast = useToastStore((state) => state.pushToast);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [pendingCommand, setPendingCommand] = useState<SearchCommand | null>(null);

  const gameIndex = useMemo(() => buildGameIndex(games), [games]);
  const profileContext = useMemo(
    () => profiles.map((profile) => ({ id: profile.id, name: profile.name })),
    [profiles],
  );
  const response = useMemo(
    () =>
      smartSearch(query, {
        gameIndex,
        profiles: profileContext,
        mobileShortcuts,
      }),
    [query, gameIndex, profileContext, mobileShortcuts],
  );
  const instant = response.instant;
  const results = response.results;

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    setPendingCommand(null);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(0, results.length - 1)));
  }, [results.length]);

  useEffect(() => {
    if (!open) return;
    const element = document.getElementById(`palette-item-${activeIndex}`);
    element?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  const copyValue = async (text: string, successTitle: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        pushToast({ tone: 'success', title: successTitle, description: text });
        return true;
      }
    } catch {
      // Le presse-papiers peut être refusé par le contexte.
    }
    pushToast({
      tone: 'info',
      title: 'Copie indisponible',
      description: 'Le presse-papiers n’est pas accessible ici.',
    });
    return false;
  };

  const runCommand = (id: string): boolean => {
    if (id.startsWith('profile-')) {
      const profileId = id.slice('profile-'.length);
      const ok = useProfileStore.getState().applyProfile(profileId);
      if (ok) {
        const profile = useProfileStore.getState().profiles.find((entry) => entry.id === profileId);
        pushToast({
          tone: 'success',
          title: `Mode ${profile?.name ?? ''} activé`.trim(),
          description: 'Réglages appliqués immédiatement, sans redémarrage.',
        });
      }
      return ok;
    }
    if (id === 'lite-toggle') {
      const store = useLiteStore.getState();
      const wasActive = isLiteActive(store);
      store.setMode(wasActive ? 'off' : 'manual');
      pushToast({
        tone: 'info',
        title: wasActive ? 'Mode Lite désactivé' : 'Mode Lite activé',
        description: wasActive
          ? undefined
          : 'Arrière-plans figés, flou réduit, widgets secondaires suspendus.',
      });
      return true;
    }
    if (id === 'reset-widgets') {
      useWidgetStore.getState().resetWidgets();
      pushToast({
        tone: 'info',
        title: 'Widgets réinitialisés',
        description: 'Les widgets par défaut sont revenus sur l’accueil.',
      });
      return true;
    }
    if (id === 'clear-read-notifications') {
      const account = useLauncherStore.getState().profile?.pseudo ?? 'local';
      useNotificationsStore.getState().clearRead(account);
      pushToast({ tone: 'info', title: 'Notifications lues supprimées' });
      return true;
    }
    return false;
  };

  const executeCommand = (command: SearchCommand) => {
    if (command.sensitive) {
      setPendingCommand(command);
      return;
    }
    if (runCommand(command.id)) onClose();
  };

  const launchGame = (gameId: string | undefined) => {
    if (!gameId) return;
    const game = games.find((item) => item.id === gameId);
    if (!game) return;
    const script = isScriptPath(game.metadata.path);
    const preferences = usePreferencesStore.getState().preferences;
    if (script && preferences.launch.confirmScripts) {
      const confirmed = window.confirm(
        `« ${game.title} » est un script. Il peut exécuter des commandes sur cet appareil. Lancer quand même ?`,
      );
      if (!confirmed) return;
    }
    requestGameLaunch({
      id: game.id,
      title: game.title,
      allowScripts: script,
      path: typeof game.metadata.path === 'string' ? game.metadata.path : null,
    });
    onClose();
  };

  const handleAction = (item: SearchResultItem) => {
    if (item.kind === 'game') {
      launchGame(item.gameId);
      return;
    }
    if (item.kind === 'widget') {
      if (!item.widgetType) return;
      const id = useWidgetStore.getState().addWidget(item.widgetType);
      if (id) {
        pushToast({
          tone: 'success',
          title: 'Widget ajouté à l’accueil',
          description: item.label,
        });
        onClose();
      }
      return;
    }
    if (item.kind === 'file') {
      if (!item.filePath) return;
      void copyValue(item.filePath, 'Chemin copié');
      onClose();
      return;
    }
    if (item.kind === 'command') {
      if (!item.commandId) return;
      if (item.sensitive) {
        setPendingCommand({
          id: item.commandId,
          label: item.label,
          description: item.hint,
          keywords: [],
          sensitive: true,
        });
        return;
      }
      if (runCommand(item.commandId)) onClose();
      return;
    }
    if (item.to) {
      navigate(item.to);
      onClose();
    }
  };

  const handleInstantPrimary = (value: InstantResult) => {
    if (value.kind === 'calculation') {
      void copyValue(value.result, 'Résultat copié');
      return;
    }
    if (value.kind === 'timer') {
      const id = useWidgetStore.getState().startTimer(value.seconds, value.label);
      if (id) {
        pushToast({
          tone: 'success',
          title: 'Minuteur démarré',
          description: `${formatTimerDuration(value.seconds)} — il apparaît dans le widget Minuteur.`,
        });
        onClose();
      }
      return;
    }
    if (value.kind === 'command') {
      executeCommand(value.command);
      return;
    }
    handleAction(value.match);
  };

  return (
    <>
      <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/65 p-4 pt-[10vh] backdrop-blur-md">
        <button
          type="button"
          aria-label="Fermer la recherche"
          className="absolute inset-0 cursor-default"
          onClick={onClose}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="command-palette-title"
          className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-white/14 bg-base/95 shadow-2xl"
        >
          <h2 id="command-palette-title" className="sr-only">
            Recherche rapide
          </h2>
          <div className="flex items-center gap-2.5 border-b border-white/10 px-3.5 py-3">
            <Search className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.9} aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  setActiveIndex((index) => (results.length === 0 ? 0 : (index + 1) % results.length));
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  setActiveIndex((index) =>
                    results.length === 0 ? 0 : (index - 1 + results.length) % results.length,
                  );
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  if (results.length > 0) handleAction(results[activeIndex]);
                  else if (instant) handleInstantPrimary(instant);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  onClose();
                }
              }}
              placeholder="Jeu, page, paramètre, calcul (12×4), timer 5 min…"
              className="w-full border-0 bg-transparent px-0 py-0 text-sm text-ink-primary outline-none placeholder:text-ink-muted"
              role="combobox"
              aria-expanded="true"
              aria-controls="command-palette-list"
              aria-autocomplete="list"
              aria-activedescendant={results.length > 0 ? `palette-item-${activeIndex}` : undefined}
            />
            <kbd className="shrink-0 rounded border border-white/12 bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-ink-muted">
              Échap
            </kbd>
          </div>

          <div
            ref={listRef}
            id="command-palette-list"
            role="listbox"
            aria-label="Résultats"
            className="max-h-[56vh] overflow-y-auto p-1.5"
          >
            {instant ? (
              <section
                data-testid="instant-result-card"
                aria-label="Résultat instantané"
                className="mb-1.5 rounded-xl border border-accent/30 bg-accent/[0.07] p-2.5"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-accent">
                    {instant.kind === 'calculation' ? (
                      <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : instant.kind === 'timer' ? (
                      <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : instant.kind === 'command' ? (
                      <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Résultat instantané
                  </span>
                  <span className="rounded-full border border-white/12 bg-black/20 px-2 py-0.5 text-[10px] text-ink-secondary">
                    {INSTANT_BADGES[instant.kind]}
                  </span>
                </div>

                {instant.kind === 'calculation' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] text-ink-muted">{instant.expression}</p>
                      <p
                        data-testid="instant-calculation-result"
                        className="truncate text-lg font-semibold text-ink-primary"
                      >
                        = {instant.result}
                      </p>
                      <p className="text-[10px] text-ink-muted">{instant.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyValue(instant.result, 'Résultat copié')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast hover:opacity-90"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copier le résultat
                    </button>
                  </div>
                ) : null}

                {instant.kind === 'timer' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-primary">{instant.label}</p>
                      <p className="text-[11px] text-ink-secondary">{instant.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInstantPrimary(instant)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast hover:opacity-90"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" /> Démarrer le minuteur
                    </button>
                  </div>
                ) : null}

                {instant.kind === 'command' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-primary">{instant.label}</p>
                      <p className="text-[11px] text-ink-secondary">{instant.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => executeCommand(instant.command)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast hover:opacity-90"
                    >
                      <Terminal className="h-3.5 w-3.5" aria-hidden="true" /> Exécuter
                    </button>
                  </div>
                ) : null}

                {instant.kind === 'match' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {(() => {
                        const Icon = iconFor(instant.match);
                        return (
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.05] text-ink-secondary">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                        );
                      })()}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink-primary">{instant.match.label}</p>
                        <p className="truncate text-[11px] text-ink-secondary">{instant.match.hint}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInstantPrimary(instant)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast hover:opacity-90"
                    >
                      {instant.match.kind === 'game' ? (
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : null}
                      {instant.match.actionLabel}
                    </button>
                  </div>
                ) : null}
              </section>
            ) : null}

            {results.length === 0 ? (
              <p className="px-3 py-5 text-center text-xs text-ink-muted">
                {instant
                  ? 'Aucun autre résultat.'
                  : 'Aucun résultat. Essaie un nom de jeu, une page, un calcul (12×4) ou « timer 5 min ».'}
              </p>
            ) : (
              results.map((entry, index) => {
                const selected = index === activeIndex;
                const Icon = iconFor(entry);
                return (
                  <button
                    key={entry.id}
                    id={`palette-item-${index}`}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleAction(entry)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      selected ? 'bg-white/[0.12]' : 'hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.05] text-ink-secondary">
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-ink-primary">
                        {entry.label}
                      </span>
                      <span className="block truncate text-[10px] text-ink-muted">{entry.hint}</span>
                    </span>
                    <span className="shrink-0 text-[10px] text-ink-muted">{entry.actionLabel}</span>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-white/10 px-3.5 py-2 text-[10px] text-ink-muted">
            <span>↑ ↓ pour choisir · Entrée pour ouvrir</span>
            <span className="inline-flex items-center gap-1">
              <Search className="h-3 w-3" strokeWidth={1.9} aria-hidden="true" />
              Recherche locale · résultats instantanés
            </span>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={pendingCommand !== null}
        onClose={() => setPendingCommand(null)}
        onConfirm={() => {
          if (pendingCommand) {
            runCommand(pendingCommand.id);
            setPendingCommand(null);
            onClose();
          }
        }}
        title={`Confirmer : ${pendingCommand?.label ?? ''}`}
        description={`${pendingCommand?.description ?? ''} Cette action modifie ta configuration actuelle.`}
        confirmLabel="Confirmer"
        destructive
      />
    </>
  );
}
