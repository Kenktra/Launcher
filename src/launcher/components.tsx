import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  Gamepad2,
  Image as ImageIcon,
  Loader2,
  Play,
  Star,
  Trash2,
} from 'lucide-react';
import { CoverImage } from '@/components/ui/CoverImage';
import { useLauncherStore } from './store';
import { bridge } from './bridge';
import { useThemeStore, LIQUID_GLASS_THEME_LIST } from '@/stores/themeStore';
import type { LocalGame, Palette, Platform } from './types';

export const PLATFORM_LABELS: Record<Platform, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
  android: 'Android',
  ios: 'iOS',
  unknown: 'Inconnu',
};

export function PlatformBadge({ platform }: { platform: Platform }) {
  return (
    <span className="inline-flex items-center rounded-md border border-white/12 bg-black/25 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/80">
      {PLATFORM_LABELS[platform]}
    </span>
  );
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds < 60) return `${Math.max(0, Math.round(seconds))} s`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours > 0) return `${hours} h ${minutes.toString().padStart(2, '0')}`;
  return `${minutes} min`;
}

export function formatRelativeDate(value?: string | null): string {
  if (!value) return 'Jamais';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Inconnu';
  const diff = Date.now() - date.getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days <= 0) return "Aujourd'hui";
  if (days === 1) return 'Hier';
  if (days < 30) return `Il y a ${days} j`;
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function paletteToRgb(color: number[] | undefined): string {
  if (!color || color.length < 3) return 'D7DBE0';
  return color.slice(0, 3).map((channel) => Math.max(0, Math.min(255, Math.round(channel)))).join(', ');
}

