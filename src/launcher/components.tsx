import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  ChevronDown,
  Gamepad2,
  Image as ImageIcon,
  Loader2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Trash2,
} from 'lucide-react';
import { CoverImage } from '@/components/ui/CoverImage';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { isTauriRuntime } from '@/config/env';
import { useLauncherStore } from './store';
import { bridge } from './bridge';
import { useThemeStore, LIQUID_GLASS_THEMES, LIQUID_GLASS_THEME_LIST } from '@/stores/themeStore';
import { useCustomizerStore } from './customizer/store';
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

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function hslToRgb(hue: number, saturation: number, lightness: number): number[] {
  const s = saturation / 100;
  const l = lightness / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const normalizedHue = (((hue % 360) + 360) % 360) / 60;
  const second = chroma * (1 - Math.abs((normalizedHue % 2) - 1));
  let red = 0;
  let green = 0;
  let blue = 0;
  if (normalizedHue < 1) [red, green, blue] = [chroma, second, 0];
  else if (normalizedHue < 2) [red, green, blue] = [second, chroma, 0];
  else if (normalizedHue < 3) [red, green, blue] = [0, chroma, second];
  else if (normalizedHue < 4) [red, green, blue] = [0, second, chroma];
  else if (normalizedHue < 5) [red, green, blue] = [second, 0, chroma];
  else [red, green, blue] = [chroma, 0, second];
  const match = l - chroma / 2;
  return [red, green, blue].map((channel) => Math.round((channel + match) * 255));
}

function rgbToHsl(color: number[]): [number, number, number] {
  const red = (color[0] ?? 0) / 255;
  const green = (color[1] ?? 0) / 255;
  const blue = (color[2] ?? 0) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  if (max === min) return [0, 0, lightness * 100];
  const delta = max - min;
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue = 0;
  if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return [hue * 60, saturation * 100, lightness * 100];
}

function shiftLightness(color: number[], delta: number): number[] {
  const [hue, saturation, lightness] = rgbToHsl(color);
  return hslToRgb(hue, saturation, Math.min(96, Math.max(8, lightness + delta)));
}

/** Garde la teinte de la jaquette, mais force une luminosité lisible sur fond sombre. */
function readableAccent(color: number[] | undefined): number[] {
  if (!color || color.length < 3) return [215, 219, 224];
  const [hue, saturation, lightness] = rgbToHsl(color);
  return hslToRgb(hue, saturation, Math.min(72, Math.max(52, lightness)));
}

function contrastColor(color: number[]): string {
  const [red, green, blue] = color.slice(0, 3).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const withWhite = 1.05 / (luminance + 0.05);
  const withDark = (luminance + 0.05) / 0.053;
  return withDark >= withWhite ? '#0a0c10' : '#ffffff';
}

/** Palette déterministe de la jaquette de secours, sans lire de fichier. */
function fallbackPalette(title: string): Palette {
  const hash = hashString(title || 'Jeu');
  const hue = hash % 360;
  const accentHue = (hue + 58) % 360;
  return {
    colors: [
      hslToRgb(hue, 46, 13),
      hslToRgb(accentHue, 38, 22),
      hslToRgb(accentHue, 80, 62),
      hslToRgb(hue, 52, 8),
      [255, 255, 255],
    ],
    dominant: hslToRgb(accentHue, 66, 58),
  };
}

