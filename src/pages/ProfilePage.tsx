import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Code2,
  Globe,
  Lock,
  Save,
  Share2,
  Shield,
  Sparkles,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  PrivacyVisibilityLevel,
  PublicProfileDto,
  UniverseStructureNodeDto,
} from '@shared/contracts';
import { developersApi, uploadsApi, usersApi } from '@/api/endpoints';
import { GameCard } from '@/components/game/GameCard';
import { CoverImage } from '@/components/ui/CoverImage';
import { MyUniverseLandscape2D } from '@/components/universe/MyUniverseCanvas3D';
import { formatDate, formatPlayTime } from '@/config/env';
import { formatDurationHuman } from '@/pages/MyStatisticsPage';
import { useAuthStore } from '@/stores/authStore';
import { useEcosystemStore } from '@/stores/ecosystemStore';
import { useToastStore } from '@/stores/toastStore';

export function ProfilePage() {
  const { username } = useParams<{ username?: string }>();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const hasAnyRole = useAuthStore((s) => s.hasAnyRole);
  const pushToast = useToastStore((s) => s.pushToast);

  const bundle = useEcosystemStore((s) => s.bundle);
  const loadEcosystem = useEcosystemStore((s) => s.loadEcosystem);
  const updatePrivacy = useEcosystemStore((s) => s.updatePrivacy);
  const updateUniversePreferences = useEcosystemStore((s) => s.updateUniversePreferences);

  const targetUserName = username || currentUser?.userName || '';
  const isOwnProfile = Boolean(
    currentUser && (!username || username.toLowerCase() === currentUser.userName.toLowerCase()),
  );

  const [profile, setProfile] = useState<PublicProfileDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inspectedNode, setInspectedNode] = useState<UniverseStructureNodeDto | null>(null);

  // Edit profile state
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Become developer form
  const [studioName, setStudioName] = useState('');
  const [studioBio, setStudioBio] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [creatingStudio, setCreatingStudio] = useState(false);

  useEffect(() => {
    if (isOwnProfile && !bundle) {
      void loadEcosystem();
    }
  }, [isOwnProfile, bundle, loadEcosystem]);

  useEffect(() => {
    if (!targetUserName) {
      navigate('/login');
      return;
    }
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const data = await usersApi.getPublicProfile(targetUserName);
        if (cancelled) return;
        setProfile(data);
        setDisplayName(data.displayName || data.userName);
        setBio(data.bio ?? '');
        setAvatarUrl(data.avatarUrl ?? '');
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Profil introuvable');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [targetUserName, navigate]);

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadsApi.uploadImage(file, 'avatars');
      setAvatarUrl(uploaded.url);
      pushToast({
        tone: 'success',
        title: 'Avatar téléversé',
        description: 'Cliquez sur Enregistrer le profil pour appliquer ce nouvel avatar.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Échec de téléversement',
        description: err instanceof Error ? err.message : 'Format PNG/JPEG/WEBP requis (max 10 Mo)',
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await updateProfile({
        displayName: displayName.trim(),
        bio: bio.trim() || null,
        avatarUrl: avatarUrl.trim() || null,
      });
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: updated.displayName,
              bio: updated.bio,
              avatarUrl: updated.avatarUrl,
            }
          : prev,
      );
      pushToast({ tone: 'success', title: 'Profil mis à jour' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Mise à jour refusée',
        description: err instanceof Error ? err.message : 'Erreur serveur',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBecomeDeveloper = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingStudio(true);
    try {
      const studio = await developersApi.becomeDeveloper({
        studioName: studioName.trim(),
        bio: studioBio.trim(),
        websiteUrl: websiteUrl.trim() || undefined,
      });
      await refreshMe();
      setProfile((prev) => (prev ? { ...prev, developerStudio: studio } : prev));
      pushToast({
        tone: 'success',
        title: `Studio ${studio.studioName} activé`,
        description: 'Vous avez désormais accès à l’Espace Développeur.',
      });
      navigate('/developer');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Activation impossible',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setCreatingStudio(false);
    }
  };

  const handleShareProfile = async () => {
    if (!profile) return;
    const shareUrl = `${window.location.origin}/u/${encodeURIComponent(profile.userName)}`;
    try {
      await navigator.clipboard?.writeText(shareUrl);
      pushToast({
        tone: 'info',
        title: 'Lien du profil copié',
        description: shareUrl,
      });
    } catch {
      pushToast({ tone: 'info', title: 'URL publique', description: shareUrl });
    }
  };

  if (isLoading) {
    return <div className="h-72 animate-pulse rounded-2xl border border-border-subtle bg-surface" />;
  }

  if (error || !profile) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-surface p-8 text-center">
        <p className="text-sm text-ink-primary">{error || 'Ce profil utilisateur est introuvable.'}</p>
      </div>
    );
  }

  const isAlreadyDev =
    hasAnyRole(['Developer', 'Administrator', 'SuperAdmin']) || Boolean(profile.developerStudio);
  const stats = bundle?.statistics;
  const universe = bundle?.universe;
  const privacy = bundle?.privacy;

  return (
    <div className="space-y-8">
      {/* Evolving Liquid Glass MY UNIVERSE Header Card */}
      <section className="liquid-glass-card overflow-hidden rounded-2xl border border-white/16 bg-surface">
        {universe && (
          <div className="relative border-b border-white/12">
            <MyUniverseLandscape2D
              universe={universe}
              selectedStructureId={inspectedNode?.id ?? null}
              onSelectStructure={(node) => {
                setInspectedNode(node);
                void updateUniversePreferences({ exploreZoneKey: node.id });
              }}
              compactHeaderMode
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-4">
              <div className="pointer-events-auto">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-zinc-950/90 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink-primary">
                  <Sparkles className="h-3 w-3" />
                  Easter Egg Visuel Évolutif — MY UNIVERSE (#{universe.seedHash.slice(0, 8)})
                </span>
                {inspectedNode ? (
                  <p className="mt-1 text-xs text-ink-primary">
                    <strong>{inspectedNode.title}</strong> ({inspectedNode.statValueFormatted}) —{' '}
                    <span className="text-ink-secondary">{inspectedNode.description}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-ink-secondary">
                    Cliquez sur les îles flottantes, cristaux et vagues de votre paysage pour inspecter vos statistiques réelles.
                  </p>
                )}
              </div>

              <Link
                to="/universe"
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-zinc-950/90 px-3.5 py-2 text-xs font-semibold text-ink-primary transition-colors hover:bg-white/[0.16]"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Ouvrir MY UNIVERSE en 3D WebGL</span>
              </Link>
            </div>
          </div>
        )}

        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/22 bg-elevated shadow-lg">
                <CoverImage
                  src={avatarUrl || profile.avatarUrl}
                  alt={profile.displayName}
                  fallbackTitle={profile.displayName || profile.userName}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold text-ink-primary">
                    {profile.displayName || profile.userName}
                  </h1>
                  {stats && (
                    <span className="rounded-md border border-white/28 bg-white/[0.12] px-2.5 py-0.5 font-mono text-xs font-bold text-ink-primary">
                      Niv. {stats.level} · {stats.levelTitle} ({stats.totalXp} XP)
                    </span>
                  )}
                  {profile.roles?.map((r) => (
                    <span
                      key={r}
                      className="rounded-md border border-white/16 bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-medium text-ink-secondary"
                    >
                      {r}
                    </span>
                  ))}
                </div>
                <p className="font-mono text-xs text-ink-muted">
                  @{profile.userName} • Compte créé le {formatDate(profile.joinedAt)}
                  {stats?.lastActivityAt
                    ? ` • Dernière activité : ${formatDate(stats.lastActivityAt)}`
                    : ''}
                </p>
                {profile.bio ? (
                  <p className="max-w-2xl pt-1 text-sm text-ink-secondary">{profile.bio}</p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleShareProfile()}
                className="inline-flex items-center gap-2 rounded-xl border border-white/14 bg-elevated px-3.5 py-2 text-xs font-medium text-ink-primary hover:bg-surface-hover"
              >
                <Share2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Partager le profil</span>
              </button>
            </div>
          </div>

          {/* Complete Gaming Profile Metrics Grid */}
          {stats ? (
            <div className="mt-6 space-y-4 border-t border-white/10 pt-6">
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl border border-white/12 bg-black/25 p-3.5">
                  <dt className="text-[11px] text-ink-muted">Jeux possédés / accessibles</dt>
                  <dd className="mt-1 font-mono text-lg font-bold text-ink-primary">
                    {stats.ownedOrAccessibleGamesCount}
                  </dd>
                </div>
                <div className="rounded-xl border border-white/12 bg-black/25 p-3.5">
                  <dt className="text-[11px] text-ink-muted">Lancés / Réellement joués</dt>
                  <dd className="mt-1 font-mono text-lg font-bold text-ink-primary">
                    {stats.launchedGamesCount} / {stats.reallyPlayedGamesCount}
                  </dd>
                </div>
                <div className="rounded-xl border border-white/12 bg-black/25 p-3.5">
                  <dt className="text-[11px] text-ink-muted">Temps total de jeu</dt>
                  <dd className="mt-1 font-mono text-lg font-bold text-ink-primary">
                    {formatDurationHuman(stats.totalEffectivePlaySeconds)}
                  </dd>
                </div>
                <div className="rounded-xl border border-white/12 bg-black/25 p-3.5">
                  <dt className="text-[11px] text-ink-muted">Sessions enregistrées</dt>
                  <dd className="mt-1 font-mono text-lg font-bold text-ink-primary">
                    {stats.totalSessionsCount}
                  </dd>
                </div>
                <div className="rounded-xl border border-white/12 bg-black/25 p-3.5">
                  <dt className="text-[11px] text-ink-muted">Jeu le plus joué</dt>
                  <dd className="mt-1 truncate text-sm font-bold text-ink-primary">
                    {stats.mostPlayedGame?.title.replace(' [DÉMO]', '') || '—'}
                  </dd>
                </div>
                <div className="rounded-xl border border-white/12 bg-black/25 p-3.5">
                  <dt className="text-[11px] text-ink-muted">Jeu préféré</dt>
                  <dd className="mt-1 truncate text-sm font-bold text-ink-primary">
                    {stats.favoriteGame?.title.replace(' [DÉMO]', '') || '—'}
                  </dd>
                </div>
              </dl>

              {/* Play-Time Distribution Bar & Ecosystem Quick Links */}
              <div className="grid grid-cols-1 gap-4 pt-2 lg:grid-cols-12">
                <div className="rounded-xl border border-white/12 bg-black/20 p-4 lg:col-span-7">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink-primary">
                      Répartition du temps de jeu
                    </span>
                    <Link
                      to="/statistics"
                      className="font-mono text-[11px] text-ink-secondary hover:text-ink-primary hover:underline"
                    >
                      Ouvrir MY STATISTICS →
                    </Link>
                  </div>
                  <div className="space-y-2">
                    {stats.gameDistribution.map((g) => (
                      <div key={g.gameId} className="flex items-center gap-3 text-xs">
                        <span className="w-40 truncate text-ink-secondary">{g.gameTitle}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-white/80"
                            style={{ width: `${Math.max(4, g.sharePercent)}%` }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono text-[11px] text-ink-primary">
                          {g.sharePercent}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 lg:col-span-5">
                  <Link
                    to="/universe"
                    className="liquid-glass-button flex flex-col justify-between rounded-xl border border-white/16 bg-white/[0.05] p-3.5 hover:border-white/30"
                  >
                    <Globe className="h-4 w-4 text-ink-primary" />
                    <div className="mt-2">
                      <div className="text-xs font-bold text-ink-primary">MY UNIVERSE</div>
                      <div className="text-[11px] text-ink-muted">
                        {universe?.structures.length ?? 0} structures 3D/2D
                      </div>
                    </div>
                  </Link>
                  <Link
                    to="/statistics"
                    className="liquid-glass-button flex flex-col justify-between rounded-xl border border-white/16 bg-white/[0.05] p-3.5 hover:border-white/30"
                  >
                    <BarChart3 className="h-4 w-4 text-ink-primary" />
                    <div className="mt-2">
                      <div className="text-xs font-bold text-ink-primary">MY STATISTICS</div>
                      <div className="text-[11px] text-ink-muted">
                        Graphiques & sessions
                      </div>
                    </div>
                  </Link>
                  <Link
                    to="/discoveries"
                    className="liquid-glass-button flex flex-col justify-between rounded-xl border border-white/16 bg-white/[0.05] p-3.5 hover:border-white/30"
                  >
                    <Sparkles className="h-4 w-4 text-ink-primary" />
                    <div className="mt-2">
                      <div className="text-xs font-bold text-ink-primary">DISCOVERIES</div>
                      <div className="text-[11px] text-ink-muted">
                        {bundle?.easterEggs.filter((e) => e.isDiscovered).length ?? 0} secrets
                      </div>
                    </div>
                  </Link>
                  <Link
                    to="/collection"
                    className="liquid-glass-button flex flex-col justify-between rounded-xl border border-white/16 bg-white/[0.05] p-3.5 hover:border-white/30"
                  >
                    <Award className="h-4 w-4 text-ink-primary" />
                    <div className="mt-2">
                      <div className="text-xs font-bold text-ink-primary">MY COLLECTION</div>
                      <div className="text-[11px] text-ink-muted">
                        {bundle?.badges.filter((b) => b.isUnlocked).length ?? 0} badges
                      </div>
                    </div>
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-border-subtle pt-6 sm:grid-cols-4">
              <div className="rounded-xl border border-border-subtle bg-base p-4">
                <dt className="text-xs text-ink-muted">Lancements enregistrés</dt>
                <dd className="mt-1 text-xl font-semibold text-ink-primary tabular-nums">
                  {profile.totalLaunchesCount}
                </dd>
              </div>
              <div className="rounded-xl border border-border-subtle bg-base p-4">
                <dt className="text-xs text-ink-muted">Temps de jeu cumulé</dt>
                <dd className="mt-1 text-xl font-semibold text-ink-primary tabular-nums">
                  {formatPlayTime(profile.totalPlayTimeMinutes)}
                </dd>
              </div>
              <div className="rounded-xl border border-border-subtle bg-base p-4">
                <dt className="text-xs text-ink-muted">Jeux favoris</dt>
                <dd className="mt-1 text-xl font-semibold text-ink-primary tabular-nums">
                  {profile.favoriteGamesCount}
                </dd>
              </div>
              <div className="rounded-xl border border-border-subtle bg-base p-4">
                <dt className="text-xs text-ink-muted">Avis publiés</dt>
                <dd className="mt-1 text-xl font-semibold text-ink-primary tabular-nums">
                  {profile.reviewsCount}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      {/* Granular Privacy Controls (Strictly Private by Default, Server-Enforced) */}
      {isOwnProfile && privacy && (
        <section className="liquid-glass-card space-y-4 rounded-2xl border border-white/16 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Shield className="h-5 w-5 text-ink-primary" />
              <div>
                <h2 className="text-base font-bold text-ink-primary">
                  Confidentialité Granulaire & Partage Social (Privé par défaut)
                </h2>
                <p className="text-xs text-ink-secondary">
                  Choisissez précisément ce que vos amis ou les visiteurs peuvent consulter. Ces règles sont appliquées côté serveur avant tout envoi de données.
                </p>
              </div>
            </div>

            <Link
              to="/friends"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/16 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-ink-primary hover:bg-white/[0.14]"
            >
              <Users className="h-3.5 w-3.5" />
              <span>FRIENDS ACTIVITY</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                { key: 'profileVisibility', label: 'Profil général' },
                { key: 'playTimeVisibility', label: 'Temps de jeu cumulé' },
                { key: 'gamesStatsVisibility', label: 'Statistiques détaillées par jeu' },
                { key: 'badgesVisibility', label: 'Badges & Niveau (MY COLLECTION)' },
                { key: 'easterEggsVisibility', label: 'Secrets découverts (DISCOVERIES)' },
                { key: 'universeVisibility', label: 'Monde personnel (MY UNIVERSE)' },
                { key: 'activityFeedVisibility', label: 'Historique & Fil d’activité' },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className="rounded-xl border border-white/12 bg-black/25 p-3.5 text-xs"
              >
                <label className="mb-1.5 flex items-center justify-between font-medium text-ink-primary">
                  <span>{item.label}</span>
                  <Lock className="h-3 w-3 text-ink-muted" />
                </label>
                <select
                  value={privacy[item.key]}
                  onChange={(e) =>
                    void updatePrivacy({
                      [item.key]: e.target.value as PrivacyVisibilityLevel,
                    })
                  }
                  className="w-full rounded-lg border border-white/14 bg-surface px-2.5 py-1.5 text-xs text-ink-primary"
                >
                  <option value="private">Privé (Moi uniquement)</option>
                  <option value="friends">Amis uniquement</option>
                  <option value="public">Public</option>
                </select>
              </div>
            ))}

            <div className="flex flex-col justify-between rounded-xl border border-white/12 bg-black/25 p-3.5 text-xs">
              <span className="font-medium text-ink-primary">
                Diffusion dans FRIENDS ACTIVITY
              </span>
              <button
                type="button"
                onClick={() =>
                  void updatePrivacy({ shareLiveActivity: !privacy.shareLiveActivity })
                }
                className={`mt-2 rounded-lg border px-3 py-1.5 font-semibold transition-colors ${
                  privacy.shareLiveActivity
                    ? 'border-white/28 bg-white/[0.15] text-ink-primary'
                    : 'border-white/12 bg-white/[0.04] text-ink-muted'
                }`}
              >
                {privacy.shareLiveActivity ? 'Partage actif activé' : 'Partage en direct désactivé'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Studio Banner if exists */}
      {profile.developerStudio ? (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-subtle bg-surface p-5">
          <div>
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-ink-primary">
                Studio développeur : {profile.developerStudio.studioName}
              </h2>
              {profile.developerStudio.isVerified ? (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                  <UserCheck className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  Vérifié
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-ink-secondary">{profile.developerStudio.bio}</p>
          </div>
          {isOwnProfile ? (
            <Link
              to="/developer"
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
            >
              Ouvrir l'Espace Développeur
            </Link>
          ) : null}
        </section>
      ) : null}

      {/* Own Profile Editing & Developer Upgrade */}
      {isOwnProfile ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="rounded-xl border border-border-subtle bg-surface p-6 space-y-4 lg:col-span-7"
          >
            <h2 className="text-base font-semibold text-ink-primary">Modifier mon profil</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-displayname" className="block text-xs font-medium text-ink-secondary mb-1">
                  Nom d'affichage
                </label>
                <input
                  id="prof-displayname"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                />
              </div>

              <div>
                <label htmlFor="prof-avatar-upload" className="block text-xs font-medium text-ink-secondary mb-1">
                  Téléverser un avatar (PNG/JPEG/WEBP)
                </label>
                <label
                  htmlFor="prof-avatar-upload"
                  className="flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border-subtle bg-elevated px-3 text-xs font-medium text-ink-primary hover:bg-surface-hover"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{uploadingAvatar ? 'Envoi S3...' : 'Choisir une image'}</span>
                  <input
                    id="prof-avatar-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleAvatarUpload(e)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div>
              <label htmlFor="prof-bio" className="block text-xs font-medium text-ink-secondary mb-1">
                Biographie publique
              </label>
              <textarea
                id="prof-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Présentez vos genres favoris ou vos créations..."
                className="w-full rounded-lg border border-border-subtle bg-base p-3 text-sm text-ink-primary"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>{savingProfile ? 'Enregistrement...' : 'Enregistrer le profil'}</span>
            </button>
          </form>

          {!isAlreadyDev ? (
            <form
              onSubmit={(e) => void handleBecomeDeveloper(e)}
              className="rounded-xl border border-border-subtle bg-surface p-6 space-y-4 lg:col-span-5"
            >
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-base font-semibold text-ink-primary">
                  Passer au statut Développeur
                </h2>
              </div>
              <p className="text-xs text-ink-secondary">
                Activez gratuitement votre profil studio pour soumettre vos jeux Web ou Desktop au
                workflow de modération.
              </p>

              <div>
                <label htmlFor="dev-studio" className="block text-xs font-medium text-ink-secondary mb-1">
                  Nom du studio ou créateur
                </label>
                <input
                  id="dev-studio"
                  type="text"
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="Ex: Atelier Orbital"
                  className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                />
              </div>

              <div>
                <label htmlFor="dev-bio" className="block text-xs font-medium text-ink-secondary mb-1">
                  Présentation du studio
                </label>
                <textarea
                  id="dev-bio"
                  rows={2}
                  required
                  value={studioBio}
                  onChange={(e) => setStudioBio(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-base p-2.5 text-sm text-ink-primary"
                />
              </div>

              <div>
                <label htmlFor="dev-site" className="block text-xs font-medium text-ink-secondary mb-1">
                  Site web (optionnel)
                </label>
                <input
                  id="dev-site"
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://..."
                  className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                />
              </div>

              <button
                type="submit"
                disabled={creatingStudio}
                className="w-full rounded-lg border border-accent/40 bg-accent-soft px-4 py-2 text-xs font-semibold text-accent-hover hover:bg-accent hover:text-accent-contrast"
              >
                {creatingStudio ? 'Activation...' : 'Activer mon compte Développeur'}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}

      {/* Favorite games on public profile */}
      {profile.favoriteGames?.length ? (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-ink-primary">Jeux favoris</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {profile.favoriteGames.map((g) => (
              <GameCard key={g.id} game={g} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
