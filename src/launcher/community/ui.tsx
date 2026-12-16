import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { create } from 'zustand';
import {
  Award,
  CalendarDays,
  Check,
  Code2,
  Crown,
  EyeOff,
  Factory,
  FlaskConical,
  Gem,
  ImagePlus,
  LibraryBig,
  Loader2,
  Lock,
  PartyPopper,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Users,
  X,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import {
  BADGE_BY_ID,
  RARITY_LABELS,
  type BadgeDefinition,
  type BadgeIconName,
  type BadgeRarity,
} from './badges';
import type { BadgeAward, CommunityProfile, ProfilePrivacy, Visibility } from './types';
import {
  AVATAR_OUTPUT_SIZE,
  BANNER_OUTPUT_HEIGHT,
  BANNER_OUTPUT_WIDTH,
  validateImageDataUrl,
  validateImageFile,
} from './validation';

/* -------------------------------------------------------------------------- */
/*  Forme d'affichage de l'avatar (préférence locale par appareil)            */
/* -------------------------------------------------------------------------- */

export type AvatarShape = 'circle' | 'rounded' | 'square';
export const AVATAR_SHAPE_STORAGE_KEY = 'gl.launcher.community.avatarShape.v1';

function readAvatarShape(): AvatarShape {
  try {
    const value = window.localStorage.getItem(AVATAR_SHAPE_STORAGE_KEY);
    if (value === 'circle' || value === 'rounded' || value === 'square') return value;
  } catch {
    // préférence indisponible : forme par défaut
  }
  return 'circle';
}

interface AvatarShapeState {
  shape: AvatarShape;
  setShape: (shape: AvatarShape) => void;
}

export const useAvatarShapeStore = create<AvatarShapeState>((set) => ({
  shape: readAvatarShape(),
  setShape: (shape) => {
    try {
      window.localStorage.setItem(AVATAR_SHAPE_STORAGE_KEY, shape);
    } catch {
      // stockage bloqué : la forme reste appliquée en mémoire
    }
    set({ shape });
  },
}));

export const AVATAR_SHAPES: { id: AvatarShape; label: string }[] = [
  { id: 'circle', label: 'Cercle' },
  { id: 'rounded', label: 'Arrondi' },
  { id: 'square', label: 'Carré' },
];

const SHAPE_CLASSES: Record<AvatarShape, string> = {
  circle: 'rounded-full',
  rounded: 'rounded-2xl',
  square: 'rounded-md',
};

/* -------------------------------------------------------------------------- */
/*  Utilitaires                                                               */
/* -------------------------------------------------------------------------- */

export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function matchesSearch(haystack: string, query: string): boolean {
  const clean = normalizeSearch(query.trim());
  if (!clean) return true;
  return normalizeSearch(haystack).includes(clean);
}

export function formatMemberSince(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'date inconnue';
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(date);
}

export function formatBadgeDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'date inconnue';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export const PRIVACY_LABELS: Record<Visibility, string> = {
  public: 'Public',
  friends: 'Amis uniquement',
  private: 'Privé',
};

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/* -------------------------------------------------------------------------- */
/*  Avatar & bannière                                                         */
/* -------------------------------------------------------------------------- */

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

const AVATAR_SIZES: Record<AvatarSize, string> = {
  xs: 'h-6 w-6 text-[0.625rem]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-24 w-24 text-3xl',
  '2xl': 'h-32 w-32 text-4xl',
};

const STATUS_DOT_SIZES: Record<AvatarSize, string> = {
  xs: 'h-2 w-2 -bottom-0.5 -right-0.5',
  sm: 'h-2.5 w-2.5 -bottom-0.5 -right-0.5',
  md: 'h-3 w-3 -bottom-0.5 -right-0.5',
  lg: 'h-3.5 w-3.5 bottom-0.5 right-0.5',
  xl: 'h-5 w-5 bottom-1 right-1',
  '2xl': 'h-6 w-6 bottom-2 right-2',
};

export function ProfileAvatar({
  profile,
  size = 'md',
  online,
  showStatus = false,
  className = '',
}: {
  profile: Pick<CommunityProfile, 'displayName' | 'avatarUrl' | 'accent'>;
  size?: AvatarSize;
  online?: boolean | null;
  showStatus?: boolean;
  className?: string;
}) {
  const shape = useAvatarShapeStore((state) => state.shape);
  const initial = profile.displayName.trim().slice(0, 1).toUpperCase() || '?';
  const light = isLightColor(profile.accent);
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      {profile.avatarUrl ? (
        <img
          src={profile.avatarUrl}
          alt={`Photo de profil de ${profile.displayName}`}
          className={`${AVATAR_SIZES[size]} ${SHAPE_CLASSES[shape]} border border-white/20 object-cover shadow-lg`}
        />
      ) : (
        <span
          aria-label={`Avatar de ${profile.displayName}`}
          role="img"
          className={`${AVATAR_SIZES[size]} ${SHAPE_CLASSES[shape]} inline-flex items-center justify-center border border-white/20 font-semibold shadow-lg`}
          style={{ backgroundColor: profile.accent, color: light ? '#0f172a' : '#ffffff' }}
        >
          {initial}
        </span>
      )}
      {showStatus && typeof online === 'boolean' ? (
        <span
          aria-label={online ? 'En ligne' : 'Hors ligne'}
          title={online ? 'En ligne' : 'Hors ligne'}
          className={`absolute ${STATUS_DOT_SIZES[size]} rounded-full border-2 border-base ${
            online ? 'bg-emerald-400' : 'bg-slate-400'
          }`}
        />
      ) : null}
    </span>
  );
}

