import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Crown,
  Gamepad2,
  History,
  ImageIcon,
  LockKeyhole,
  PencilLine,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  UserRound,
  X,
} from 'lucide-react';
import type { PublicProfileDto } from '@shared/contracts';
import { usersApi } from '@/api/endpoints';
import { CoverImage } from '@/components/ui/CoverImage';
import { formatDate } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useEcosystemStore } from '@/stores/ecosystemStore';
import { useToastStore } from '@/stores/toastStore';

const AVATAR_PRESETS = [
  '/assets/covers/logo-mark.png',
  '/assets/covers/nebula-vanguard.png',
  '/assets/covers/cybergrid-protocol.png',
  '/assets/covers/iron-citadel.png',
  '/assets/covers/void-drift-3d.png',
  '/assets/covers/hero-banner.png',
];

function formatPlaytime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0 min';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours === 0) return `${minutes} min`;
  return `${hours} h ${String(minutes).padStart(2, '0')}`;
}

function formatSession(dateIso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateIso));
  } catch {
    return dateIso;
  }
}

function Panel({
  children,
  className = '',
  title,
  icon: Icon,
  action,
}: {
  children: React.ReactNode;
  className?: string;
  title?: string;
  icon?: typeof Award;
  action?: React.ReactNode;
}) {
  return (
    <section className={`glass-card rounded-2xl p-5 ${className}`}>
      {title ? (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            {Icon ? <Icon className="h-4 w-4 text-accent" strokeWidth={1.9} /> : null}
            {title}
          </h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Anneau de niveau en SVG, purement décoratif et déterministe. */
function LevelRing({ level, progress }: { level: number; progress: number }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, progress)) / 100) * circumference;
  return (
    <div className="relative h-24 w-24">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={radius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="5" />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="var(--accent-primary)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-xl font-semibold leading-none">{level}</span>
        <span className="mt-0.5 text-[9px] uppercase tracking-wider text-ink-muted">niveau</span>
      </div>
    </div>
  );
}

/** Histogramme 7 jours : barres CSS, sans dépendance graphique. */
function PlaytimeBars({ series }: { series: Array<{ label: string; playTimeMinutes: number }> }) {
  const max = Math.max(1, ...series.map((p) => p.playTimeMinutes));
  return (
    <div className="flex h-32 items-end gap-2">
      {series.map((point) => {
        const height = Math.max(4, Math.round((point.playTimeMinutes / max) * 100));
        return (
          <div key={`${point.label}-${point.playTimeMinutes}`} className="group flex flex-1 flex-col items-center gap-1.5">
            <span className="font-mono text-[9px] text-ink-muted opacity-0 transition-opacity group-hover:opacity-100">
              {point.playTimeMinutes}′
            </span>
            <div className="flex h-24 w-full items-end overflow-hidden rounded-md bg-white/[0.04]">
              <div
                className="w-full rounded-md bg-gradient-to-t from-[var(--accent-primary)]/35 to-[var(--accent-primary)] transition-all"
                style={{ height: `${height}%` }}
              />
            </div>
            <span className="text-[9px] text-ink-muted">{point.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function EmptyState({ icon: Icon, title, body }: { icon: typeof Award; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/12 px-4 py-8 text-center">
      <Icon className="h-5 w-5 text-ink-muted" strokeWidth={1.6} />
      <p className="text-xs font-medium text-ink-secondary">{title}</p>
      <p className="max-w-xs text-[11px] leading-relaxed text-ink-muted">{body}</p>
    </div>
  );
}

export function ProfilePage() {
  const { username } = useParams<{ username?: string }>();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const pushToast = useToastStore((s) => s.pushToast);

  const bundle = useEcosystemStore((s) => s.bundle);
  const isLoadingBundle = useEcosystemStore((s) => s.isLoading);
  const loadEcosystem = useEcosystemStore((s) => s.loadEcosystem);

  const isOwnProfile = Boolean(
    currentUser && (!username || username.toLowerCase() === currentUser.userName.toLowerCase()),
  );
  const targetUserName = username || currentUser?.userName || '';

  const [publicProfile, setPublicProfile] = useState<PublicProfileDto | null>(null);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'games' | 'rewards' | 'history'>('overview');

  useEffect(() => {
    if (isOwnProfile && !bundle) void loadEcosystem();
  }, [isOwnProfile, bundle, loadEcosystem]);

  useEffect(() => {
    if (!targetUserName) {
      navigate('/login');
      return;
    }
    if (isOwnProfile) return;
    let cancelled = false;
    usersApi
      .getPublicProfile(targetUserName)
      .then((data) => {
        if (!cancelled) {
          setPublicProfile(data);
          setPublicError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setPublicError(err instanceof Error ? err.message : 'Profil introuvable');
      });
    return () => {
      cancelled = true;
    };
  }, [targetUserName, isOwnProfile, navigate]);

  const stats = bundle?.statistics;
  const account = isOwnProfile ? currentUser : publicProfile;

  useEffect(() => {
    if (!account) return;
    setDisplayName(account.displayName || account.userName);
    setBio(('bio' in account && account.bio) || '');
    setAvatarUrl(account.avatarUrl || '');
  }, [account]);

  const badges = bundle?.badges ?? [];
  const eggs = bundle?.easterEggs ?? [];
  const collections = bundle?.collections ?? [];
  const perGame = stats?.perGameStats ?? [];
  const recentSessions = stats?.recentSessions ?? [];
  const unlockedBadges = badges.filter((b) => b.isUnlocked);
  const discoveredEggs = eggs.filter((e) => e.isDiscovered);

  const favoriteGames = useMemo(
    () =>
      [...perGame]
        .filter((g) => g.reallyPlayed || g.isFavorite)
        .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || b.totalEffectivePlaySeconds - a.totalEffectivePlaySeconds)
        .slice(0, 3),
    [perGame],
  );
  const recentlyPlayed = useMemo(
    () =>
      [...perGame]
        .filter((g) => g.lastPlayedAt)
        .sort((a, b) => String(b.lastPlayedAt).localeCompare(String(a.lastPlayedAt)))
        .slice(0, 4),
    [perGame],
  );

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        displayName: displayName.trim(),
        bio: bio.trim() || null,
        avatarUrl: avatarUrl.trim() || null,
      });
      pushToast({ tone: 'success', title: 'Profil mis à jour' });
      setEditing(false);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Mise à jour refusée',
        description: err instanceof Error ? err.message : 'Erreur serveur',
      });
    } finally {
      setSaving(false);
    }
  };

  if (!isOwnProfile) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        {publicError ? (
          <Panel>
            <EmptyState icon={UserRound} title="Profil indisponible" body={publicError} />
          </Panel>
        ) : !publicProfile ? (
          <div className="h-48 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
        ) : (
          <Panel className="overflow-hidden !p-0">
            <div className="relative h-32 overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(120%_120%_at_20%_0%,var(--accent-soft),transparent_60%),linear-gradient(160deg,var(--wave-mid-start),var(--bg-canvas))]" />
            </div>
            <div className="relative -mt-10 px-5 pb-6 sm:px-7">
              <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-white/25 bg-elevated shadow-xl">
                <CoverImage
                  src={publicProfile.avatarUrl || ''}
                  alt={publicProfile.displayName}
                  fallbackTitle={publicProfile.displayName || publicProfile.userName}
                  className="h-full w-full object-cover"
                />
              </div>
              <h1 className="mt-3 text-xl font-semibold tracking-tight">{publicProfile.displayName}</h1>
              <p className="font-mono text-xs text-ink-muted">@{publicProfile.userName}</p>
              {publicProfile.bio ? <p className="mt-3 max-w-2xl text-sm text-ink-secondary">{publicProfile.bio}</p> : null}
              <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-ink-secondary">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 px-2.5 py-1">
                  <CalendarDays className="h-3 w-3" /> Membre depuis {formatDate(publicProfile.joinedAt)}
                </span>
                {publicProfile.roles?.map((role) => (
                  <span key={role} className="rounded-full border border-white/12 px-2.5 py-1">{role}</span>
                ))}
              </div>
              {publicProfile.studios?.length ? (
                <div className="mt-5 flex flex-wrap gap-2">
                  {publicProfile.studios.map((studio) => (
                    <Link
                      key={studio.slug}
                      to={`/studios/${studio.slug}`}
                      className="rounded-full border border-white/14 bg-white/[0.05] px-3 py-1.5 text-[11px] hover:bg-white/[0.1]"
                    >
                      {studio.name}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </Panel>
        )}
      </div>
    );
  }

  if (isLoadingBundle && !bundle) {
    return (
      <div className="space-y-4">
        <div className="h-56 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
          ))}
        </div>
      </div>
    );
  }

  if (!bundle || !stats) return null;

  return (
    <div className="space-y-4 pb-6">
      {/* En-tête de profil */}
      <header className="glass-frame overflow-hidden rounded-[26px] p-1.5">
        <div className="relative overflow-hidden rounded-[20px]">
          <div className="h-36 bg-[radial-gradient(120%_150%_at_15%_0%,var(--accent-soft),transparent_55%),radial-gradient(90%_120%_at_85%_20%,var(--theme-specular-glow),transparent_60%),linear-gradient(150deg,var(--wave-mid-start),var(--bg-canvas))] sm:h-44" />
          <div className="glass-sheen pointer-events-none absolute inset-0" />
          <div className="relative -mt-12 flex flex-col gap-5 px-5 pb-5 sm:px-7 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-end gap-4">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/30 bg-elevated shadow-2xl">
                <CoverImage
                  src={stats.avatarUrl || ''}
                  alt={stats.displayName}
                  fallbackTitle={stats.displayName || stats.userName}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{stats.displayName}</h1>
                  {currentUser?.roles?.includes('SuperAdmin') ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                      <Crown className="h-3 w-3" /> Super Admin
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 font-mono text-xs text-ink-muted">
                  @{stats.userName} · {stats.levelTitle} · membre depuis {formatDate(stats.accountCreatedAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="font-mono text-sm font-semibold">{stats.totalXp.toLocaleString('fr-FR')} XP</p>
                <p className="text-[10px] text-ink-muted">
                  {stats.currentLevelXp} / {stats.nextLevelXp} vers le niveau {stats.level + 1}
                </p>
              </div>
              <LevelRing level={stats.level} progress={stats.levelProgressPercent} />
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/16 bg-white/[0.06] px-3 text-xs font-medium transition-colors hover:bg-white/[0.12]"
              >
                {editing ? <X className="h-3.5 w-3.5" /> : <PencilLine className="h-3.5 w-3.5" />}
                {editing ? 'Fermer' : 'Personnaliser'}
              </button>
            </div>
          </div>
        </div>
      </header>

      {editing ? (
        <form onSubmit={(e) => void handleSave(e)} className="glass-card space-y-4 rounded-2xl p-5">
          <h2 className="text-sm font-semibold">Profil personnalisable</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pf-name" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Nom affiché
              </label>
              <input
                id="pf-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pf-avatar" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                URL d’avatar (facultatif)
              </label>
              <input
                id="pf-avatar"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="/assets/covers/… ou https://…"
                className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="pf-bio" className="mb-1.5 block text-xs font-medium text-ink-secondary">
              Présentation
            </label>
            <textarea
              id="pf-bio"
              rows={3}
              maxLength={500}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-white/14 bg-black/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
              <ImageIcon className="h-3.5 w-3.5" /> Avatars prédéfinis
            </p>
            <div className="flex flex-wrap gap-2">
              {AVATAR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAvatarUrl(preset)}
                  aria-label={`Choisir l’avatar ${preset}`}
                  className={`h-11 w-11 overflow-hidden rounded-xl border transition-all ${
                    avatarUrl === preset ? 'border-accent ring-2 ring-[var(--accent-soft)]' : 'border-white/15 hover:border-white/35'
                  }`}
                >
                  <img src={preset} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" /> {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-10 rounded-xl border border-white/14 px-4 text-xs text-ink-secondary hover:bg-white/[0.06]"
            >
              Annuler
            </button>
          </div>
        </form>
      ) : null}

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Temps de jeu effectif', value: formatPlaytime(stats.totalEffectivePlaySeconds), icon: Clock3 },
          { label: 'Sessions', value: String(stats.totalSessionsCount), icon: History },
          { label: 'Jeux terminés', value: String(stats.completedGamesCount), icon: CheckCircle2 },
          { label: 'Badges obtenus', value: `${unlockedBadges.length}/${badges.length}`, icon: Award },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-ink-secondary">{kpi.label}</span>
                <Icon className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.8} />
              </div>
              <p className="mt-2 font-mono text-xl font-semibold tabular-nums">{kpi.value}</p>
            </div>
          );
        })}
      </div>

      {/* Onglets */}
      <div className="glass-pill flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/16 p-1">
        {[
          ['overview', 'Vue d’ensemble', BarChart3],
          ['games', 'Jeux', Gamepad2],
          ['rewards', 'Récompenses', Sparkles],
          ['history', 'Historique', History],
        ].map(([key, label, Icon]) => {
          const TabIcon = Icon as typeof BarChart3;
          const active = activeTab === key;
          return (
            <button
              key={key as string}
              type="button"
              onClick={() => setActiveTab(key as typeof activeTab)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition-colors ${
                active ? 'bg-white text-black' : 'text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary'
              }`}
            >
              <TabIcon className="h-3.5 w-3.5" strokeWidth={1.9} />
              {label as string}
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="7 derniers jours" icon={BarChart3} className="lg:col-span-2">
            <PlaytimeBars series={stats.dailyPlayTimeSeries} />
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
              <div>
                <p className="font-mono text-sm font-semibold">{stats.averageSessionSeconds ? formatPlaytime(stats.averageSessionSeconds) : '—'}</p>
                <p className="text-[10px] text-ink-muted">session moyenne</p>
              </div>
              <div>
                <p className="font-mono text-sm font-semibold">{formatPlaytime(stats.bestSessionSeconds)}</p>
                <p className="text-[10px] text-ink-muted">meilleure session</p>
              </div>
              <div>
                <p className="font-mono text-sm font-semibold">{stats.reallyPlayedGamesCount}</p>
                <p className="text-[10px] text-ink-muted">jeux réellement joués</p>
              </div>
            </div>
          </Panel>

          <Panel title="Jeux favoris" icon={Star}>
            {favoriteGames.length === 0 ? (
              <EmptyState icon={Gamepad2} title="Aucun favori pour l’instant" body="Ajoutez des jeux à vos favoris depuis DISCOVER." />
            ) : (
              <ul className="space-y-2.5">
                {favoriteGames.map((game) => (
                  <li key={game.gameId}>
                    <Link
                      to={`/games/${game.gameSlug}`}
                      className="flex items-center gap-3 rounded-xl border border-transparent p-1.5 transition-colors hover:border-white/10 hover:bg-white/[0.04]"
                    >
                      <span className="h-11 w-11 overflow-hidden rounded-lg border border-white/12">
                        <CoverImage src={game.coverImageUrl} alt="" fallbackTitle={game.gameTitle} className="h-full w-full object-cover" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">{game.gameTitle}</span>
                        <span className="block truncate text-[10px] text-ink-muted">
                          {formatPlaytime(game.totalEffectivePlaySeconds)} · {game.sessionsCount} session(s)
                        </span>
                      </span>
                      {game.isFavorite ? <Star className="h-3.5 w-3.5 shrink-0 fill-amber-300 text-amber-300" /> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Jeux récemment joués" icon={Clock3} className="lg:col-span-2">
            {recentlyPlayed.length === 0 ? (
              <EmptyState icon={Gamepad2} title="Aucune session enregistrée" body="Lancez un jeu : la session, la durée réelle et les badges sont calculés côté serveur." />
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {recentlyPlayed.map((game) => (
                  <Link
                    key={game.gameId}
                    to={`/games/${game.gameSlug}`}
                    className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 transition-colors hover:bg-white/[0.07]"
                  >
                    <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/12">
                      <CoverImage src={game.coverImageUrl} alt="" fallbackTitle={game.gameTitle} className="h-full w-full object-cover" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">{game.gameTitle}</span>
                      <span className="block truncate text-[10px] text-ink-muted">
                        {game.lastPlayedAt ? formatSession(game.lastPlayedAt) : '—'}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-ink-secondary">
                      {formatPlaytime(game.totalEffectivePlaySeconds)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Derniers succès" icon={Sparkles}>
            {unlockedBadges.length === 0 ? (
              <EmptyState icon={Award} title="Aucun badge" body="Jouez et explorez pour débloquer vos premiers succès." />
            ) : (
              <ul className="space-y-2">
                {unlockedBadges.slice(0, 4).map((badge) => (
                  <li key={badge.id} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300/25 bg-amber-400/10">
                      <Award className="h-4 w-4 text-amber-200" strokeWidth={1.8} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{badge.title}</p>
                      <p className="truncate text-[10px] text-ink-muted">{badge.unlockedAt ? formatDate(badge.unlockedAt) : ''}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}

      {activeTab === 'games' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Statistiques par jeu" icon={Gamepad2} className="lg:col-span-2">
            {perGame.length === 0 ? (
              <EmptyState icon={Gamepad2} title="Pas encore de statistiques" body="Les statistiques apparaissent après votre première session." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-ink-muted">
                      <th className="pb-2 pr-3 font-medium">Jeu</th>
                      <th className="pb-2 pr-3 font-medium">Temps</th>
                      <th className="pb-2 pr-3 font-medium">Sessions</th>
                      <th className="pb-2 pr-3 font-medium">Dernière</th>
                      <th className="pb-2 font-medium">Progression</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perGame.map((game) => (
                      <tr key={game.gameId} className="border-b border-white/[0.06] last:border-0">
                        <td className="py-2.5 pr-3">
                          <Link to={`/games/${game.gameSlug}`} className="flex items-center gap-2 font-medium hover:text-accent">
                            <span className="h-8 w-8 overflow-hidden rounded-md border border-white/10">
                              <CoverImage src={game.coverImageUrl} alt="" fallbackTitle={game.gameTitle} className="h-full w-full object-cover" />
                            </span>
                            <span className="max-w-[180px] truncate">{game.gameTitle}</span>
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-ink-secondary">{formatPlaytime(game.totalEffectivePlaySeconds)}</td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-ink-secondary">{game.sessionsCount}</td>
                        <td className="py-2.5 pr-3 text-[11px] text-ink-muted">{game.lastPlayedAt ? formatSession(game.lastPlayedAt) : '—'}</td>
                        <td className="py-2.5">
                          {game.gameTelemetryAvailable && game.completionPercent !== null ? (
                            <div className="flex items-center gap-2">
                              <span className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                                <span className="block h-full rounded-full bg-[var(--accent-primary)]" style={{ width: `${game.completionPercent}%` }} />
                              </span>
                              <span className="font-mono text-[10px] text-ink-muted">{game.completionPercent}%</span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-ink-muted">Télémétrie non fournie</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Collections personnelles" icon={Award} className="lg:col-span-2">
            {collections.length === 0 ? (
              <EmptyState icon={Award} title="Aucune collection" body="Créez des collections depuis la bibliothèque." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {collections.map((collection) => (
                  <div key={collection.id} className="rounded-xl border border-white/12 bg-white/[0.03] p-3">
                    <p className="text-xs font-semibold">{collection.name}</p>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-ink-muted">{collection.description}</p>
                    <p className="mt-2 font-mono text-[10px] text-ink-secondary">{collection.gameIds.length} jeu(x)</p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {activeTab === 'rewards' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={`Badges — ${unlockedBadges.length}/${badges.length}`} icon={Award}>
            {badges.length === 0 ? (
              <EmptyState icon={Award} title="Aucun badge configuré" body="Les badges sont définis par la plateforme." />
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {badges.map((badge) => (
                  <div
                    key={badge.id}
                    className={`rounded-xl border p-3 ${
                      badge.isUnlocked
                        ? 'border-amber-300/25 bg-amber-400/[0.07]'
                        : 'border-white/10 bg-white/[0.02] opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      {badge.isUnlocked ? (
                        <Award className="h-4 w-4 text-amber-200" strokeWidth={1.9} />
                      ) : (
                        <LockKeyhole className="h-4 w-4 text-ink-muted" strokeWidth={1.8} />
                      )}
                      <span className="font-mono text-[9px] text-ink-muted">{badge.rarity ?? 'commun'}</span>
                    </div>
                    <p className="mt-2 text-[11px] font-semibold leading-tight">{badge.title}</p>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-ink-muted">{badge.description}</p>
                    {badge.unlockedAt ? (
                      <p className="mt-1.5 font-mono text-[9px] text-ink-muted">{formatDate(badge.unlockedAt)}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title={`Easter Eggs — ${discoveredEggs.length}/${eggs.length}`} icon={Sparkles}>
            {eggs.length === 0 ? (
              <EmptyState icon={Sparkles} title="Aucun secret actif" body="Les Easter Eggs sont révélés au fil de votre progression." />
            ) : (
              <div className="space-y-2">
                {eggs.map((egg) => (
                  <div
                    key={egg.id}
                    className={`rounded-xl border p-3 ${
                      egg.isDiscovered ? 'border-white/16 bg-white/[0.05]' : 'border-white/10 bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold">{egg.isDiscovered ? egg.title : 'Secret non découvert'}</p>
                      <span className="font-mono text-[9px] uppercase tracking-wider text-ink-muted">
                        +{egg.rewardXp} XP
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] leading-relaxed text-ink-muted">
                      {egg.isDiscovered ? egg.unlockedDescription : egg.mysteriousHint}
                    </p>
                    {egg.isDiscovered && egg.discoveredAt ? (
                      <p className="mt-1.5 font-mono text-[9px] text-ink-muted">Découvert le {formatDate(egg.discoveredAt)}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Progression & récompenses" icon={Swords} className="lg:col-span-2">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/12 bg-white/[0.03] p-4">
                <p className="text-[11px] text-ink-secondary">XP total</p>
                <p className="mt-1 font-mono text-xl font-semibold">{stats.totalXp.toLocaleString('fr-FR')}</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-[var(--accent-primary)]" style={{ width: `${stats.levelProgressPercent}%` }} />
                </div>
              </div>
              <div className="rounded-xl border border-white/12 bg-white/[0.03] p-4">
                <p className="text-[11px] text-ink-secondary">Titre actuel</p>
                <p className="mt-1 text-sm font-semibold">{stats.levelTitle}</p>
                <p className="mt-2 text-[10px] text-ink-muted">Niveau {stats.level}</p>
              </div>
              <div className="rounded-xl border border-white/12 bg-white/[0.03] p-4">
                <p className="text-[11px] text-ink-secondary">Secrets découverts</p>
                <p className="mt-1 font-mono text-xl font-semibold">{discoveredEggs.length}</p>
                <p className="mt-2 text-[10px] text-ink-muted">{eggs.length} secrets au total</p>
              </div>
            </div>
          </Panel>
        </div>
      ) : null}

      {activeTab === 'history' ? (
        <Panel title={`Historique des sessions (${recentSessions.length})`} icon={History}>
          {recentSessions.length === 0 ? (
            <EmptyState icon={History} title="Aucune session" body="L’historique se remplit à chaque session de jeu terminée." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-ink-muted">
                    <th className="pb-2 pr-3 font-medium">Début</th>
                    <th className="pb-2 pr-3 font-medium">Jeu</th>
                    <th className="pb-2 pr-3 font-medium">Environnement</th>
                    <th className="pb-2 pr-3 font-medium">Actif</th>
                    <th className="pb-2 font-medium">Effectif</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSessions.slice(0, 25).map((session) => (
                    <tr key={session.id} className="border-b border-white/[0.06] last:border-0">
                      <td className="py-2.5 pr-3 text-[11px] text-ink-muted">{formatSession(session.startedAt)}</td>
                      <td className="py-2.5 pr-3">
                        <Link to={`/games/${session.gameSlug}`} className="flex items-center gap-2 text-[11px] font-medium hover:text-accent">
                          <span className="h-7 w-7 overflow-hidden rounded-md border border-white/10">
                            <CoverImage src={session.coverImageUrl} alt="" fallbackTitle={session.gameTitle} className="h-full w-full object-cover" />
                          </span>
                          <span className="max-w-[200px] truncate">{session.gameTitle}</span>
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3 text-[11px] capitalize text-ink-secondary">{session.environment}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-ink-secondary">{formatPlaytime(session.activePlaySeconds)}</td>
                      <td className="py-2.5 font-mono text-[11px] text-ink-secondary">{formatPlaytime(session.effectivePlaySeconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[10px] text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} />
            Les temps sont calculés côté launcher et corrigeables uniquement via les procédures serveur.
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
