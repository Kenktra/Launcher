import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Download,
  FileJson,
  Flag,
  Heart,
  MessageSquare,
  Monitor,
  Play,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  GameDetailDto,
  GameReviewDto,
  GameVersionDto,
  PerGameStatisticsDto,
} from '@shared/contracts';
import type { GameManifest } from '@shared/types';
import { buildsApi, ecosystemApi, gamesApi, reviewsApi, versionsApi } from '@/api/endpoints';
import { CoverImage } from '@/components/ui/CoverImage';
import { ModalDialog } from '@/components/ui/ModalDialog';
import {
  DemoBadge,
  PlatformBadges,
  PublicationStatusBadge,
  RuntimeBadge,
} from '@/components/ui/PlatformBadges';
import { formatBytes, formatDate } from '@/config/env';
import { formatDurationHuman } from '@/pages/MyStatisticsPage';
import { resolveDesktopBuildTarget, useDesktopStore } from '@/stores/desktopStore';
import { useAuthStore } from '@/stores/authStore';
import { useEcosystemStore } from '@/stores/ecosystemStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { useThemeStore } from '@/stores/themeStore';
import { useToastStore } from '@/stores/toastStore';

export function GameDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const hasAnyRole = useAuthStore((s) => s.hasAnyRole);

  const isDesktop = useDesktopStore((s) => s.isDesktop);
  const installations = useDesktopStore((s) => s.installations);
  const downloads = useDesktopStore((s) => s.downloads);
  const runningGames = useDesktopStore((s) => s.runningGames);
  const enqueueDownload = useDesktopStore((s) => s.enqueueDownload);
  const verifyOrRepair = useDesktopStore((s) => s.verifyOrRepair);
  const requestNativeLaunch = useDesktopStore((s) => s.requestNativeLaunch);
  const launchWebGame = useDesktopStore((s) => s.launchWebGame);
  const startDownloadTask = useEcosystemStore((s) => s.startDownloadTask);

  const installRoot = useThemeStore((s) => s.installRoot);
  const favoriteIds = useLibraryStore((s) => s.favoriteIds);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const pushToast = useToastStore((s) => s.pushToast);

  const [game, setGame] = useState<GameDetailDto | null>(null);
  const [versions, setVersions] = useState<GameVersionDto[]>([]);
  const [reviews, setReviews] = useState<GameReviewDto[]>([]);
  const [gameStats, setGameStats] = useState<PerGameStatisticsDto | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [inspectedManifest, setInspectedManifest] = useState<GameManifest | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'stats' | 'versions' | 'reviews'>('overview');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Review form
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewContent, setReviewContent] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Comment per review
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  // Report modal
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'Game' | 'Review' | 'Comment';
    targetId: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('Contenu inapproprié ou trompeur');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const detail = await gamesApi.getByIdOrSlug(slug);
        if (cancelled) return;
        setGame(detail);
        setSelectedImage(detail.bannerImageUrl || detail.coverImageUrl);
        setInspectedManifest(detail.latestManifest ?? null);

        const [versRes, revsRes, statsRes] = await Promise.allSettled([
          detail.versions?.length ? Promise.resolve(detail.versions) : versionsApi.listByGame(detail.id),
          reviewsApi.listByGame(detail.id),
          ecosystemApi.getGameStats(detail.slug || detail.id),
        ]);
        if (cancelled) return;
        if (versRes.status === 'fulfilled' && Array.isArray(versRes.value)) {
          setVersions(versRes.value);
        }
        if (revsRes.status === 'fulfilled' && Array.isArray(revsRes.value)) {
          setReviews(revsRes.value);
        }
        if (statsRes.status === 'fulfilled' && statsRes.value) {
          setGameStats(statsRes.value);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Jeu introuvable');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }
    if (slug) void load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (isLoading) {
    return (
      <div aria-busy="true" className="space-y-6">
        <div className="h-80 animate-pulse rounded-2xl bg-surface border border-border-subtle" />
        <div className="h-64 animate-pulse rounded-2xl bg-surface border border-border-subtle" />
      </div>
    );
  }

  if (error || !game) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-surface p-8 text-center">
        <h1 className="text-lg font-semibold text-ink-primary">Fiche de jeu indisponible</h1>
        <p className="mt-2 text-sm text-ink-secondary">{error || 'Ce jeu est introuvable.'}</p>
        <Link
          to="/discover"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Retour au catalogue</span>
        </Link>
      </div>
    );
  }

  const isFav = favoriteIds.includes(game.id) || Boolean(game.isFavorite);
  const canPlayWeb =
    Boolean(game.launchConfig?.canPlayInWeb) ||
    game.supportedPlatforms.includes('web') ||
    game.supportedRuntimes.some((r) => r === 'web' || r === 'html5');

  const localInstallation = installations.find((i) => i.gameId === game.id);
  const activeDownload = Object.values(downloads).find(
    (d) => d.gameId === game.id && d.state !== 'Installed' && d.state !== 'Failed',
  );
  const runningState = runningGames[game.id];
  const isRunning = Boolean(runningState?.isRunning);
  const desktopBuildTarget = resolveDesktopBuildTarget(game);

  const allGalleryImages = Array.from(
    new Set(
      [game.bannerImageUrl, game.coverImageUrl, ...(game.galleryImages ?? [])].filter(
        (u): u is string => Boolean(u),
      ),
    ),
  );

  const handleInstallOrUpdateDesktop = async () => {
    if (!desktopBuildTarget) {
      pushToast({
        tone: 'warning',
        title: 'Aucun build natif disponible',
        description: 'Aucune archive compilée pour votre plateforme n’est attachée à cette version.',
      });
      return;
    }
    try {
      await enqueueDownload({
        gameId: game.id,
        buildId: desktopBuildTarget.buildId,
        versionNumber: game.currentVersion,
        gameTitle: game.title,
        coverImageUrl: game.coverImageUrl,
        downloadUrl: desktopBuildTarget.downloadUrl,
        expectedSha256: desktopBuildTarget.sha256,
        totalBytes: desktopBuildTarget.sizeBytes,
        platform: desktopBuildTarget.platform,
        architecture: desktopBuildTarget.architecture,
        runtime: desktopBuildTarget.runtime,
        entryPoint: desktopBuildTarget.entryPoint,
        installRoot,
      });
      navigate('/downloads');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Téléchargement impossible',
        description: err instanceof Error ? err.message : 'Erreur IPC Desktop',
      });
    }
  };

  const handleLoadBuildManifest = async (buildId: string) => {
    try {
      const m = await buildsApi.getManifest(buildId);
      setInspectedManifest(m);
      pushToast({
        tone: 'info',
        title: 'Manifeste chargé',
        description: `game.manifest.json inspecté (v${m.version})`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Manifeste indisponible',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    setSubmittingReview(true);
    try {
      const created = await reviewsApi.create(game.id, {
        rating,
        title: reviewTitle.trim(),
        content: reviewContent.trim(),
      });
      setReviews((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      setReviewTitle('');
      setReviewContent('');
      pushToast({
        tone: 'success',
        title: 'Avis publié',
        description: 'Merci pour votre retour sur ce jeu.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Impossible de publier cet avis',
        description: err instanceof Error ? err.message : 'Erreur réseau',
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleAddComment = async (reviewId: string) => {
    const content = (commentInputs[reviewId] ?? '').trim();
    if (!content) return;
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      const created = await reviewsApi.addComment(reviewId, content);
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId ? { ...r, comments: [...(r.comments ?? []), created] } : r,
        ),
      );
      setCommentInputs((prev) => ({ ...prev, [reviewId]: '' }));
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Commentaire refusé',
        description: err instanceof Error ? err.message : 'Erreur réseau',
      });
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      await reviewsApi.remove(reviewId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      pushToast({ tone: 'info', title: 'Avis supprimé' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Suppression impossible',
        description: err instanceof Error ? err.message : 'Erreur réseau',
      });
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    if (!user) {
      navigate('/login');
      return;
    }
    setSubmittingReport(true);
    try {
      await reviewsApi.report({
        targetType: reportTarget.targetType,
        targetId: reportTarget.targetId,
        reason: reportReason,
        details: reportDetails.trim() || reportReason,
      });
      setReportTarget(null);
      setReportDetails('');
      pushToast({
        tone: 'success',
        title: 'Signalement transmis à la modération',
        description: 'Un modérateur examinera ce contenu.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Échec du signalement',
        description: err instanceof Error ? err.message : 'Erreur réseau',
      });
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/discover"
          className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Retour au catalogue</span>
        </Link>

        <button
          type="button"
          onClick={() =>
            setReportTarget({
              targetType: 'Game',
              targetId: game.id,
              label: game.title,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:text-red-300"
        >
          <Flag className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Signaler la fiche</span>
        </button>
      </div>

      {/* Main Header Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <div className="aspect-[16/9] overflow-hidden rounded-2xl border border-border-strong bg-base">
            <CoverImage
              src={selectedImage || game.coverImageUrl}
              alt={game.title}
              fallbackTitle={game.title}
              loading="eager"
              className="h-full w-full object-cover"
            />
          </div>

          {allGalleryImages.length > 1 ? (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {allGalleryImages.map((imgUrl) => (
                <button
                  key={imgUrl}
                  type="button"
                  onClick={() => setSelectedImage(imgUrl)}
                  aria-label="Afficher l'aperçu"
                  className={`h-16 w-28 shrink-0 overflow-hidden rounded-lg border transition-colors ${
                    selectedImage === imgUrl ? 'border-accent' : 'border-border-subtle opacity-75 hover:opacity-100'
                  }`}
                >
                  <CoverImage src={imgUrl} alt="" fallbackTitle={game.title} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface p-6 lg:col-span-5 space-y-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <DemoBadge isDemo={game.isDemoContent} />
              <PublicationStatusBadge status={game.status} />
              <span className="rounded-md bg-base px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                {game.primaryCategory}
              </span>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink-primary">
                {game.title}
              </h1>
              <p className="mt-1 text-xs text-ink-secondary">
                Développé par{' '}
                <Link
                  to={`/community?studio=${encodeURIComponent(game.developerSlug)}`}
                  className="font-medium text-accent-hover hover:underline"
                >
                  {game.developerName}
                </Link>
              </p>
            </div>

            <p className="text-sm leading-relaxed text-ink-secondary">{game.shortDescription}</p>

            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border-subtle bg-base p-4 text-xs">
              <div>
                <dt className="text-ink-muted">Version actuelle</dt>
                <dd className="mt-0.5 font-mono font-medium text-ink-primary">{game.currentVersion}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Taille totale</dt>
                <dd className="mt-0.5 font-mono font-medium text-ink-primary tabular-nums">
                  {formatBytes(game.totalSizeBytes)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Moteur / Framework</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">{game.engineOrFramework}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Langage</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">{game.programmingLanguage}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Note moyenne</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1 font-medium text-amber-300 tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" strokeWidth={1.75} aria-hidden="true" />
                  {Number(game.averageRating || 0).toFixed(1)} ({game.reviewsCount} avis)
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Lancements / Téléch.</dt>
                <dd className="mt-0.5 font-mono text-ink-primary tabular-nums">
                  {game.launchesCount} / {game.downloadsCount}
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              <p className="text-xs text-ink-muted">Systèmes et runtimes pris en charge</p>
              <div className="flex flex-wrap items-center gap-2">
                <PlatformBadges platforms={game.supportedPlatforms} />
                {game.supportedRuntimes.map((rt) => (
                  <RuntimeBadge key={rt} runtime={rt} />
                ))}
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="space-y-3 border-t border-border-subtle pt-4">
            {canPlayWeb ? (
              <button
                type="button"
                onClick={() =>
                  void launchWebGame(
                    {
                      id: game.id,
                      slug: game.slug,
                      title: game.title,
                      webLaunchUrl: game.launchConfig?.webLaunchUrl,
                      runtime: game.supportedRuntimes.includes('html5') ? 'html5' : 'web',
                    },
                    Boolean(user),
                  )
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
              >
                <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>Lancer dans le lecteur WebRuntime</span>
              </button>
            ) : null}

            {isDesktop ? (
              localInstallation ? (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => void requestNativeLaunch(localInstallation)}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60"
                    >
                      <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                      <span>
                        {isRunning
                          ? 'En cours d’exécution'
                          : localInstallation.updateAvailable
                            ? 'Jouer (MAJ dispo)'
                            : 'Jouer (Desktop)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void verifyOrRepair(localInstallation)}
                      title="Vérifier ou réparer l'empreinte SHA-256"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border-strong bg-elevated px-3.5 py-2.5 text-xs font-medium text-ink-primary hover:bg-surface-hover"
                    >
                      <Wrench className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>Réparer</span>
                    </button>
                  </div>

                  {localInstallation.updateAvailable ? (
                    <button
                      type="button"
                      onClick={() => void handleInstallOrUpdateDesktop()}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-xs font-semibold text-accent-hover"
                    >
                      <Download className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      <span>Mettre à jour vers {game.currentVersion}</span>
                    </button>
                  ) : null}
                </div>
              ) : activeDownload ? (
                <Link
                  to="/downloads"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent-soft px-4 py-2.5 text-sm font-semibold text-accent-hover"
                >
                  <Download className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  <span>Téléchargement en cours ({activeDownload.state})</span>
                </Link>
              ) : desktopBuildTarget ? (
                <button
                  type="button"
                  onClick={() => void handleInstallOrUpdateDesktop()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-elevated px-4 py-2.5 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-hover"
                >
                  <Download className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  <span>
                    Installer sur Desktop ({formatBytes(desktopBuildTarget.sizeBytes)})
                  </span>
                </button>
              ) : null
            ) : !canPlayWeb ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-border-strong bg-base p-3.5 text-xs text-ink-secondary">
                <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Ce titre nécessite un runtime natif. Ouvrez GameLauncher Desktop (Tauri 2) pour
                  le télécharger, vérifier son intégrité SHA-256 et l'exécuter localement.
                </span>
              </div>
            ) : null}

            <button
              type="button"
              onClick={async () => {
                await startDownloadTask(game.id);
                navigate('/downloads');
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/18 bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-white/[0.14]"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Télécharger l’archive dans DOWNLOAD CENTER (SHA-256)</span>
            </button>

            <button
              type="button"
              onClick={() =>
                void toggleFavorite(game).catch((err) =>
                  pushToast({
                    tone: 'error',
                    title: 'Action impossible',
                    description: err instanceof Error ? err.message : 'Connectez-vous d’abord.',
                  }),
                )
              }
              className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium transition-colors ${
                isFav
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-border-subtle bg-base text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Heart className="h-4 w-4" strokeWidth={1.75} fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
              <span>{isFav ? 'Dans vos favoris' : 'Ajouter aux favoris'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Detail Tabs */}
      <div className="border-b border-border-subtle flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Présentation détaillée' },
          {
            id: 'stats',
            label: `Statistiques & Sessions (${gameStats?.sessionsCount ?? 0})`,
          },
          { id: 'versions', label: `Versions & Manifeste (${versions.length})` },
          { id: 'reviews', label: `Avis & Commentaires (${reviews.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as 'overview' | 'stats' | 'versions' | 'reviews')}
            className={`border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'border-accent text-ink-primary'
                : 'border-transparent text-ink-secondary hover:text-ink-primary'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' ? (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-border-subtle bg-surface p-6 lg:col-span-8 space-y-4">
            <h2 className="text-base font-semibold text-ink-primary">À propos de {game.title}</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
              {game.description || game.shortDescription}
            </p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface p-6 lg:col-span-4 space-y-4">
            <h2 className="text-base font-semibold text-ink-primary">Garanties d'exécution</h2>
            <ul className="space-y-3 text-xs text-ink-secondary">
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
                <span>Manifeste `game.manifest.json` validé contre les traversées de chemin et injections.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" strokeWidth={1.75} aria-hidden="true" />
                <span>Somme de contrôle SHA-256 calculée et exposée sur chaque archive distribuée.</span>
              </li>
            </ul>
          </div>
        </section>
      ) : null}

      {activeTab === 'stats' && gameStats ? (
        <section className="space-y-6">
          <div className="liquid-glass-card rounded-2xl border border-white/14 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.08] px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-primary">
                  <BarChart3 className="h-3.5 w-3.5" />
                  STATISTIQUES PERSONNELLES SUR CE JEU
                </span>
                <h2 className="mt-1.5 text-lg font-bold text-ink-primary">
                  Activité & Télémétrie — {game.title}
                </h2>
              </div>

              <Link
                to="/statistics"
                className="rounded-xl border border-white/16 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-ink-primary hover:bg-white/[0.14]"
              >
                Ouvrir MY STATISTICS global →
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                <span className="block text-[11px] text-ink-muted">Temps total joué</span>
                <span className="mt-1 block font-mono text-lg font-bold text-ink-primary">
                  {formatDurationHuman(gameStats.totalEffectivePlaySeconds)}
                </span>
                <span className="text-[10px] text-ink-muted">
                  Source : Calculé par le launcher
                </span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                <span className="block text-[11px] text-ink-muted">Lancements & Sessions</span>
                <span className="mt-1 block font-mono text-lg font-bold text-ink-primary">
                  {gameStats.launchesCount} / {gameStats.sessionsCount}
                </span>
                <span className="text-[10px] text-ink-muted">
                  Moy. : {formatDurationHuman(gameStats.averageSessionSeconds)}
                </span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                <span className="block text-[11px] text-ink-muted">Meilleure session</span>
                <span className="mt-1 block font-mono text-lg font-bold text-ink-primary">
                  {formatDurationHuman(gameStats.bestSessionSeconds)}
                </span>
                <span className="text-[10px] text-ink-muted">
                  Cette sem. : {formatDurationHuman(gameStats.playTimeThisWeekSeconds)}
                </span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                <span className="block text-[11px] text-ink-muted">Ce mois vs Mois dernier</span>
                <span className="mt-1 block font-mono text-base font-bold text-ink-primary">
                  {formatDurationHuman(gameStats.playTimeThisMonthSeconds)}
                </span>
                <span className="text-[10px] text-ink-muted">
                  Mois préc. : {formatDurationHuman(gameStats.playTimeLastMonthSeconds)}
                </span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                <span className="block text-[11px] text-ink-muted">1ère / Dernière session</span>
                <span className="mt-1 block font-mono text-xs font-semibold text-ink-primary">
                  {gameStats.firstPlayedAt
                    ? new Date(gameStats.firstPlayedAt).toLocaleDateString('fr-FR')
                    : '—'}{' '}
                  →{' '}
                  {gameStats.lastPlayedAt
                    ? new Date(gameStats.lastPlayedAt).toLocaleDateString('fr-FR')
                    : '—'}
                </span>
              </div>
            </div>

            {/* Game Telemetry vs Launcher Computed Distinction */}
            {gameStats.gameTelemetryAvailable ? (
              <div className="rounded-xl border border-white/14 bg-white/[0.04] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-ink-primary">
                    TÉLÉMÉTRIE DIRECTE DU JEU (game_telemetry) — Progression :{' '}
                    {gameStats.completionPercent ?? 0}%
                  </span>
                  <span className="font-mono text-xs text-ink-secondary">
                    {gameStats.achievements?.filter((a) => a.unlocked).length ?? 0} /{' '}
                    {gameStats.achievements?.length ?? 0} succès débloqués
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {gameStats.achievements?.map((ach) => (
                    <div
                      key={ach.id}
                      className={`rounded-xl border p-3 text-xs ${
                        ach.unlocked
                          ? 'border-white/24 bg-white/[0.08] text-ink-primary'
                          : 'border-white/10 bg-black/20 text-ink-muted opacity-70'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>{ach.title}</span>
                        <span className="font-mono text-[10px]">
                          {ach.unlocked ? 'DÉBLOQUÉ' : 'VERROUILLÉ'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-ink-secondary">{ach.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-white/12 bg-black/25 p-4 text-xs text-ink-secondary">
                <ShieldAlert className="h-5 w-5 shrink-0 text-ink-muted" />
                <div>
                  <div className="font-semibold text-ink-primary">
                    Télémétrie interne non exposée par ce moteur de jeu
                  </div>
                  <p className="text-ink-muted">
                    Conformément à la règle d’intégrité statistique, aucune donnée de progression ou de trophée n’est fabriquée. Seules les métriques réelles mesurées par le launcher sont affichées.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {activeTab === 'versions' ? (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <h2 className="text-base font-semibold text-ink-primary">Historique des versions</h2>
            {versions.length === 0 ? (
              <div className="rounded-xl border border-border-subtle bg-surface p-6 text-sm text-ink-secondary">
                Aucune version enregistrée.
              </div>
            ) : (
              versions.map((ver) => (
                <div
                  key={ver.id}
                  className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-semibold text-ink-primary">
                        v{ver.versionNumber}
                      </span>
                      <PublicationStatusBadge status={ver.status} />
                    </div>
                    <span className="text-xs text-ink-muted">{formatDate(ver.publishedAt || ver.createdAt)}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-ink-secondary">{ver.changelog}</p>

                  {ver.builds?.length ? (
                    <div className="space-y-2 border-t border-border-subtle pt-3">
                      {ver.builds.map((b) => (
                        <div
                          key={b.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-base px-3 py-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <span className="font-mono font-medium text-ink-primary">
                              {b.platform}/{b.architecture} • {b.runtime} • {b.entryPoint}
                            </span>
                            <p className="font-mono text-[11px] text-ink-muted">
                              SHA-256 : {b.sha256.slice(0, 24)}... ({formatBytes(b.sizeBytes)})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleLoadBuildManifest(b.id)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-elevated px-2.5 py-1 text-xs text-ink-primary hover:bg-surface-hover"
                          >
                            <FileJson className="h-3.5 w-3.5 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
                            <span>Inspecter manifeste</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 lg:col-span-5">
            <h2 className="text-base font-semibold text-ink-primary">
              Inspecteur `game.manifest.json`
            </h2>
            <div className="rounded-xl border border-border-subtle bg-surface p-4">
              {inspectedManifest ? (
                <pre className="max-h-[420px] overflow-auto rounded-lg bg-canvas p-4 font-mono text-xs text-emerald-300">
                  {JSON.stringify(inspectedManifest, null, 2)}
                </pre>
              ) : (
                <p className="text-xs text-ink-secondary">
                  Sélectionnez « Inspecter manifeste » sur un build pour visualiser son descripteur
                  d'exécution validé.
                </p>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {activeTab === 'reviews' ? (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <form
              onSubmit={(e) => void handleSubmitReview(e)}
              className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4"
            >
              <h2 className="text-base font-semibold text-ink-primary">Publier un avis</h2>
              <div>
                <span className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Note globale ({rating}/5)
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((starVal) => (
                    <button
                      key={starVal}
                      type="button"
                      aria-label={`Noter ${starVal} sur 5`}
                      onClick={() => setRating(starVal)}
                      className="rounded-md p-1.5 hover:bg-elevated"
                    >
                      <Star
                        className={`h-5 w-5 ${
                          starVal <= rating ? 'fill-amber-400 text-amber-400' : 'text-ink-muted'
                        }`}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="review-title" className="block text-xs font-medium text-ink-secondary mb-1">
                  Titre de l'avis
                </label>
                <input
                  id="review-title"
                  type="text"
                  required
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Synthèse de votre expérience"
                  className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                />
              </div>

              <div>
                <label htmlFor="review-body" className="block text-xs font-medium text-ink-secondary mb-1">
                  Votre retour détaillé
                </label>
                <textarea
                  id="review-body"
                  rows={4}
                  required
                  value={reviewContent}
                  onChange={(e) => setReviewContent(e.target.value)}
                  placeholder="Gameplay, fluidité du runtime, stabilité..."
                  className="w-full rounded-lg border border-border-subtle bg-base p-3 text-sm text-ink-primary"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {submittingReview ? 'Envoi...' : user ? 'Publier mon avis' : 'Se connecter pour noter'}
              </button>
            </form>
          </div>

          <div className="space-y-4 lg:col-span-7">
            {reviews.length === 0 ? (
              <div className="rounded-xl border border-border-subtle bg-surface p-8 text-center text-sm text-ink-secondary">
                Aucun avis publié sur ce jeu pour le moment.
              </div>
            ) : (
              reviews.map((rev) => {
                const canDelete =
                  user &&
                  (user.id === rev.userId ||
                    user.userName === rev.authorUserName ||
                    hasAnyRole(['Moderator', 'Administrator', 'SuperAdmin']));

                return (
                  <article
                    key={rev.id}
                    className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/u/${encodeURIComponent(rev.authorUserName)}`}
                            className="text-sm font-semibold text-ink-primary hover:text-accent-hover"
                          >
                            {rev.authorDisplayName || rev.authorUserName}
                          </Link>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" strokeWidth={1.75} aria-hidden="true" />
                            {rev.rating}/5
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-muted">{formatDate(rev.createdAt)}</p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              targetType: 'Review',
                              targetId: rev.id,
                              label: `Avis de ${rev.authorDisplayName || rev.authorUserName}`,
                            })
                          }
                          aria-label={`Signaler l'avis de ${rev.authorUserName}`}
                          className="rounded-md p-1.5 text-ink-muted hover:bg-elevated hover:text-amber-300"
                        >
                          <Flag className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        {canDelete ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteReview(rev.id)}
                            aria-label={`Supprimer l'avis de ${rev.authorUserName}`}
                            className="rounded-md p-1.5 text-ink-muted hover:bg-red-500/15 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <h3 className="text-sm font-semibold text-ink-primary">{rev.title}</h3>
                    <p className="text-xs leading-relaxed text-ink-secondary">{rev.content}</p>

                    {/* Comments */}
                    {rev.comments?.length ? (
                      <div className="space-y-2 border-t border-border-subtle pt-3 pl-3">
                        {rev.comments.map((c) => (
                          <div key={c.id} className="rounded-lg bg-base p-2.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-medium text-ink-primary">
                                {c.authorDisplayName || c.authorUserName}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setReportTarget({
                                    targetType: 'Comment',
                                    targetId: c.id,
                                    label: `Commentaire de ${c.authorUserName}`,
                                  })
                                }
                                className="text-[11px] text-ink-muted hover:text-amber-300"
                              >
                                Signaler
                              </button>
                            </div>
                            <p className="mt-1 text-ink-secondary">{c.content}</p>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {user ? (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={commentInputs[rev.id] ?? ''}
                          onChange={(e) =>
                            setCommentInputs((prev) => ({ ...prev, [rev.id]: e.target.value }))
                          }
                          aria-label="Répondre à cet avis"
                          placeholder="Répondre à cet avis..."
                          className="h-8 flex-1 rounded-lg border border-border-subtle bg-base px-3 text-xs text-ink-primary"
                        />
                        <button
                          type="button"
                          onClick={() => void handleAddComment(rev.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-elevated px-3 py-1 text-xs font-medium text-ink-primary hover:bg-surface-hover"
                        >
                          <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Commenter</span>
                        </button>
                      </div>
                    ) : null}
                  </article>
                );
              })
            )}
          </div>
        </section>
      ) : null}

      {/* Report Modal */}
      <ModalDialog
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title="Signaler un contenu à la modération"
        description={reportTarget ? `Cible : ${reportTarget.label}` : undefined}
      >
        <form onSubmit={(e) => void handleSubmitReport(e)} className="space-y-4">
          <div>
            <label htmlFor="report-reason" className="block text-xs font-medium text-ink-secondary mb-1">
              Motif principal
            </label>
            <select
              id="report-reason"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
            >
              <option value="Contenu inapproprié ou trompeur">Contenu inapproprié ou trompeur</option>
              <option value="Suspicion de fichier malveillant">Suspicion de fichier malveillant</option>
              <option value="Spam ou harcèlement">Spam ou harcèlement</option>
              <option value="Violation de droits d'auteur">Violation de droits d'auteur</option>
            </select>
          </div>

          <div>
            <label htmlFor="report-details" className="block text-xs font-medium text-ink-secondary mb-1">
              Précisions factuelles
            </label>
            <textarea
              id="report-details"
              rows={3}
              required
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Décrivez le problème constaté..."
              className="w-full rounded-lg border border-border-subtle bg-base p-3 text-sm text-ink-primary"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReportTarget(null)}
              className="rounded-lg border border-border-subtle bg-elevated px-4 py-2 text-sm text-ink-primary"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submittingReport}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast"
            >
              {submittingReport ? 'Envoi...' : 'Envoyer le signalement'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
