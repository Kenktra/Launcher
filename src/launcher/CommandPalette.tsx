import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  Download,
  Gamepad2,
  Gauge,
  Globe2,
  Home,
  Library,
  PlusCircle,
  Search,
  Settings,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react';
import { useLauncherStore } from './store';
import { usePreferencesStore } from './preferences';
import { requestGameLaunch } from './LaunchCountdown';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const ROUTES = [
  { to: '/', label: 'Accueil', hint: 'Tableau de bord et reprendre', icon: Home },
  { to: '/library', label: 'Ma bibliothèque', hint: 'Tous les jeux de l’appareil', icon: Library },
  { to: '/catalog', label: 'Catalogue', hint: 'Jeux locaux et jeux publiés', icon: Compass },
  { to: '/downloads', label: 'Téléchargements', hint: 'Jeux installés sur cet appareil', icon: Download },
  { to: '/community', label: 'Communauté', hint: 'Recherche, profils et activité', icon: Globe2 },
  { to: '/friends', label: 'Amis', hint: 'Demandes et jeux en commun', icon: Users },
  { to: '/profile', label: 'Mon profil', hint: 'Identité, badges et confidentialité', icon: UserRound },
  { to: '/add', label: 'Ajouter un jeu', hint: 'Choisir un fichier', icon: PlusCircle },
  { to: '/known', label: 'Connus', hint: 'Résultats du scan', icon: Compass },
  { to: '/progress', label: 'Ma progression', hint: 'XP, succès, série', icon: TrendingUp },
  { to: '/control-center', label: 'Centre de contrôle', hint: 'Modules et réglages', icon: Gauge },
  { to: '/settings', label: 'Réglages', hint: 'Tout personnaliser', icon: Settings },
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isScriptPath(path: unknown): boolean {
  return typeof path === 'string' && /\.(sh|command|bat|cmd)$/i.test(path);
}

type PaletteEntry =
  | { kind: 'game'; id: string; label: string; hint: string; path?: string | null }
  | { kind: 'route'; id: string; label: string; hint: string; to: string };

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const games = useLauncherStore((state) => state.games);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const entries = useMemo<PaletteEntry[]>(() => {
    const search = normalize(query.trim());
    const routeEntries = ROUTES.filter((route) =>
      search ? normalize(`${route.label} ${route.hint}`).includes(search) : true,
    ).map((route) => ({
      kind: 'route' as const,
      id: `route-${route.to}`,
      label: route.label,
      hint: route.hint,
      to: route.to,
    }));

    const gameEntries = games
      .filter((game) => (search ? normalize(`${game.title} ${game.platform}`).includes(search) : true))
      .sort(
        (left, right) =>
          new Date(right.lastLaunchedAt || right.addedAt).getTime() -
          new Date(left.lastLaunchedAt || left.addedAt).getTime(),
      )
      .slice(0, search ? 10 : 5)
      .map((game) => ({
        kind: 'game' as const,
        id: `game-${game.id}`,
        label: game.title,
        hint: game.lastLaunchedAt ? 'Dernier lancement récent' : 'Dans la bibliothèque',
        path: typeof game.metadata.path === 'string' ? game.metadata.path : null,
      }));

    if (search) return [...gameEntries, ...routeEntries];
    return [...routeEntries.slice(0, 5), ...gameEntries, ...routeEntries.slice(5)];
  }, [games, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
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
    setActiveIndex((current) => Math.min(current, Math.max(0, entries.length - 1)));
  }, [entries.length]);

  useEffect(() => {
    if (!open) return;
    const element = document.getElementById(`palette-item-${activeIndex}`);
    element?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  const choose = (entry: PaletteEntry | undefined) => {
    if (!entry) return;
    if (entry.kind === 'route') {
      navigate(entry.to);
      onClose();
      return;
    }
    const game = games.find((item) => `game-${item.id}` === entry.id);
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

  return (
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
                setActiveIndex((index) => (entries.length === 0 ? 0 : (index + 1) % entries.length));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex((index) =>
                  entries.length === 0 ? 0 : (index - 1 + entries.length) % entries.length,
                );
              } else if (event.key === 'Enter') {
                event.preventDefault();
                choose(entries[activeIndex]);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              }
            }}
            placeholder="Chercher un jeu ou une page…"
            className="w-full border-0 bg-transparent px-0 py-0 text-sm text-ink-primary outline-none placeholder:text-ink-muted"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-list"
            aria-autocomplete="list"
            aria-activedescendant={entries.length > 0 ? `palette-item-${activeIndex}` : undefined}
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
          className="max-h-[52vh] overflow-y-auto p-1.5"
        >
          {entries.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-ink-muted">
              Aucun résultat. Essaie le nom d’un jeu ou d’une page.
            </p>
          ) : (
            entries.map((entry, index) => {
              const selected = index === activeIndex;
              const Icon = entry.kind === 'route'
                ? ROUTES.find((route) => route.to === entry.to)?.icon ?? Home
                : Gamepad2;
              return (
                <button
                  key={entry.id}
                  id={`palette-item-${index}`}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(entry)}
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
                  {entry.kind === 'game' ? (
                    <span className="shrink-0 text-[10px] text-ink-muted">Entrée</span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-white/10 px-3.5 py-2 text-[10px] text-ink-muted">
          <span>↑ ↓ pour choisir · Entrée pour ouvrir</span>
          <span className="inline-flex items-center gap-1">
            <Search className="h-3 w-3" strokeWidth={1.9} aria-hidden="true" />
            Recherche locale
          </span>
        </div>
      </div>
    </div>
  );
}
