import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Globe,
  HelpCircle,
  Lock,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import type { BadgeCategory, BadgeRarity } from '@shared/contracts';
import { LEVEL_MILESTONES } from '@/domain/gamingEcosystem';
import { useEcosystemStore } from '@/stores/ecosystemStore';

const RARITY_LABELS: Record<BadgeRarity, string> = {
  common: 'Commun',
  rare: 'Rare',
  epic: 'Épique',
  legendary: 'Légendaire',
  secret: 'Secret Astral',
};

const RARITY_STYLES: Record<BadgeRarity, string> = {
  common: 'border-white/14 bg-white/[0.04] text-ink-secondary',
  rare: 'border-white/22 bg-white/[0.08] text-ink-primary',
  epic: 'border-white/30 bg-white/[0.12] text-ink-primary shadow-[inset_0_1px_0_0_rgba(255,255,255,0.25)]',
  legendary:
    'border-white/40 bg-gradient-to-br from-white/[0.18] to-white/[0.06] text-ink-primary shadow-[0_0_20px_rgba(255,255,255,0.12)]',
  secret:
    'border-white/35 bg-gradient-to-r from-zinc-700/40 via-white/[0.16] to-zinc-700/40 text-ink-primary',
};

export function DiscoveriesPage() {
  const bundle = useEcosystemStore((s) => s.bundle);
  const isLoading = useEcosystemStore((s) => s.isLoading);
  const loadEcosystem = useEcosystemStore((s) => s.loadEcosystem);

  const [filterState, setFilterState] = useState<'all' | 'discovered' | 'locked'>('all');

  useEffect(() => {
    if (!bundle) {
      void loadEcosystem();
    }
  }, [bundle, loadEcosystem]);

  if (isLoading && !bundle) {
    return <div className="h-96 animate-pulse rounded-2xl border border-white/10 bg-surface" />;
  }
  if (!bundle) return null;

  const { easterEggs } = bundle;
  const discoveredCount = easterEggs.filter((e) => e.isDiscovered).length;

  const visibleEggs = easterEggs.filter((e) => {
    if (filterState === 'discovered') return e.isDiscovered;
    if (filterState === 'locked') return !e.isDiscovered;
    return true;
  });

  return (
    <div className="space-y-6">
      <header className="liquid-glass-card flex flex-col justify-between gap-4 rounded-2xl border border-white/16 p-6 lg:flex-row lg:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.08] px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-primary">
              <Sparkles className="h-3.5 w-3.5" />
              DISCOVERIES — COLLECTION DE SECRETS & EASTER EGGS
            </span>
            <span className="font-mono text-xs text-ink-muted">
              {discoveredCount} / {easterEggs.length} secrets révélés
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Archives des Secrets Liquid Glass
          </h1>
          <p className="max-w-3xl text-sm text-ink-secondary">
            Les Easter Eggs récompensent l’exploration naturelle, la diversité des genres, les sessions nocturnes et l’inspection de MY UNIVERSE. Les secrets verrouillés ne révèlent qu’un indice mystérieux jusqu’à leur découverte.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/universe"
            className="liquid-glass-button inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.1] px-3.5 py-2 text-xs font-semibold text-ink-primary hover:bg-white/[0.18]"
          >
            <Globe className="h-4 w-4" />
            <span>Voir les artéfacts dans MY UNIVERSE</span>
          </Link>
          <Link
            to="/collection"
            className="liquid-glass-button inline-flex items-center gap-2 rounded-xl border border-white/14 bg-elevated px-3.5 py-2 text-xs font-semibold text-ink-primary"
          >
            <Award className="h-4 w-4 text-ink-secondary" />
            <span>MY COLLECTION</span>
          </Link>
        </div>
      </header>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-white/12 bg-surface p-1">
          {(
            [
              { id: 'all', label: `Tous les secrets (${easterEggs.length})` },
              { id: 'discovered', label: `Découverts (${discoveredCount})` },
              {
                id: 'locked',
                label: `Mystères à percer (${easterEggs.length - discoveredCount})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterState(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                filterState === tab.id
                  ? 'bg-white/[0.15] text-ink-primary'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="font-mono text-xs text-ink-secondary">
          Bonus XP cumulé via DISCOVERIES :{' '}
          <strong className="text-ink-primary">
            +{easterEggs.filter((e) => e.isDiscovered).reduce((acc, e) => acc + e.rewardXp, 0)} XP
          </strong>
        </div>
      </div>

      {/* Easter Eggs Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visibleEggs.map((egg) => (
          <article
            key={egg.id}
            className={`liquid-glass-card flex flex-col justify-between gap-4 rounded-2xl border p-5 transition-all ${
              egg.isDiscovered
                ? 'border-white/26 bg-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)]'
                : 'border-white/12 bg-white/[0.02] opacity-85'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                    RARITY_STYLES[egg.rarity]
                  }`}
                >
                  {egg.isDiscovered ? (
                    <Sparkles className="h-3 w-3" />
                  ) : (
                    <Lock className="h-3 w-3" />
                  )}
                  <span>{RARITY_LABELS[egg.rarity]}</span>
                </span>

                <span className="font-mono text-xs font-semibold text-ink-secondary">
                  +{egg.rewardXp} XP
                </span>
              </div>

              <div>
                <h2 className="text-lg font-bold text-ink-primary">
                  {egg.isDiscovered ? egg.title : `Secret Verrouillé — ${egg.title}`}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {egg.isDiscovered ? egg.unlockedDescription : egg.mysteriousHint}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-white/10 pt-3.5 text-xs">
              {egg.isDiscovered ? (
                <>
                  <div className="rounded-xl border border-white/12 bg-black/25 p-3 text-ink-secondary">
                    <span className="block font-mono text-[10px] uppercase text-ink-muted">
                      Origine & Effet Visuel dans MY UNIVERSE
                    </span>
                    <p className="mt-1 text-xs text-ink-primary">{egg.originStory}</p>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-ink-muted">
                    <span className="inline-flex items-center gap-1 text-ink-primary">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Découvert
                    </span>
                    <span>
                      {egg.discoveredAt
                        ? new Date(egg.discoveredAt).toLocaleDateString('fr-FR')
                        : 'Actif'}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                    <div className="flex items-center justify-between font-mono text-[11px] text-ink-muted">
                      <span className="inline-flex items-center gap-1">
                        <HelpCircle className="h-3.5 w-3.5" />
                        Indice crypté
                      </span>
                      <span>Progression : {egg.progressPercent}%</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-white/60"
                        style={{ width: `${egg.progressPercent}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[11px] text-ink-muted">{egg.conditionSummary}</p>
                  </div>
                </>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function MyCollectionPage() {
  const bundle = useEcosystemStore((s) => s.bundle);
  const isLoading = useEcosystemStore((s) => s.isLoading);
  const loadEcosystem = useEcosystemStore((s) => s.loadEcosystem);

  const [selectedCategory, setSelectedCategory] = useState<'ALL' | BadgeCategory>('ALL');

  useEffect(() => {
    if (!bundle) {
      void loadEcosystem();
    }
  }, [bundle, loadEcosystem]);

  if (isLoading && !bundle) {
    return <div className="h-96 animate-pulse rounded-2xl border border-white/10 bg-surface" />;
  }
  if (!bundle) return null;

  const { statistics, badges, easterEggs } = bundle;
  const unlockedBadges = badges.filter((b) => b.isUnlocked);

  const filteredBadges = badges.filter((b) =>
    selectedCategory === 'ALL' ? true : b.category === selectedCategory,
  );

  return (
    <div className="space-y-6">
      {/* Level & Healthy XP Progression Header */}
      <header className="liquid-glass-card space-y-5 rounded-2xl border border-white/16 p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.08] px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-primary">
                <Trophy className="h-3.5 w-3.5" />
                MY COLLECTION — NIVEAU, XP & BADGES
              </span>
              <span className="font-mono text-xs text-ink-muted">
                Progression équilibrée anti-grinding
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              Niveau {statistics.level} — {statistics.levelTitle}
            </h1>
            <p className="max-w-3xl text-sm text-ink-secondary">
              Le système d’expérience valorise la découverte de nouveaux jeux, la diversité des genres, les jeux terminés, les succès et les secrets découverts plutôt que le simple temps brut laissé ouvert.
            </p>
          </div>

          <div className="flex flex-col items-end gap-1 rounded-2xl border border-white/16 bg-black/30 px-5 py-3.5">
            <span className="font-mono text-xs uppercase text-ink-muted">Expérience Cumulée</span>
            <span className="font-mono text-2xl font-bold text-ink-primary">
              {statistics.totalXp} XP
            </span>
            <span className="font-mono text-[11px] text-ink-secondary">
              Prochain palier : {statistics.nextLevelXp} XP ({statistics.levelProgressPercent}%)
            </span>
          </div>
        </div>

        {/* XP Progress Bar */}
        <div className="space-y-2">
          <div className="h-3 w-full overflow-hidden rounded-full border border-white/14 bg-black/40 p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-zinc-400 via-zinc-200 to-white transition-all duration-500"
              style={{ width: `${Math.max(6, statistics.levelProgressPercent)}%` }}
            />
          </div>

          {/* Level Milestones Ladder */}
          <div className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-4 lg:grid-cols-8">
            {LEVEL_MILESTONES.map((m) => {
              const reached = statistics.level >= m.level;
              return (
                <div
                  key={m.level}
                  className={`rounded-xl border p-2.5 text-xs ${
                    reached
                      ? 'border-white/25 bg-white/[0.09] text-ink-primary'
                      : 'border-white/8 bg-white/[0.02] text-ink-muted opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[11px] font-bold">
                    <span>NIV. {m.level}</span>
                    <span>{m.minXp} XP</span>
                  </div>
                  <div className="mt-1 truncate font-semibold">{m.title}</div>
                </div>
              );
            })}
          </div>
        </div>
      </header>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              'ALL',
              'Exploration',
              'Expérience',
              'Progression',
              'Collection',
              'Secrets',
            ] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedCategory === cat
                  ? 'border-white/30 bg-white/[0.15] text-ink-primary'
                  : 'border-white/10 bg-white/[0.03] text-ink-secondary hover:border-white/20 hover:text-ink-primary'
              }`}
            >
              {cat === 'ALL' ? `Tous les badges (${unlockedBadges.length}/${badges.length})` : cat}
            </button>
          ))}
        </div>

        <Link
          to="/discoveries"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-ink-primary"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>
            {easterEggs.filter((e) => e.isDiscovered).length} secrets DISCOVERIES associés
          </span>
        </Link>
      </div>

      {/* Badges Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredBadges.map((badge) => (
          <div
            key={badge.id}
            className={`liquid-glass-card flex flex-col justify-between gap-4 rounded-2xl border p-5 ${
              badge.isUnlocked
                ? 'border-white/24 bg-white/[0.06]'
                : 'border-white/10 bg-white/[0.02] opacity-80'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                    RARITY_STYLES[badge.rarity]
                  }`}
                >
                  <Star className="h-3 w-3" />
                  <span>
                    {badge.category} · {RARITY_LABELS[badge.rarity]}
                  </span>
                </span>

                <span className="font-mono text-xs font-semibold text-ink-secondary">
                  +{badge.xpReward} XP
                </span>
              </div>

              <div>
                <h2 className="text-base font-bold text-ink-primary">{badge.title}</h2>
                <p className="mt-1 text-xs text-ink-secondary">{badge.description}</p>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3 text-xs">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-ink-muted">
                  Progression : {Math.round(badge.currentValue * 10) / 10} /{' '}
                  {badge.conditionThreshold}
                </span>
                <span className="font-semibold text-ink-primary">{badge.progressPercent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-zinc-400 to-white"
                  style={{ width: `${badge.progressPercent}%` }}
                />
              </div>
              {badge.isUnlocked && badge.unlockedAt && (
                <div className="flex items-center justify-between pt-1 font-mono text-[11px] text-ink-secondary">
                  <span className="inline-flex items-center gap-1 text-ink-primary">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Badge débloqué
                  </span>
                  <span>{new Date(badge.unlockedAt).toLocaleDateString('fr-FR')}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