export function GameCard({
  game,
  onLaunch,
  onToggleFavorite,
  onRemove,
  onSetCover,
}: {
  game: LocalGame;
  onLaunch: () => void;
  onToggleFavorite: () => void;
  onRemove: () => void;
  onSetCover: () => void;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [palette, setPalette] = useState<Palette | null>(null);

  useEffect(() => {
    setPalette(null);
  }, [game.coverUrl]);

  const activatePalette = () => {
    if (palette || !game.coverUrl) return;
    void bridge
      .getPalette(game.coverUrl)
      .then((value) => setPalette(value))
      .catch(() => undefined);
  };

  const accent = paletteToRgb(palette?.dominant);
  const secondary = paletteToRgb(palette?.colors?.[2]);
  const tertiary = paletteToRgb(palette?.colors?.[3]);

  const handlePointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const element = cardRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    element.style.setProperty('--pointer-x', `${((event.clientX - rect.left) / rect.width) * 100}%`);
    element.style.setProperty('--pointer-y', `${((event.clientY - rect.top) / rect.height) * 100}%`);
  };

  return (
    <div
      ref={cardRef}
      className="game-card liquid-glass-panel group relative flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-surface/80"
      style={
        {
          '--game-accent': accent,
          '--game-secondary': secondary,
          '--game-tertiary': tertiary,
        } as CSSProperties
      }
      onPointerEnter={activatePalette}
      onPointerMove={handlePointer}
      onTouchStart={activatePalette}
    >
      <div className="relative aspect-[16/9] overflow-hidden bg-black/40">
        <CoverImage
          src={game.coverUrl}
          alt={game.title}
          fallbackTitle={game.title}
          fallbackSubtitle={PLATFORM_LABELS[game.platform]}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
        <div className="game-card-glow pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-white drop-shadow">{game.title}</h3>
            <div className="mt-1 flex items-center gap-2">
              <PlatformBadge platform={game.platform} />
              {game.remote ? (
                <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white/80">
                  Distant
                </span>
              ) : null}
              <span className="text-[10px] text-white/70">{formatDuration(game.playtimeSeconds)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleFavorite}
            title={game.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            aria-label={game.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border backdrop-blur transition-colors ${
              game.favorite
                ? 'border-amber-300/40 bg-amber-300/20 text-amber-200'
                : 'border-white/15 bg-black/30 text-white/75 hover:text-white'
            }`}
          >
            <Star className={`h-4 w-4 ${game.favorite ? 'fill-current' : ''}`} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 px-3 py-2.5">
        <button
          type="button"
          onClick={onLaunch}
          disabled={game.remote}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/45"
          title={game.remote ? 'Ce jeu appartient à un autre appareil' : 'Lancer le jeu'}
        >
          <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          {game.remote ? 'Distant' : 'Lancer'}
        </button>
        <button
          type="button"
          onClick={onSetCover}
          title="Changer la jaquette"
          aria-label="Changer la jaquette"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-ink-secondary transition-colors hover:bg-elevated hover:text-ink-primary"
        >
          <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          title="Retirer de la bibliothèque"
          aria-label="Retirer de la bibliothèque"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-ink-secondary transition-colors hover:bg-elevated hover:text-ink-primary"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const themeId = useThemeStore((state) => state.themeId);
  const activeTheme = useThemeStore((state) => state.activeTheme);
  const setThemeId = useThemeStore((state) => state.setThemeId);
  const saveSettings = useLauncherStore((state) => state.saveSettings);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const choose = (nextId: string) => {
    setThemeId(nextId);
    setOpen(false);
    void saveSettings({ themeId: nextId });
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-left transition-colors hover:bg-white/[0.08] ${
          compact ? 'text-xs' : 'text-sm'
        }`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="h-4 w-4 shrink-0 rounded-full border border-white/30"
            style={{
              background: `linear-gradient(135deg, ${activeTheme.previewSwatches[0]}, ${activeTheme.previewSwatches[1]}, ${activeTheme.previewSwatches[2]})`,
            }}
          />
          <span className="truncate text-ink-primary">{activeTheme.name}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={1.8} aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Thèmes"
          className="absolute bottom-full left-0 z-50 mb-2 max-h-80 w-72 overflow-y-auto rounded-xl border border-white/14 bg-base/95 p-1.5 shadow-2xl backdrop-blur-xl"
        >
          {LIQUID_GLASS_THEME_LIST.map((theme) => (
            <button
              key={theme.id}
              type="button"
              role="option"
              aria-selected={theme.id === themeId}
              onClick={() => choose(theme.id)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                theme.id === themeId ? 'bg-white/[0.12]' : 'hover:bg-white/[0.06]'
              }`}
            >
              <span
                className="h-7 w-7 shrink-0 rounded-lg border border-white/20"
                style={{
                  background: `linear-gradient(135deg, ${theme.previewSwatches[0]}, ${theme.previewSwatches[1]}, ${theme.previewSwatches[2]})`,
                }}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-ink-primary">{theme.name}</span>
                <span className="block truncate text-[10px] text-ink-muted">{theme.subtitle}</span>
              </span>
              {theme.badge ? (
                <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-ink-secondary">
                  {theme.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-ink-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="liquid-glass-panel flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/16 px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-ink-secondary">
        {icon ?? <Gamepad2 className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
      </div>
      <h2 className="text-base font-semibold text-ink-primary">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-ink-secondary">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</span>
        {icon ? <span className="text-ink-muted">{icon}</span> : null}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary">{value}</p>
      {detail ? <p className="mt-1 text-xs text-ink-secondary">{detail}</p> : null}
    </div>
  );
}

export function LoadingScreen({ label = 'Chargement de la bibliothèque…' }: { label?: string }) {
  return (
    <div className="relative z-10 flex min-h-[60vh] flex-col items-center justify-center gap-3 text-ink-secondary">
      <Loader2 className="h-7 w-7 animate-spin" strokeWidth={1.7} aria-hidden="true" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function ProfileAvatar({ profile, size = 'md' }: { profile: { displayName: string; avatarUrl?: string | null }; size?: 'sm' | 'md' | 'lg' }) {
  const dimensions = size === 'lg' ? 'h-20 w-20 text-2xl' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-11 w-11 text-base';
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-white/[0.08] font-semibold text-ink-primary ${dimensions}`}>
      {profile.avatarUrl ? (
        <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        profile.displayName.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

export function ProfileLink({ profile }: { profile: { pseudo: string; displayName: string; avatarUrl?: string | null } }) {
  return (
    <Link to={`/u/${profile.pseudo}`} className="flex min-w-0 items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-white/[0.06]">
      <ProfileAvatar profile={profile} size="sm" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink-primary">{profile.displayName}</span>
        <span className="block truncate text-xs text-ink-muted">@{profile.pseudo}</span>
      </span>
    </Link>
  );
}
