import { type CSSProperties, type ReactNode } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  CalendarDays,
  Crown,
  Download,
  Gamepad2,
  Library,
  Lock,
  PartyPopper,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { useLauncherStore } from '@/launcher/store';
import { useStudiosStore } from '@/launcher/studios/store';
import { useToastStore } from '@/stores/toastStore';
import { BADGE_BY_ID, formatNumber, levelProgress } from '@/launcher/studios/model';
import type {
  GameStatus,
  Studio,
  StudioAward,
  StudioGame,
  StudioStatus,
  SubmissionStatus,
} from '@/launcher/studios/types';

export const LOCAL_STUDIO_NOTE =
  'Aperçu local du système de studios. Les studios et les jeux de démonstration sont fictifs. Les actions que tu fais ici sont enregistrées sur cet appareil. Le serveur central ajoutera l’authentification, l’isolation entre studios et l’exécution isolée des builds.';

export const LOCAL_STUDIO_NOTE_COMPACT =
  'Données fictives, stockées sur cet appareil. Le serveur central ajoutera l’authentification et l’isolation.';

const BADGE_ICONS: Record<string, typeof Trophy> = {
  Trophy,
  Rocket,
  Download,
  Star,
  Gamepad2,
  CalendarDays,
  RefreshCw,
  PartyPopper,
  Crown,
  Library,
  TrendingUp,
  BadgeCheck,
  Building2,
  Users,
};

export function badgeIcon(name: string) {
  return BADGE_ICONS[name] ?? BadgeCheck;
}

export function useStudioActor() {
  const profile = useLauncherStore((state) => state.profile);
  const adminPseudos = useStudiosStore((state) => state.adminPseudos);
  const developerAccounts = useStudiosStore((state) => state.developerAccounts);
  const pseudo = profile?.pseudo ?? '';
  const normalized = pseudo.trim().toLowerCase();
  return {
    profile,
    pseudo,
    displayName: profile?.displayName ?? pseudo,
    isAdmin: adminPseudos.some((item) => item.trim().toLowerCase() === normalized),
    isDeveloper: developerAccounts.some((item) => item.trim().toLowerCase() === normalized),
  };
}

export function useActiveStudio(): {
  studio: Studio | null;
  memberships: Studio[];
  member: Studio['members'][number] | null;
} {
  const pseudo = useStudioActor().pseudo;
  const studios = useStudiosStore((state) => state.studios);
  const activeStudioId = useStudiosStore((state) => state.activeStudioId);
  const memberships = studios.filter((studio) =>
    studio.members.some((member) => member.pseudo.toLowerCase() === pseudo.trim().toLowerCase()),
  );
  const studio =
    memberships.find((item) => item.id === activeStudioId) ?? memberships[0] ?? null;
  const member =
    studio?.members.find((item) => item.pseudo.toLowerCase() === pseudo.trim().toLowerCase()) ?? null;
  return { studio, memberships, member };
}

export function useRunStudioAction() {
  const pushToast = useToastStore((state) => state.pushToast);
  return (action: () => void | Promise<void>, success?: string) => {
    try {
      const result = action();
      if (result instanceof Promise) {
        void result.then(() => {
          if (success) pushToast({ tone: 'success', title: success });
        }).catch((error: unknown) => {
          pushToast({
            tone: 'error',
            title: 'Action impossible',
            description: error instanceof Error ? error.message : 'Une erreur est survenue.',
          });
        });
        return;
      }
      if (success) pushToast({ tone: 'success', title: success });
    } catch (error) {
      pushToast({
        tone: 'error',
        title: 'Action impossible',
        description: error instanceof Error ? error.message : 'Une erreur est survenue.',
      });
    }
  };
}