function paintGamePalette(palette: Palette): void {
  const root = document.documentElement;
  const accent = readableAccent(palette.dominant);
  const secondary = readableAccent(palette.colors?.[2] ?? palette.dominant);
  const tertiary = readableAccent(palette.colors?.[1] ?? palette.colors?.[2]);
  root.style.setProperty('--accent-primary', `rgb(${accent.join(', ')})`);
  root.style.setProperty('--accent-hover', `rgb(${shiftLightness(accent, 10).join(', ')})`);
  root.style.setProperty('--accent-soft', `rgba(${accent.join(', ')}, 0.2)`);
  root.style.setProperty('--accent-secondary', `rgb(${secondary.join(', ')})`);
  root.style.setProperty('--accent-secondary-hover', `rgb(${shiftLightness(secondary, 10).join(', ')})`);
  root.style.setProperty('--accent-contrast', contrastColor(accent));
  root.style.setProperty('--accent-primary-rgb', accent.join(', '));
  root.style.setProperty('--orb-primary', `rgba(${accent.join(', ')}, 0.22)`);
  root.style.setProperty('--orb-secondary', `rgba(${secondary.join(', ')}, 0.18)`);
  root.style.setProperty('--orb-tertiary', `rgba(${tertiary.join(', ')}, 0.2)`);
  root.style.setProperty('--wave-crest-primary', `rgb(${shiftLightness(accent, 22).join(', ')})`);
  root.style.setProperty('--wave-crest-secondary', `rgb(${secondary.join(', ')})`);
}

function clearGamePalette(): void {
  const root = document.documentElement;
  root.style.removeProperty('--accent-primary-rgb');
  root.style.removeProperty('--accent-secondary-hover');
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
  const syncCssVariables = useThemeStore((state) => state.syncCssVariables);
  const [palette, setPalette] = useState<Palette | null>(null);

  useEffect(() => {
    setPalette(null);
  }, [game.coverUrl]);

  const activatePalette = () => {
    const preview = palette ?? fallbackPalette(game.title);
    if (!palette) setPalette(preview);
    paintGamePalette(preview);
    if (palette || !game.coverUrl || !isTauriRuntime()) return;
    void bridge
      .getPalette(game.coverUrl)
      .then((value) => {
        setPalette(value);
        paintGamePalette(value);
      })
      .catch(() => undefined);
  };

  const releasePalette = () => {
    clearGamePalette();
    syncCssVariables();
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
      data-game-id={game.id}
      className="game-card liquid-glass-panel group relative flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-surface/80"
      style={
        {
          '--game-accent': accent,
          '--game-secondary': secondary,
          '--game-tertiary': tertiary,
        } as CSSProperties
      }
      onPointerEnter={activatePalette}
      onPointerLeave={releasePalette}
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
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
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
  const account = useCustomizerStore((state) => state.accounts[state.activeAccount]);
  const selectTheme = useCustomizerStore((state) => state.selectTheme);
  const resetTheme = useCustomizerStore((state) => state.resetTheme);
  const isThemeModified = useCustomizerStore((state) => state.isThemeModified);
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
  const activeSwatches = activeCustom
    ? LIQUID_GLASS_THEMES[activeCustom.baseThemeId]?.previewSwatches ?? activeTheme.previewSwatches
    : activeTheme.previewSwatches;
  const activeModified = !activeCustom && isThemeModified(selectedThemeId);

  const entries = [
    ...LIQUID_GLASS_THEME_LIST.map((theme) => ({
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
                background: `linear-gradient(135deg, ${activeSwatches[0]}, ${activeSwatches[1]}, ${activeSwatches[2]})`,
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
  const [open, setOpen] = useState(false);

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
            Couleurs, bordures, arrondis et espacements. Le thème choisi reste la base.
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            Pour déplacer et styler chaque élément, utilise le bouton « Modifier » en bas de l’écran.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
              customized ? 'border-accent/60 bg-accent/15 text-accent' : 'border-white/10 text-ink-muted'
            }`}
          >
            {customized ? 'Modifié' : 'Défaut'}
          </span>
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
              Réinitialiser les couleurs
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
    <div className="relative z-10 flex min-h-[60vh] flex-col items-center justify-center gap-3 text-ink-secondary">
      <Loader2 className="h-7 w-7 animate-spin" strokeWidth={1.7} aria-hidden="true" />
      <p className="text-sm">{label}</p>
    </div>
  );
}