export function ProfileBanner({
  bannerUrl,
  accent,
  className = '',
}: {
  bannerUrl: string | null;
  accent: string;
  className?: string;
}) {
  return (
    <div
      className={`relative overflow-hidden bg-black/30 ${className}`}
      role={bannerUrl ? 'img' : undefined}
      aria-label={bannerUrl ? 'Bannière de profil' : undefined}
      style={
        bannerUrl
          ? { backgroundImage: `url("${bannerUrl}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
          : {
              backgroundImage: `radial-gradient(120% 140% at 12% 0%, ${accent}cc 0%, transparent 55%), linear-gradient(135deg, ${accent}55 0%, rgba(15,23,42,0.25) 55%, rgba(15,23,42,0.05) 100%)`,
            }
      }
    />
  );
}

export function OnlineLabel({ online }: { online: boolean | null }) {
  if (online === null) {
    return (
      <span className="inline-flex items-center gap-1 text-[0.6875rem] text-ink-muted">
        <EyeOff className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
        Statut masqué
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.6875rem] text-ink-secondary">
      <span
        className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-slate-400'}`}
        aria-hidden="true"
      />
      {online ? 'En ligne' : 'Hors ligne'}
    </span>
  );
}

export function RoleChip({ role }: { role: string }) {
  if (role !== 'super-admin') return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-amber-100">
      <ShieldCheck className="h-3 w-3" strokeWidth={1.9} aria-hidden="true" />
      Super administrateur
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Badges                                                                    */
/* -------------------------------------------------------------------------- */

const BADGE_ICONS: Record<BadgeIconName, LucideIcon> = {
  calendar: CalendarDays,
  sparkles: Sparkles,
  library: LibraryBig,
  award: Award,
  trophy: Trophy,
  timer: Timer,
  star: Star,
  users: Users,
  crown: Crown,
  code: Code2,
  factory: Factory,
  flask: FlaskConical,
  party: PartyPopper,
  gem: Gem,
  shield: ShieldCheck,
};

const RARITY_STYLES: Record<
  BadgeRarity,
  { chip: string; card: string; medal: string; text: string }
> = {
  common: {
    chip: 'border-slate-300/20 bg-slate-300/10 text-slate-100',
    card: 'border-slate-300/15 bg-slate-300/[0.04]',
    medal: 'border-slate-300/25 bg-slate-300/10 text-slate-100',
    text: 'text-slate-200',
  },
  rare: {
    chip: 'border-sky-300/30 bg-sky-400/10 text-sky-100',
    card: 'border-sky-300/20 bg-sky-400/[0.06]',
    medal: 'border-sky-300/30 bg-sky-400/15 text-sky-100',
    text: 'text-sky-200',
  },
  epic: {
    chip: 'border-fuchsia-300/30 bg-fuchsia-400/10 text-fuchsia-100',
    card: 'border-fuchsia-300/20 bg-fuchsia-400/[0.07]',
    medal: 'border-fuchsia-300/30 bg-fuchsia-400/15 text-fuchsia-100',
    text: 'text-fuchsia-200',
  },
  legendary: {
    chip: 'border-amber-300/35 bg-amber-300/12 text-amber-100',
    card: 'border-amber-300/30 bg-gradient-to-br from-amber-400/[0.12] via-amber-300/[0.05] to-transparent',
    medal: 'border-amber-300/40 bg-amber-300/15 text-amber-100',
    text: 'text-amber-200',
  },
};

export function BadgeIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: BadgeIconName;
  className?: string;
}) {
  const Icon = BADGE_ICONS[name] ?? Award;
  return <Icon className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function BadgeChip({
  badgeId,
  featured = false,
  className = '',
}: {
  badgeId: string;
  featured?: boolean;
  className?: string;
}) {
  const definition = BADGE_BY_ID[badgeId];
  if (!definition) return null;
  const style = RARITY_STYLES[definition.rarity];
  return (
    <span
      title={`${definition.name} · ${RARITY_LABELS[definition.rarity]} — ${definition.description}`}
      className={`inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-[0.625rem] font-medium ${style.chip} ${className}`}
    >
      <BadgeIcon name={definition.icon} className="h-3 w-3 shrink-0" />
      <span className="truncate">{definition.name}</span>
      {featured ? (
        <Star className="h-2.5 w-2.5 shrink-0 fill-current" strokeWidth={1.8} aria-hidden="true" />
      ) : null}
    </span>
  );
}

export function BadgeCard({
  definition,
  award,
  locked = false,
  progress,
  actions,
}: {
  definition: BadgeDefinition;
  award?: BadgeAward | null;
  locked?: boolean;
  progress?: { current: number; target: number; label: string } | null;
  actions?: ReactNode;
}) {
  const style = RARITY_STYLES[definition.rarity];
  const hidden = award?.hidden ?? false;
  return (
    <article
      className={`flex flex-col gap-2.5 rounded-xl border p-3 ${
        locked ? 'border-white/10 bg-black/15' : style.card
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
            locked ? 'border-white/12 bg-white/[0.04] text-ink-muted' : style.medal
          }`}
        >
          {locked ? (
            <Lock className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <BadgeIcon name={definition.icon} className="h-4 w-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className={`text-xs font-semibold ${locked ? 'text-ink-secondary' : 'text-ink-primary'}`}>
              {definition.name}
            </h3>
            <span
              className={`rounded border border-white/12 bg-black/20 px-1.5 py-0.5 text-[0.5625rem] font-semibold uppercase tracking-wide ${style.text}`}
            >
              {RARITY_LABELS[definition.rarity]}
            </span>
            {definition.manual ? (
              <span className="rounded border border-white/12 bg-black/20 px-1.5 py-0.5 text-[0.5625rem] uppercase tracking-wide text-ink-muted">
                Manuel
              </span>
            ) : null}
            {hidden ? (
              <span className="inline-flex items-center gap-1 rounded border border-white/12 bg-black/20 px-1.5 py-0.5 text-[0.5625rem] uppercase tracking-wide text-ink-muted">
                <EyeOff className="h-2.5 w-2.5" aria-hidden="true" />
                Masqué
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-[0.625rem] uppercase tracking-wide text-ink-muted">
            {definition.category}
          </p>
        </div>
      </div>
      <p className="text-[0.6875rem] leading-relaxed text-ink-secondary">{definition.description}</p>
      <p className="text-[0.625rem] leading-relaxed text-ink-muted">Condition : {definition.condition}</p>
      {award ? (
        <div className="space-y-0.5 text-[0.625rem] text-ink-muted">
          <p>Obtenu le {formatBadgeDate(award.awardedAt)}</p>
          {award.awardedBy ? <p>Attribué par @{award.awardedBy}</p> : null}
          {award.note ? <p className="italic text-ink-secondary">« {award.note} »</p> : null}
        </div>
      ) : progress ? (
        <div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div
              className="h-full rounded-full bg-accent/80"
              style={{ width: `${Math.min(100, Math.round((progress.current / Math.max(1, progress.target)) * 100))}%` }}
            />
          </div>
          <p className="mt-1 text-[0.625rem] text-ink-muted">{progress.label}</p>
        </div>
      ) : null}
      {actions ? <div className="mt-auto flex flex-wrap gap-1.5 pt-1">{actions}</div> : null}
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/*  Conteneurs, onglets, pagination, recherche                                */
/* -------------------------------------------------------------------------- */

export function SectionCard({
  title,
  description,
  actions,
  children,
  className = '',
  id,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4 ${className}`}
    >
      {title || actions ? (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            {title ? <h2 className="text-sm font-semibold tracking-tight text-ink-primary">{title}</h2> : null}
            {description ? (
              <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-ink-muted">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
}: {
  tabs: TabItem<T>[];
  active: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex gap-1 overflow-x-auto border-b border-white/10 pb-px [scrollbar-width:thin]"
    >
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-lg border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              selected
                ? 'border-accent text-ink-primary'
                : 'border-transparent text-ink-secondary hover:bg-white/[0.04] hover:text-ink-primary'
            }`}
          >
            {tab.label}
            {typeof tab.count === 'number' ? (
              <span className="rounded-full border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[0.625rem] text-ink-muted">
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function Pagination({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  const safePage = clamp(page, 0, pageCount - 1);
  return (
    <nav className="mt-4 flex flex-wrap items-center justify-between gap-2" aria-label="Pagination">
      <p className="text-[0.6875rem] text-ink-muted">
        Page {safePage + 1} sur {pageCount}
      </p>
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={safePage === 0}
          onClick={() => onChange(safePage - 1)}
          className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-40"
        >
          Précédent
        </button>
        <button
          type="button"
          disabled={safePage >= pageCount - 1}
          onClick={() => onChange(safePage + 1)}
          className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-40"
        >
          Suivant
        </button>
      </div>
    </nav>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  label,
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-lg border border-white/12 bg-black/20 px-2.5 py-2 focus-within:border-accent/60 ${className}`}
    >
      <Search className="h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.9} aria-hidden="true" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="w-full min-w-0 border-0 bg-transparent px-0 py-0 text-xs text-ink-primary outline-none placeholder:text-ink-muted"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Effacer la recherche"
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-white/[0.08] hover:text-ink-primary"
        >
          <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

export function PrivacyNote({
  privacy,
  resource,
  friendship,
  friendsLabel = 'Demande en attente',
}: {
  privacy: Visibility;
  resource: 'library' | 'badges' | 'activity';
  friendship?: 'none' | 'outgoing' | 'incoming' | 'friends';
  friendsLabel?: string;
}) {
  const labels: Record<typeof resource, string> = {
    library: 'bibliothèque',
    badges: 'badges',
    activity: 'activité',
  };
  const isFriendsOnly = privacy === 'friends';
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-4 py-8 text-center">
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-ink-muted">
        <Lock className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <p className="text-sm font-medium text-ink-primary">
        {isFriendsOnly ? `Cette ${labels[resource]} est réservée aux amis` : `Cette ${labels[resource]} est privée`}
      </p>
      <p className="max-w-md text-[0.6875rem] leading-relaxed text-ink-muted">
        {isFriendsOnly
          ? friendship === 'incoming'
            ? 'Cette personne t’a envoyé une demande d’ami : accepte-la pour voir cette section.'
            : 'Ajoute cette personne en ami pour y accéder, si elle accepte ta demande.'
          : 'Son propriétaire a choisi de ne pas la partager. Aucun jeu ni badge n’est révélé.'}
      </p>
      {isFriendsOnly && friendship === 'none' ? (
        <span className="mt-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[0.625rem] text-ink-secondary">
          {friendsLabel}
        </span>
      ) : null}
    </div>
  );
}

export function privacySummary(privacy: ProfilePrivacy): string {
  const hidden = (Object.keys(privacy) as (keyof ProfilePrivacy)[]).filter(
    (key) => privacy[key] !== 'public',
  ).length;
  return hidden === 0 ? 'Profil entièrement public' : `${hidden} réglage(s) de confidentialité restrictif(s)`;
}

/* -------------------------------------------------------------------------- */
/*  Recadrage d'image (avatar 512×512, bannière 1200×450)                     */
/* -------------------------------------------------------------------------- */

export interface CropRectParams {
  imageWidth: number;
  imageHeight: number;
  targetWidth: number;
  targetHeight: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export interface CropRect {
  dx: number;
  dy: number;
  drawWidth: number;
  drawHeight: number;
  scale: number;
}

/**
 * Zone de dessin « cover » centrée, avec zoom (1 à 3) et déplacement
 * normalisé (-1 à 1). Fonction pure, testable sans canvas.
 */
export function computeCropRect(params: CropRectParams): CropRect {
  const imageWidth = Math.max(1, params.imageWidth);
  const imageHeight = Math.max(1, params.imageHeight);
  const zoom = clamp(Number.isFinite(params.zoom) ? params.zoom : 1, 1, 3);
  const baseScale = Math.max(params.targetWidth / imageWidth, params.targetHeight / imageHeight);
  const scale = baseScale * zoom;
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  const maxOffsetX = Math.max(0, (drawWidth - params.targetWidth) / 2);
  const maxOffsetY = Math.max(0, (drawHeight - params.targetHeight) / 2);
  const dx =
    (params.targetWidth - drawWidth) / 2 +
    clamp(params.offsetX, -1, 1) * maxOffsetX;
  const dy =
    (params.targetHeight - drawHeight) / 2 +
    clamp(params.offsetY, -1, 1) * maxOffsetY;
  return { dx, dy, drawWidth, drawHeight, scale };
}

const CROP_TARGETS = {
  avatar: { width: AVATAR_OUTPUT_SIZE, height: AVATAR_OUTPUT_SIZE },
  banner: { width: BANNER_OUTPUT_WIDTH, height: BANNER_OUTPUT_HEIGHT },
} as const;

interface LoadedImage {
  element: HTMLImageElement;
  src: string;
  width: number;
  height: number;
}

export function ImageCropper({
  open,
  kind,
  onClose,
  onApply,
}: {
  open: boolean;
  kind: 'avatar' | 'banner';
  onClose: () => void;
  onApply: (dataUrl: string) => void;
}) {
  const target = CROP_TARGETS[kind];
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; offsetX: number; offsetY: number } | null>(
    null,
  );

  useEffect(() => {
    if (!open) return;
    setImage(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setError(null);
    setBusy(false);
    dragRef.current = null;
  }, [open, kind]);

  useEffect(() => {
    if (!open || !image) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const rect = computeCropRect({
      imageWidth: image.width,
      imageHeight: image.height,
      targetWidth: target.width,
      targetHeight: target.height,
      zoom,
      offsetX: offset.x,
      offsetY: offset.y,
    });
    ctx.clearRect(0, 0, target.width, target.height);
    try {
      ctx.drawImage(image.element, rect.dx, rect.dy, rect.drawWidth, rect.drawHeight);
    } catch {
      // le navigateur de test ne fournit pas de contexte canvas
    }
  }, [open, image, zoom, offset, target.width, target.height]);

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    const validation = validateImageFile(file);
    if (validation) {
      setError(validation);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setError('Lecture du fichier impossible.');
    reader.onload = () => {
      const src = String(reader.result ?? '');
      const element = new window.Image();
      element.onload = () => {
        if (element.naturalWidth < 16 || element.naturalHeight < 16) {
          setError('Image trop petite (16 × 16 pixels minimum).');
          return;
        }
        if (element.naturalWidth > 8192 || element.naturalHeight > 8192) {
          setError('Image trop grande (8192 pixels maximum par côté).');
          return;
        }
        setImage({ element, src, width: element.naturalWidth, height: element.naturalHeight });
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      };
      element.onerror = () => setError('Image illisible. Choisis un fichier PNG, JPEG ou WebP.');
      element.src = src;
    };
    reader.readAsDataURL(file);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!image) return;
    const frame = frameRef.current;
    if (!frame) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // capture non prise en charge
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: offset.x,
      offsetY: offset.y,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const frame = frameRef.current;
    if (!drag || !frame || drag.pointerId !== event.pointerId) return;
    const bounds = frame.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;
    const nextX = clamp(drag.offsetX + ((event.clientX - drag.startX) / bounds.width) * 2, -1, 1);
    const nextY = clamp(drag.offsetY + ((event.clientY - drag.startY) / bounds.height) * 2, -1, 1);
    setOffset({ x: nextX, y: nextY });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const apply = async () => {
    if (!image) return;
    setBusy(true);
    setError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = target.width;
      canvas.height = target.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Le recadrage d’image n’est pas disponible dans cet environnement.');
      const rect = computeCropRect({
        imageWidth: image.width,
        imageHeight: image.height,
        targetWidth: target.width,
        targetHeight: target.height,
        zoom,
        offsetX: offset.x,
        offsetY: offset.y,
      });
      ctx.drawImage(image.element, rect.dx, rect.dy, rect.drawWidth, rect.drawHeight);
      let lastError = 'L’image recadrée dépasse la taille maximale autorisée.';
      for (const quality of [0.9, 0.8, 0.7, 0.6]) {
        const dataUrl = canvas.toDataURL('image/webp', quality);
        const validation = validateImageDataUrl(dataUrl, kind);
        if (!validation) {
          onApply(dataUrl);
          onClose();
          return;
        }
        lastError = validation;
      }
      throw new Error(lastError);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recadrage impossible.');
    } finally {
      setBusy(false);
    }
  };

  const previewAspect = kind === 'avatar' ? 'aspect-square max-w-[300px]' : 'aspect-[8/3] w-full';

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={kind === 'avatar' ? 'Photo de profil' : 'Bannière de profil'}
      description={
        kind === 'avatar'
          ? 'Choisis une image PNG, JPEG ou WebP (6 Mo max), puis cadre ton avatar en 512 × 512.'
          : 'Choisis une image PNG, JPEG ou WebP (6 Mo max), puis cadre ta bannière en 1200 × 450.'
      }
      maxWidthClass={kind === 'avatar' ? 'max-w-lg' : 'max-w-3xl'}
    >
      <div className="space-y-4">
        {!image ? (
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-10 text-center transition-colors hover:bg-white/[0.05]">
            <ImagePlus className="h-6 w-6 text-ink-secondary" strokeWidth={1.7} aria-hidden="true" />
            <span className="text-sm font-medium text-ink-primary">Choisir une image</span>
            <span className="text-[0.6875rem] text-ink-muted">PNG, JPEG ou WebP · 6 Mo maximum</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label={kind === 'avatar' ? 'Choisir une photo de profil' : 'Choisir une bannière'}
              onChange={onFile}
            />
          </label>
        ) : (
          <>
            <div
              ref={frameRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className={`relative mx-auto w-full ${previewAspect} cursor-grab touch-none overflow-hidden rounded-xl border border-white/15 bg-black/40 active:cursor-grabbing ${
                kind === 'avatar' ? 'rounded-full' : ''
              }`}
            >
              <canvas
                ref={canvasRef}
                width={target.width}
                height={target.height}
                className="h-full w-full"
                aria-label="Aperçu recadré"
              />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="flex flex-1 items-center gap-2 text-[0.6875rem] text-ink-secondary">
                <ZoomIn className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <span className="sr-only">Zoom</span>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.01}
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                  aria-label="Zoom de l’image"
                  className="w-full accent-[var(--color-accent,#6ea8ff)]"
                />
                <span className="w-9 shrink-0 text-right tabular-nums text-ink-muted">
                  {zoom.toFixed(1)}×
                </span>
              </label>
              <div className="flex gap-1.5">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary">
                  Changer d’image
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    aria-label="Changer d’image"
                    onChange={onFile}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setOffset({ x: 0, y: 0 });
                  }}
                  className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                >
                  Recentrer
                </button>
              </div>
            </div>
            <p className="text-center text-[0.625rem] text-ink-muted">
              Fais glisser l’image pour la déplacer, utilise le curseur pour zoomer.
            </p>
          </>
        )}

        {error ? (
          <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={!image || busy}
            onClick={() => void apply()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            )}
            Appliquer
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