export function Panel({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] ${className}`}
    >
      {children}
    </section>
  );
}

export function SectionHeading({
  title,
  description,
  icon,
  actions,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 items-start gap-2.5">
        {icon ? <span className="mt-0.5 text-ink-muted">{icon}</span> : null}
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-ink-primary">{title}</h2>
          {description ? (
            <p className="mt-0.5 max-w-2xl text-[11px] leading-relaxed text-ink-muted">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div> : null}
    </div>
  );
}

export function StudioLogo({
  initial,
  color,
  accent,
  size = 'md',
  className = '',
}: {
  initial: string;
  color: string;
  accent: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const sizes = {
    sm: 'h-8 w-8 text-[10px] rounded-lg',
    md: 'h-11 w-11 text-xs rounded-xl',
    lg: 'h-16 w-16 text-lg rounded-2xl',
    xl: 'h-24 w-24 text-3xl rounded-3xl',
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-white/20 font-bold tracking-tight text-white shadow-lg ${sizes[size]} ${className}`}
      style={{
        background: `linear-gradient(135deg, ${color}, ${accent})`,
        textShadow: '0 1px 8px rgba(0,0,0,0.4)',
      }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

const BANNER_PATTERNS: Record<string, string> = {
  aurora:
    'radial-gradient(circle at 18% 25%, rgba(255,255,255,0.22), transparent 40%), radial-gradient(circle at 78% 15%, rgba(255,255,255,0.16), transparent 38%), linear-gradient(120deg, var(--banner-from), var(--banner-to))',
  grid:
    'repeating-linear-gradient(90deg, rgba(255,255,255,0.09) 0 1px, transparent 1px 34px), repeating-linear-gradient(0deg, rgba(255,255,255,0.09) 0 1px, transparent 1px 34px), linear-gradient(135deg, var(--banner-from), var(--banner-to))',
  orbit:
    'radial-gradient(ellipse at 82% 30%, rgba(255,255,255,0.3), transparent 8%), radial-gradient(ellipse at 82% 30%, transparent 32%, rgba(255,255,255,0.16) 33%, transparent 34%), radial-gradient(ellipse at 82% 30%, transparent 54%, rgba(255,255,255,0.1) 55%, transparent 56%), linear-gradient(120deg, var(--banner-from), var(--banner-to))',
  pulse:
    'radial-gradient(circle at 30% 120%, rgba(255,255,255,0.28), transparent 55%), radial-gradient(circle at 75% -20%, rgba(255,255,255,0.22), transparent 45%), linear-gradient(135deg, var(--banner-from), var(--banner-to))',
  minimal: 'linear-gradient(120deg, var(--banner-from), var(--banner-to))',
};

export function StudioBanner({
  color,
  accent,
  style,
  className = '',
  children,
}: {
  color: string;
  accent: string;
  style: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={
        {
          '--banner-from': color,
          '--banner-to': accent,
          background: BANNER_PATTERNS[style] ?? BANNER_PATTERNS.aurora,
        } as CSSProperties
      }
    >
      <div className="absolute inset-0 bg-black/15" aria-hidden="true" />
      {children}
    </div>
  );
}

export function GameCover({
  game,
  className = '',
  label = true,
}: {
  game: Pick<StudioGame, 'name' | 'logoInitial' | 'color' | 'accent' | 'bannerStyle'>;
  className?: string;
  label?: boolean;
}) {
  return (
    <StudioBanner
      color={game.color}
      accent={game.accent}
      style={game.bannerStyle}
      className={className}
    >
      <div className="relative flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center">
        <StudioLogo initial={game.logoInitial} color={game.color} accent={game.accent} size="md" />
        {label ? (
          <span className="line-clamp-2 text-[11px] font-semibold text-white drop-shadow-md">
            {game.name}
          </span>
        ) : null}
      </div>
    </StudioBanner>
  );
}

export function LevelMeter({
  xp,
  levels,
  compact = false,
}: {
  xp: number;
  levels: { names: string[]; thresholds: number[] };
  compact?: boolean;
}) {
  const info = levelProgress(xp, levels);
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-[11px]">
        <span className="font-semibold text-ink-primary">
          Niveau {info.level} · {info.name}
        </span>
        <span className="text-ink-muted">
          {formatNumber(xp)} XP{info.next !== null ? ` / ${formatNumber(info.next)}` : ' · max'}
        </span>
      </div>
      <div
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-label={`Progression du studio vers le niveau ${info.level + 1}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(info.progress)}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-accent to-accent-secondary"
          style={{ width: `${info.progress}%` }}
        />
      </div>
      {!compact ? (
        <p className="mt-1 text-[10px] text-ink-muted">
          {info.next !== null
            ? `${formatNumber(info.needed)} XP avant « ${levels.names[info.level] ?? 'niveau suivant'} ».`
            : 'Niveau maximal atteint.'}
        </p>
      ) : null}
    </div>
  );
}

export function BadgePill({
  badgeId,
  compact = false,
}: {
  badgeId: string;
  compact?: boolean;
}) {
  const badge = BADGE_BY_ID[badgeId];
  if (!badge) return null;
  const Icon = badgeIcon(badge.icon);
  const rarityClass =
    badge.rarity === 'legendary'
      ? 'border-amber-300/45 bg-amber-300/15 text-amber-100'
      : badge.rarity === 'epic'
        ? 'border-fuchsia-300/35 bg-fuchsia-300/10 text-fuchsia-100'
        : badge.rarity === 'rare'
          ? 'border-sky-300/35 bg-sky-300/10 text-sky-100'
          : 'border-white/18 bg-white/[0.06] text-ink-secondary';
  return (
    <span
      title={badge.description}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${rarityClass}`}
    >
      <Icon className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
      <span className={compact ? 'max-w-28 truncate' : undefined}>{badge.name}</span>
    </span>
  );
}

