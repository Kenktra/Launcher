import { useCallback, useEffect, useRef, useState, type FocusEvent as ReactFocusEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  ChevronDown,
  Gamepad2,
  Image as ImageIcon,
  Loader2,
  Lock,
  MousePointer2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Trash2,
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { CoverImage } from '@/components/ui/CoverImage';
import { isTauriRuntime } from '@/config/env';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { BackgroundScene } from './backgrounds/BackgroundScene';
import {
  BACKGROUND_OPTIONS,
  BACKGROUND_PAGES,
  DEFAULT_BACKGROUND_ID,
  pageKeyForPath,
  resolveBackgroundId,
  visibleBackgroundOptions,
} from './backgrounds/catalog';
import { useLauncherStore } from './store';
import { useGameHoverRipple } from './hoverRipple';
import { useEffectiveReducedMotion } from './useEffectiveReducedMotion';
import { bridge } from './bridge';
import { extractPaletteFromImage, paletteFromSource } from './palette';
import { useThemeStore, LIQUID_GLASS_THEMES, LIQUID_GLASS_THEME_LIST } from '@/stores/themeStore';
import { useCustomizerStore } from './customizer/store';
import type { LocalGame, Palette, Platform } from './types';
import { OnyxMascot } from './mascot/OnyxMascot';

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
  const coverRef = useRef<HTMLDivElement | null>(null);
  const hovered = useRef(false);
  const focused = useRef(false);
  const tokenRef = useRef(0);
  const startingRef = useRef(false);
  const ripple = useGameHoverRipple();
  const rippleRef = useRef(ripple);
  const reducedMotion = useEffectiveReducedMotion();
  const paletteRef = useRef<Palette | null>(null);
  const paletteKeyRef = useRef('');
  const gameId = game.id;
  const coverSource = game.coverUrl ?? '';

  /**
   * Palette de la jaquette réellement affichée. L'image peut changer de
   * source (jaquette auto, image de secours) : le cache est donc lié à
   * l'identifiant du jeu et à l'URL affichée, pas seulement au jeu.
   */
  const resolveCardPalette = useCallback(async (): Promise<Palette | null> => {
    const image = coverRef.current?.querySelector('img') ?? null;
    const source = image?.currentSrc || image?.src || coverSource;
    const key = `${gameId}|${source}`;
    if (paletteRef.current && paletteKeyRef.current === key) return paletteRef.current;

    if (image) {
      if (!image.complete) {
        try {
          // Attendre le décodage évite de lire une image encore vide. Un
          // décodage qui échoue n'empêche pas de tenter la source ensuite.
          await image.decode();
        } catch {
          // On poursuit avec la largeur naturelle et le repli par URL.
        }
      }
      if (image.naturalWidth > 0) {
        const direct = extractPaletteFromImage(image, key);
        if (direct) {
          paletteRef.current = direct;
          paletteKeyRef.current = key;
          return direct;
        }
      }
    }

    let palette = source ? await paletteFromSource(source, key) : null;
    // Le protocole d'asset natif peut interdire la lecture canvas : le
    // backend Rust lit alors le même fichier de jaquette.
    if (!palette && isTauriRuntime() && game.coverUrl) {
      try {
        palette = await bridge.getPalette(game.coverUrl, key);
      } catch {
        palette = null;
      }
    }
    if (palette) {
      paletteRef.current = palette;
      paletteKeyRef.current = key;
    }
    return palette;
  }, [coverSource, game.coverUrl, gameId]);

  useEffect(() => {
    rippleRef.current = ripple;
  }, [ripple]);

  useEffect(() => {
    paletteRef.current = null;
    paletteKeyRef.current = '';
    // Masque coupé : aucune palette à extraire pour un effet invisible.
    if (!ripple.enabled) return;
    let alive = true;
    const run = () => {
      if (!alive) return;
      void resolveCardPalette().then((value) => {
        if (alive && value) paletteRef.current = value;
      });
    };
    // L'image est montée juste après cet effet : un frame suffit pour la lire.
    const frame =
      typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(run)
        : window.setTimeout(run, 0);
    return () => {
      alive = false;
      if (typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(frame);
      } else {
        window.clearTimeout(frame);
      }
    };
  }, [resolveCardPalette, ripple.enabled]);

  useEffect(
    () => () => {
      if (tokenRef.current) {
        rippleRef.current.end(tokenRef.current);
        tokenRef.current = 0;
      }
    },
    [],
  );

  const startPalette = () => {
    if (!ripple.enabled || reducedMotion || tokenRef.current || startingRef.current) return;
    if (!cardRef.current) return;
    startingRef.current = true;
    // Toujours relire la jaquette affichée : si l'image a changé depuis le
    // montage, la clé diffère et une nouvelle palette est extraite.
    const request = resolveCardPalette();
    void request
      .then((palette) => {
        if (!palette || reducedMotion) return;
        if (!hovered.current && !focused.current) return;
        if (tokenRef.current || !cardRef.current) return;
        tokenRef.current = ripple.start(cardRef.current, palette, gameId);
      })
      .finally(() => {
        startingRef.current = false;
      });
  };

  const stopPalette = (point?: { x: number; y: number }) => {
    if (!tokenRef.current) return;
    rippleRef.current.end(tokenRef.current, point);
    tokenRef.current = 0;
  };

  const handlePointerEnter = () => {
    hovered.current = true;
    startPalette();
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    hovered.current = false;
    if (!focused.current) stopPalette({ x: event.clientX, y: event.clientY });
  };

  const handleTouchStart = () => {
    hovered.current = true;
    startPalette();
  };

  const handleTouchEnd = () => {
    hovered.current = false;
    if (!focused.current) stopPalette();
  };

  const handleFocus = (event: ReactFocusEvent<HTMLDivElement>) => {
    if (focused.current) return;
    const target = event.target as HTMLElement;
    if (!target.matches(':focus-visible')) return;
    focused.current = true;
    startPalette();
  };

  const handleBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    focused.current = false;
    if (!hovered.current) stopPalette();
  };

  return (
    <div
      ref={cardRef}
      data-game-id={game.id}
      className="game-card liquid-glass-panel group relative flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-surface/80 outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      tabIndex={0}
      role="group"
      aria-label={game.title}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <div ref={coverRef} data-game-cover className="relative aspect-[16/9] overflow-hidden bg-black/40">
        <CoverImage
          src={game.coverUrl}
          alt={game.title}
          fallbackTitle={game.title}
          fallbackSubtitle={PLATFORM_LABELS[game.platform]}
          className="h-full w-full transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5 sm:p-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-white drop-shadow">{game.title}</h3>
            <div className="mt-1 flex items-center gap-2">
              <PlatformBadge platform={game.platform} />
              <span className="whitespace-nowrap text-[10px] text-white/70">{formatDuration(game.playtimeSeconds)}</span>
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

      <div className="flex items-center gap-1.5 px-2 py-2 sm:gap-2 sm:px-3 sm:py-2.5">
        <button
          type="button"
          onClick={onLaunch}
          className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-2 py-2 text-[11px] font-semibold text-accent-contrast transition-opacity hover:opacity-90 sm:px-3 sm:text-xs"
          title="Lancer le jeu"
        >
          <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          Lancer
        </button>
        <button
          type="button"
          onClick={onSetCover}
          title="Changer la jaquette"
          aria-label="Changer la jaquette"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-secondary transition-colors hover:bg-elevated hover:text-ink-primary sm:h-8 sm:w-8"
        >
          <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          title="Retirer de la bibliothèque"
          aria-label="Retirer de la bibliothèque"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-secondary transition-colors hover:bg-elevated hover:text-ink-primary sm:h-8 sm:w-8"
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
  const account = useCustomizerStore((state) => state.accounts[state.activeAccount]);
  const selectTheme = useCustomizerStore((state) => state.selectTheme);
  const resetTheme = useCustomizerStore((state) => state.resetTheme);
  const isThemeModified = useCustomizerStore((state) => state.isThemeModified);
  const dedsecUnlocked = useCustomizerStore((state) => state.dedsecUnlocked);
  const saveSettings = useLauncherStore((state) => state.saveSettings);
  const [open, setOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const customThemes = account?.customThemes ?? [];
  const selectedThemeId = account?.selectedThemeId ?? themeId;
  const activeCustom = customThemes.find((theme) => theme.id === selectedThemeId);
  const activeName = activeCustom?.name ?? activeTheme.name;
  const activeModified = !activeCustom && isThemeModified(selectedThemeId);

  const showDedsec = dedsecUnlocked || themeId === 'dedsec';
  const entries = [
    ...LIQUID_GLASS_THEME_LIST.filter((theme) => theme.id !== 'dedsec' || showDedsec).map((theme) => ({
      id: theme.id,
      name: theme.name,
      subtitle: theme.subtitle,
      badge: theme.badge,
      swatches: theme.previewSwatches,
      custom: false,
    })),
    ...customThemes.map((theme) => ({
      id: theme.id,
      name: theme.name,
      subtitle: 'Thème personnel',
      badge: 'Perso',
      swatches: LIQUID_GLASS_THEMES[theme.baseThemeId]?.previewSwatches ?? activeTheme.previewSwatches,
      custom: true,
    })),
  ];

  const choose = (entry: (typeof entries)[number]) => {
    if (!entry.custom && entry.id === selectedThemeId && isThemeModified(entry.id)) {
      setResetTarget(entry.id);
      setOpen(false);
      return;
    }
    selectTheme(entry.id);
    setOpen(false);
    const baseThemeId = entry.custom
      ? customThemes.find((theme) => theme.id === entry.id)?.baseThemeId ?? themeId
      : entry.id;
    void saveSettings({ themeId: baseThemeId });
  };

  const confirmReset = () => {
    if (resetTarget) resetTheme(resetTarget);
    setResetTarget(null);
  };
  const resetName = entries.find((entry) => entry.id === resetTarget)?.name ?? activeName;

  return (
    <>
      <div className="relative" ref={rootRef}>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white/[0.04] px-3 py-2 text-left transition-colors hover:bg-white/[0.08] ${
            activeModified || activeCustom ? 'border-accent/60 ring-1 ring-accent/40' : 'border-white/10'
          } ${compact ? 'text-xs' : 'text-sm'}`}
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              className="h-4 w-4 shrink-0 rounded-full border border-white/30"
              style={{
                background:
                  'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary), var(--accent-primary))',
              }}
            />
            <span className="truncate text-ink-primary">{activeName}</span>
            {activeModified ? (
              <span className="shrink-0 rounded bg-accent/15 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-accent">
                Modifié
              </span>
            ) : activeCustom ? (
              <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-ink-secondary">
                Perso
              </span>
            ) : null}
          </span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={1.8} aria-hidden="true" />
        </button>

        {open ? (
          <div
            role="listbox"
            aria-label="Thèmes"
            className={`absolute left-0 z-50 max-h-80 w-72 overflow-y-auto rounded-xl border border-white/14 bg-base/95 p-1.5 shadow-2xl backdrop-blur-xl ${
              compact ? 'bottom-full mb-2' : 'top-full mt-2'
            }`}
          >
            {entries.map((entry) => {
              const selected = entry.id === selectedThemeId;
              const modified = !entry.custom && isThemeModified(entry.id);
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => choose(entry)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    selected ? 'bg-white/[0.12]' : 'hover:bg-white/[0.06]'
                  } ${selected && (modified || entry.custom) ? 'ring-1 ring-inset ring-accent/80' : ''}`}
                >
                  <span
                    className="h-7 w-7 shrink-0 rounded-lg border border-white/20"
                    style={{
                      background: `linear-gradient(135deg, ${entry.swatches[0]}, ${entry.swatches[1]}, ${entry.swatches[2]})`,
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-ink-primary">{entry.name}</span>
                    <span className="block truncate text-[10px] text-ink-muted">{entry.subtitle}</span>
                  </span>
                  {modified ? (
                    <span
                      title="Clique sur ce thème pour revenir aux valeurs par défaut"
                      className="shrink-0 rounded border border-accent/50 bg-accent/15 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-accent"
                    >
                      Modifié
                    </span>
                  ) : entry.custom ? (
                    <span className="shrink-0 rounded border border-white/15 bg-white/10 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-ink-secondary">
                      Perso
                    </span>
                  ) : entry.badge ? (
                    <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-ink-secondary">
                      {entry.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={resetTarget !== null}
        onClose={() => setResetTarget(null)}
        onConfirm={confirmReset}
        title="Revenir au style de base ?"
        description={`Les couleurs et la disposition modifiées de « ${resetName} » seront effacées.`}
        confirmLabel="Oui, réinitialiser"
      >
        <p className="text-xs leading-relaxed text-ink-secondary">
          Le thème de base revient, sans tes changements personnels.
        </p>
      </ConfirmDialog>
    </>
  );
}

export function InterfaceCustomizer() {
  const activeTheme = useThemeStore((state) => state.activeTheme);
  const customization = useThemeStore((state) => state.customization);
  const customized = useThemeStore((state) => state.hasCustomization);
  const customizeUi = useThemeStore((state) => state.customizeUi);
  const resetCustomization = useThemeStore((state) => state.resetCustomization);
  const startEditing = useCustomizerStore((state) => state.startEditing);
  const location = useLocation();
  const dedsecUnlocked = useCustomizerStore((state) => state.dedsecUnlocked);
  const [open, setOpen] = useState(false);
  const [backgroundPage, setBackgroundPage] = useState(() => pageKeyForPath(location.pathname));

  const backgrounds = customization.backgrounds ?? {};
  const backgroundId = resolveBackgroundId(backgrounds[backgroundPage]);
  const backgroundOption =
    BACKGROUND_OPTIONS.find((option) => option.id === backgroundId) ?? BACKGROUND_OPTIONS[0];
  const backgroundOptions = visibleBackgroundOptions(dedsecUnlocked || backgroundId === 'dedsec');
  const backgroundPageLabel =
    BACKGROUND_PAGES.find((page) => page.key === backgroundPage)?.label ?? 'Accueil';

  const setPageBackground = (id: string) => {
    const next = { ...backgrounds };
    if (id === DEFAULT_BACKGROUND_ID) delete next[backgroundPage];
    else next[backgroundPage] = id;
    customizeUi({ backgrounds: Object.keys(next).length > 0 ? next : null });
  };

  const accent = customization.accent ?? activeTheme.accentPrimary;
  const canvas = customization.canvas ?? activeTheme.canvas;
  const borderColor = customization.borderColor ?? '#ffffff';
  const borderWidth = customization.borderWidth ?? 1;
  const radius = customization.radius ?? activeTheme.radiusCard ?? 16;
  const spacing = customization.spacing ?? 4;

  return (
    <div className={`mt-4 rounded-xl border p-4 ${customized ? 'border-accent/50 bg-accent/[0.06]' : 'border-white/10 bg-black/15'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium text-ink-primary">
            <SlidersHorizontal className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Modifier toute l’interface
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
            Couleurs, fonds animés, bordures, arrondis et espacements. Le thème choisi reste la base.
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            Pour déplacer et styler chaque élément, ouvre l’éditeur visuel.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
              customized ? 'border-accent/60 bg-accent/15 text-accent' : 'border-white/10 text-ink-muted'
            }`}
          >
            {customized ? 'Modifié' : 'Défaut'}
          </span>
          <button
            type="button"
            onClick={startEditing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast"
          >
            <MousePointer2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Éditeur visuel
          </button>
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
            aria-expanded={open}
          >
            {open ? 'Fermer' : 'Personnaliser'}
          </button>
        </div>
      </div>

      {open ? (
        <div className="mt-4 space-y-4 border-t border-white/10 pt-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
                Couleur principale
                <span className="font-mono text-[10px] text-ink-muted">{accent}</span>
              </span>
              <input
                type="color"
                value={accent}
                onChange={(event) => customizeUi({ accent: event.target.value })}
                className="h-9 w-full cursor-pointer rounded-lg border border-white/14 bg-black/20 p-1"
                aria-label="Couleur principale de l’interface"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
                Couleur de fond
                <span className="font-mono text-[10px] text-ink-muted">{canvas}</span>
              </span>
              <input
                type="color"
                value={canvas}
                onChange={(event) => customizeUi({ canvas: event.target.value })}
                className="h-9 w-full cursor-pointer rounded-lg border border-white/14 bg-black/20 p-1"
                aria-label="Couleur de fond de l’interface"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
                Couleur des bordures
                <span className="font-mono text-[10px] text-ink-muted">{borderColor}</span>
              </span>
              <input
                type="color"
                value={borderColor}
                onChange={(event) => customizeUi({ borderColor: event.target.value })}
                className="h-9 w-full cursor-pointer rounded-lg border border-white/14 bg-black/20 p-1"
                aria-label="Couleur des bordures"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
                Épaisseur des bordures
                <span className="text-[10px] text-ink-muted">{borderWidth} px</span>
              </span>
              <input
                type="range"
                min={0}
                max={3}
                step={1}
                value={borderWidth}
                onChange={(event) => customizeUi({ borderWidth: Number(event.target.value) })}
                className="w-full accent-[var(--accent-primary)]"
                aria-label="Épaisseur des bordures"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
                Arrondi des panneaux
                <span className="text-[10px] text-ink-muted">{radius} px</span>
              </span>
              <input
                type="range"
                min={0}
                max={28}
                step={2}
                value={radius}
                onChange={(event) => customizeUi({ radius: Number(event.target.value) })}
                className="w-full accent-[var(--accent-primary)]"
                aria-label="Arrondi des panneaux"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
                Espacement général
                <span className="text-[10px] text-ink-muted">{spacing} px</span>
              </span>
              <input
                type="range"
                min={3}
                max={6}
                step={0.5}
                value={spacing}
                onChange={(event) => customizeUi({ spacing: Number(event.target.value) })}
                className="w-full accent-[var(--accent-primary)]"
                aria-label="Espacement général de l’interface"
              />
            </label>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/15 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-ink-primary">Fonds animés</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                  Choisis un fond différent pour chaque page. Les couleurs viennent du thème actif.{' '}
                  {backgroundOptions.filter((option) => option.reactive).length} fonds réagissent à la souris.
                </p>
              </div>
              <span className="rounded-full border border-accent/35 bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                {backgroundOptions.length} choix
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {BACKGROUND_PAGES.map((page) => (
                <button
                  key={page.key}
                  type="button"
                  onClick={() => setBackgroundPage(page.key)}
                  aria-pressed={backgroundPage === page.key}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    backgroundPage === page.key
                      ? 'border-accent/60 bg-accent/12 text-accent'
                      : 'border-white/10 bg-white/[0.03] text-ink-secondary hover:bg-white/[0.07]'
                  }`}
                >
                  {page.label}
                </button>
              ))}
            </div>

            <div className="relative mt-3 h-36 overflow-hidden rounded-xl border border-white/12 bg-black/30">
              <BackgroundScene id={backgroundId} preview />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              <div className="absolute inset-x-3 bottom-2 flex items-end justify-between gap-2">
                <span className="rounded-md bg-black/45 px-2 py-1 text-[10px] font-medium text-white/90 backdrop-blur-sm">
                  {backgroundPageLabel} · {backgroundOption.name}
                </span>
                <span className="rounded-md bg-black/35 px-2 py-1 text-[10px] text-white/60 backdrop-blur-sm">
                  Aperçu
                </span>
              </div>
            </div>

            <div className="mt-3 grid max-h-80 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
              {backgroundOptions.map((option) => {
                const active = backgroundId === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setPageBackground(option.id)}
                    aria-pressed={active}
                    title={option.description}
                    className={`group overflow-hidden rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-accent/70 bg-accent/10'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                    }`}
                  >
                    <div className="relative block h-16 overflow-hidden bg-black/30">
                      <BackgroundScene id={option.id} preview paused />
                      {option.reactive ? (
                        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded bg-black/45 px-1 py-0.5 text-[8px] font-medium uppercase tracking-wide text-white/75 backdrop-blur-sm">
                          <MousePointer2 className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                          Souris
                        </span>
                      ) : null}
                      {active ? (
                        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent shadow-[0_0_10px_var(--accent-primary)]" />
                      ) : null}
                    </div>
                    <span className="block px-2 py-1.5 text-[10px] font-medium text-ink-secondary group-hover:text-ink-primary">
                      {option.name}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-ink-muted">
              Survole une vignette pour voir son mouvement. Le fond de la page Réglages change tout de suite ; les autres pages gardent leur propre choix.
            </p>
            <p className="mt-1 flex items-center gap-1 text-[10px] leading-relaxed text-ink-muted">
              <Lock className="h-3 w-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              {dedsecUnlocked
                ? 'Signal pirate débloqué : le fond DedSec est disponible.'
                : 'Un fond classifié attend un mot-clé. Tape-le au clavier, hors d’un champ de saisie.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] leading-relaxed text-ink-muted">
              Clique sur le thème actif dans la liste pour revenir au style de base. Une confirmation s’affiche. Les réglages restent sur ce compte local.
            </p>
            <button
              type="button"
              onClick={() => resetCustomization()}
              disabled={!customized}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Réinitialiser l’apparence
            </button>
          </div>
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
    <div className="relative z-10 flex min-h-[60vh] flex-col items-center justify-center gap-2 text-ink-secondary">
      <OnyxMascot expression="thinking" pose="float" size={68} glow />
      <p className="flex items-center gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.7} aria-hidden="true" />
        {label}
      </p>
      <p className="text-[0.625rem] font-semibold uppercase tracking-[0.2em] text-ink-muted">
        Onyx Boot
      </p>
    </div>
  );
}