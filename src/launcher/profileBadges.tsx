import {
  Award,
  Compass,
  Crown,
  LibraryBig,
  ShieldCheck,
  Sparkles,
  Star,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { computeLocalAchievements, computeLocalProgress } from './localProgress';
import type { LocalGame, LocalProfile } from './types';

export type ProfileBadgeTier = 'bronze' | 'silver' | 'gold' | 'prism';

export type ProfileBadgeIcon =
  | 'timer'
  | 'library'
  | 'star'
  | 'compass'
  | 'award'
  | 'crown'
  | 'shield'
  | 'sparkles';

export interface ProfileBadge {
  id: string;
  family: string;
  label: string;
  description: string;
  tier: ProfileBadgeTier;
  icon: ProfileBadgeIcon;
  /** Plus la valeur est haute, plus le badge est avancé. */
  threshold: number;
}

const TIER_ORDER: Record<ProfileBadgeTier, number> = {
  bronze: 1,
  silver: 2,
  gold: 3,
  prism: 4,
};

const TIER_LABELS: Record<ProfileBadgeTier, string> = {
  bronze: 'Bronze',
  silver: 'Argent',
  gold: 'Or',
  prism: 'Prisme',
};

const ICONS: Record<ProfileBadgeIcon, LucideIcon> = {
  timer: Timer,
  library: LibraryBig,
  star: Star,
  compass: Compass,
  award: Award,
  crown: Crown,
  shield: ShieldCheck,
  sparkles: Sparkles,
};

const CHIP_STYLES: Record<ProfileBadgeTier, string> = {
  bronze: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
  silver: 'border-slate-300/25 bg-slate-300/10 text-slate-100',
  gold: 'border-yellow-300/35 bg-yellow-300/12 text-yellow-100',
  prism:
    'border-fuchsia-300/35 bg-gradient-to-r from-fuchsia-500/20 via-rose-400/15 to-cyan-300/15 text-fuchsia-100',
};

const CARD_STYLES: Record<ProfileBadgeTier, string> = {
  bronze: 'border-amber-500/25 bg-amber-500/[0.06]',
  silver: 'border-slate-300/20 bg-slate-300/[0.06]',
  gold: 'border-yellow-300/25 bg-yellow-300/[0.07]',
  prism:
    'border-fuchsia-300/30 bg-gradient-to-br from-fuchsia-500/12 via-rose-400/8 to-cyan-300/10',
};

function badge(
  family: string,
  id: string,
  label: string,
  description: string,
  tier: ProfileBadgeTier,
  icon: ProfileBadgeIcon,
  threshold: number,
): ProfileBadge {
  return { id, family, label, description, tier, icon, threshold };
}

/**
 * Badges de profil calculés avec les statistiques réelles de l’appareil.
 * La bibliothèque et le temps de jeu sont partagés par les comptes locaux :
 * les badges de volume sont donc identiques pour ces comptes. Le rôle et
 * l’ancienneté du compte ajoutent une distinction propre à chaque profil.
 */
export function computeProfileBadges(
  games: LocalGame[],
  profile: LocalProfile | null,
): ProfileBadge[] {
  if (!profile) return [];

  const progress = computeLocalProgress(games);
  const achievements = computeLocalAchievements(games, profile);
  const unlocked = achievements.filter((achievement) => achievement.unlocked).length;
  const hours = progress.totalPlaytimeSeconds / 3600;
  const platforms = new Set(games.map((game) => game.platform)).size;
  const badges: ProfileBadge[] = [
    badge(
      'presence',
      'local-recruit',
      'Recrue',
      'Un compte local existe sur cet appareil.',
      'bronze',
      'sparkles',
      1,
    ),
  ];

  if (hours >= 500) {
    badges.push(
      badge('hours', 'hours-500', 'Légende du temps', '500 heures de jeu cumulées.', 'prism', 'timer', 500),
    );
  } else if (hours >= 100) {
    badges.push(
      badge('hours', 'hours-100', 'Marathonien', '100 heures de jeu cumulées.', 'gold', 'timer', 100),
    );
  } else if (hours >= 10) {
    badges.push(
      badge('hours', 'hours-10', 'Dix heures', '10 heures de jeu cumulées.', 'silver', 'timer', 10),
    );
  }

  if (games.length >= 50) {
    badges.push(
      badge(
        'games',
        'games-50',
        'Bibliothécaire',
        '50 jeux enregistrés dans la bibliothèque.',
        'gold',
        'library',
        50,
      ),
    );
  } else if (games.length >= 10) {
    badges.push(
      badge(
        'games',
        'games-10',
        'Collectionneur',
        '10 jeux enregistrés dans la bibliothèque.',
        'bronze',
        'library',
        10,
      ),
    );
  }

  if (progress.favorites >= 5) {
    badges.push(
      badge(
        'favorites',
        'favorites-5',
        'Coup de cœur',
        '5 jeux marqués comme favoris.',
        'silver',
        'star',
        5,
      ),
    );
  }

  if (platforms >= 3) {
    badges.push(
      badge(
        'platforms',
        'platforms-3',
        'Multi-plateforme',
        'Des jeux sur au moins 3 plateformes.',
        'silver',
        'compass',
        3,
      ),
    );
  }

  if (unlocked >= 8) {
    badges.push(
      badge(
        'achievements',
        'achievements-8',
        'Perfectionniste',
        '8 succès locaux débloqués.',
        'gold',
        'award',
        8,
      ),
    );
  } else if (unlocked >= 5) {
    badges.push(
      badge(
        'achievements',
        'achievements-5',
        'Chasseur de succès',
        '5 succès locaux débloqués.',
        'silver',
        'award',
        5,
      ),
    );
  }

  if (progress.level >= 10) {
    badges.push(
      badge(
        'level',
        'level-10',
        'Vétéran',
        'Niveau 10 atteint sur cet appareil.',
        'gold',
        'crown',
        10,
      ),
    );
  }

  if (profile.role === 'super-admin') {
    badges.push(
      badge(
        'role',
        'local-guardian',
        'Gardien',
        'Super administrateur de ce launcher local.',
        'prism',
        'shield',
        1,
      ),
    );
  }

  return badges.sort((first, second) => {
    const tier = TIER_ORDER[second.tier] - TIER_ORDER[first.tier];
    if (tier !== 0) return tier;
    return second.threshold - first.threshold;
  });
}

export function ProfileBadgeChip({
  badge,
  showTier = false,
}: {
  badge: ProfileBadge;
  showTier?: boolean;
}) {
  const Icon = ICONS[badge.icon];
  return (
    <span
      title={`${badge.label} · ${badge.description}`}
      className={`inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${CHIP_STYLES[badge.tier]}`}
    >
      <Icon className="h-3 w-3 shrink-0" strokeWidth={1.9} aria-hidden="true" />
      <span className="truncate">{badge.label}</span>
      {showTier ? <span className="shrink-0 opacity-60">· {TIER_LABELS[badge.tier]}</span> : null}
    </span>
  );
}

export function ProfileBadgeList({
  badges,
  limit,
  emptyLabel = 'Aucun badge pour le moment',
}: {
  badges: ProfileBadge[];
  limit?: number;
  emptyLabel?: string;
}) {
  const visible = typeof limit === 'number' ? badges.slice(0, limit) : badges;
  if (visible.length === 0) {
    return <span className="text-[10px] text-ink-muted">{emptyLabel}</span>;
  }
  return (
    <span className="flex flex-wrap gap-1">
      {visible.map((item) => (
        <ProfileBadgeChip key={item.id} badge={item} />
      ))}
    </span>
  );
}

export function ProfileBadgeGrid({
  games,
  profile,
  title = 'Badges de profil',
  description = 'Les badges évoluent avec les heures, les jeux, les favoris, les succès et le niveau.',
}: {
  games: LocalGame[];
  profile: LocalProfile | null;
  title?: string;
  description?: string;
}) {
  const badges = computeProfileBadges(games, profile);
  return (
    <section className="rounded-2xl border border-white/10 bg-black/15 p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">{title}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">{description}</p>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-ink-muted">
          {badges.length} badge(s)
        </span>
      </div>
      {badges.length === 0 ? (
        <p className="mt-3 text-xs text-ink-secondary">Crée un profil local pour recevoir ton premier badge.</p>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {badges.map((item) => {
            const Icon = ICONS[item.icon];
            return (
              <div
                key={item.id}
                className={`flex items-start gap-2.5 rounded-xl border p-3 ${CARD_STYLES[item.tier]}`}
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-black/20">
                  <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-ink-primary">{item.label}</span>
                    <span className="rounded border border-white/12 bg-black/20 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-ink-muted">
                      {TIER_LABELS[item.tier]}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-relaxed text-ink-secondary">
                    {item.description}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