export function BadgeCollection({ badges }: { badges: StudioAward[] }) {
  if (badges.length === 0) {
    return <p className="text-[11px] text-ink-muted">Aucun badge pour le moment.</p>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((award) => (
        <BadgePill key={`${award.badgeId}-${award.awardedAt}`} badgeId={award.badgeId} />
      ))}
    </div>
  );
}

export function RarityDot({ rarity }: { rarity: string }) {
  const color =
    rarity === 'legendary'
      ? 'bg-amber-300'
      : rarity === 'epic'
        ? 'bg-fuchsia-300'
        : rarity === 'rare'
          ? 'bg-sky-300'
          : 'bg-slate-300';
  return <span className={`inline-block h-1.5 w-1.5 rounded-full ${color}`} aria-hidden="true" />;
}

export function Pill({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'gold';
  className?: string;
}) {
  const tones = {
    neutral: 'border-white/14 bg-white/[0.05] text-ink-secondary',
    success: 'border-emerald-300/30 bg-emerald-300/10 text-emerald-100',
    warning: 'border-amber-300/30 bg-amber-300/10 text-amber-100',
    danger: 'border-red-300/30 bg-red-300/10 text-red-100',
    info: 'border-sky-300/30 bg-sky-300/10 text-sky-100',
    gold: 'border-amber-300/45 bg-amber-300/15 text-amber-100',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function studioStatusTone(status: StudioStatus): 'success' | 'danger' {
  return status === 'active' ? 'success' : 'danger';
}

const GAME_STATUS: Record<GameStatus, { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' }> = {
  draft: { label: 'Brouillon', tone: 'neutral' },
  'in-review': { label: 'En validation', tone: 'warning' },
  published: { label: 'Publié', tone: 'success' },
  'changes-requested': { label: 'Modifications demandées', tone: 'warning' },
  rejected: { label: 'Refusé', tone: 'danger' },
  suspended: { label: 'Suspendu', tone: 'danger' },
};

export function GameStatusPill({ status }: { status: GameStatus }) {
  const item = GAME_STATUS[status];
  return <Pill tone={item.tone}>{item.label}</Pill>;
}

const SUBMISSION_STATUS: Record<
  SubmissionStatus,
  { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' }
> = {
  pending: { label: 'En attente', tone: 'warning' },
  reviewing: { label: 'En cours d’examen', tone: 'info' },
  'changes-requested': { label: 'Modifications demandées', tone: 'warning' },
  accepted: { label: 'Acceptée', tone: 'success' },
  rejected: { label: 'Refusée', tone: 'danger' },
};

export function SubmissionStatusPill({ status }: { status: SubmissionStatus }) {
  const item = SUBMISSION_STATUS[status];
  return <Pill tone={item.tone}>{item.label}</Pill>;
}

export function Stars({ rating, count }: { rating: number; count?: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-amber-200">
      <Star className="h-3 w-3 fill-current" strokeWidth={1.6} aria-hidden="true" />
      <span className="font-semibold">{rating.toFixed(1)}</span>
      {count !== undefined ? <span className="text-ink-muted">({formatNumber(count)})</span> : null}
    </span>
  );
}

export function Metric({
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
    <div className="rounded-xl border border-white/10 bg-black/15 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">{label}</p>
        {icon ? <span className="text-ink-muted">{icon}</span> : null}
      </div>
      <p className="mt-1 text-xl font-semibold tracking-tight text-ink-primary">{value}</p>
      {detail ? <p className="mt-0.5 text-[10px] text-ink-muted">{detail}</p> : null}
    </div>
  );
}

export function StudioNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-300/15 bg-amber-300/[0.04] px-3.5 py-3">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-200/80" strokeWidth={1.8} aria-hidden="true" />
      <div>
        <p className="text-[11px] font-semibold text-amber-100">Aperçu local sécurisé</p>
        <p className={`mt-0.5 text-[11px] leading-relaxed text-ink-secondary ${compact ? 'line-clamp-2' : ''}`}>
          {compact ? LOCAL_STUDIO_NOTE_COMPACT : LOCAL_STUDIO_NOTE}
        </p>
      </div>
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-[11px] font-medium text-ink-secondary">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[10px] text-ink-muted">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  'w-full rounded-lg border border-white/12 bg-black/25 px-2.5 py-2 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60';
export const selectClass =
  'rounded-lg border border-white/12 bg-base px-2.5 py-2 text-xs text-ink-primary outline-none focus:border-accent/60';

export function PrimaryButton({
  children,
  onClick,
  type = 'button',
  disabled,
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  onClick,
  type = 'button',
  disabled,
  className = '',
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

export function DangerButton({
  children,
  onClick,
  disabled,
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-300/25 bg-red-300/10 px-3 py-2 text-xs font-medium text-red-100 transition-colors hover:bg-red-300/15 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

export function MiniBars({
  data,
  height = 90,
  label,
}: {
  data: { label: string; value: number }[];
  height?: number;
  label: string;
}) {
  const max = Math.max(1, ...data.map((item) => item.value));
  return (
    <div>
      <div className="flex items-end gap-1" style={{ height }} role="img" aria-label={label}>
        {data.map((item) => (
          <div key={item.label} className="group relative flex h-full flex-1 items-end">
            <div
              className="w-full rounded-t bg-gradient-to-t from-accent/35 to-accent/80 transition-opacity group-hover:opacity-80"
              style={{ height: `${Math.max(3, (item.value / max) * 100)}%` }}
              title={`${item.label} : ${formatNumber(item.value)}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[9px] text-ink-muted">
        <span>{data[0]?.label ?? ''}</span>
        <span>{data[data.length - 1]?.label ?? ''}</span>
      </div>
    </div>
  );
}

export function Sparkline({
  values,
  color = '#60A5FA',
  label,
}: {
  values: number[];
  color?: string;
  label: string;
}) {
  const max = Math.max(1, ...values);
  const points = values
    .map((value, index) => {
      const x = values.length <= 1 ? 0 : (index / (values.length - 1)) * 100;
      const y = 30 - (value / max) * 28;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
  return (
    <svg viewBox="0 0 100 32" className="h-10 w-full" role="img" aria-label={label} preserveAspectRatio="none">
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-black/15 p-1"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
            active === tab.id
              ? 'bg-white/[0.11] text-ink-primary'
              : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
          }`}
        >
          {tab.label}
          {tab.count !== undefined ? (
            <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] text-ink-muted">{tab.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function LockedNotice({ title, description }: { title: string; description: string }) {
  return (
    <Panel className="p-6">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/14 bg-white/[0.06] text-ink-secondary">
          <Lock className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">{title}</h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-secondary">{description}</p>
        </div>
      </div>
    </Panel>
  );
}

export function ReasonNotice() {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-white/12 bg-white/[0.03] p-3">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-200" strokeWidth={1.8} aria-hidden="true" />
      <p className="text-[10px] leading-relaxed text-ink-secondary">
        Les permissions sont vérifiées dans le magasin, pas seulement dans l’interface. L’aperçu local ne
        remplace pas une vérification serveur : un utilisateur qui modifie le stockage du navigateur peut
        contourner cette barrière.
      </p>
    </div>
  );
}

export function EditorBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/14 bg-white/[0.05] px-2 py-0.5 text-[10px] text-ink-secondary">
      <Sparkles className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
      Studio de jeux
    </span>
  );
}

export function SecurityBadge({ verdict }: { verdict: 'clean' | 'review' | 'danger' }) {
  if (verdict === 'clean') {
    return (
      <Pill tone="success">
        <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Analyse locale claire
      </Pill>
    );
  }
  if (verdict === 'danger') {
    return (
      <Pill tone="danger">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Problème d’intégrité
      </Pill>
    );
  }
  return (
    <Pill tone="warning">
      <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Analyse à compléter
    </Pill>
  );
}

