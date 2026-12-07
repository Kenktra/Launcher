import { type ChangeEvent, type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  FileArchive,
  FileJson,
  FolderPlus,
  ImagePlus,
  Layers,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CategoryDto,
  DeveloperProfileDto,
  GameDetailDto,
  GameVersionDto,
} from '@shared/contracts';
import type { CpuArchitecture, RuntimeKind, TargetPlatform } from '@shared/types';
import {
  buildsApi,
  categoriesApi,
  developersApi,
  gamesApi,
  uploadsApi,
  versionsApi,
} from '@/api/endpoints';
import { CoverImage } from '@/components/ui/CoverImage';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import {
  DemoBadge,
  PlatformBadges,
  PublicationStatusBadge,
  RuntimeBadge,
} from '@/components/ui/PlatformBadges';
import { formatBytes, formatDate } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';

const ALL_PLATFORMS: TargetPlatform[] = ['web', 'windows', 'linux', 'macos'];
const ALL_ARCHITECTURES: CpuArchitecture[] = ['x64', 'arm64', 'any'];
const ALL_RUNTIMES: RuntimeKind[] = [
  'web',
  'html5',
  'native',
  'dotnet',
  'unity',
  'godot',
  'java',
  'python',
];

const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

type StudioWorkspaceTab = 'metadata' | 'versions' | 'moderation' | 'analytics';

export function DeveloperPage() {
  const user = useAuthStore((s) => s.user);
  const hasAnyRole = useAuthStore((s) => s.hasAnyRole);
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const pushToast = useToastStore((s) => s.pushToast);

  const [studioActivatedSession, setStudioActivatedSession] = useState<DeveloperProfileDto | null>(
    null,
  );
  const isDeveloperOrAbove =
    hasAnyRole(['Developer', 'Administrator', 'SuperAdmin']) || Boolean(studioActivatedSession);

  // Onboarding state (/api/developers/become-developer)
  const [studioName, setStudioName] = useState('');
  const [studioBio, setStudioBio] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [activatingStudio, setActivatingStudio] = useState(false);

  // Studio catalog & categories
  const [myGames, setMyGames] = useState<GameDetailDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<string | 'new'>('new');
  const [workspaceTab, setWorkspaceTab] = useState<StudioWorkspaceTab>('metadata');
  const [isLoadingGames, setIsLoadingGames] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Game form state (/api/games)
  const [title, setTitle] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState('');
  const [programmingLanguage, setProgrammingLanguage] = useState('TypeScript');
  const [engineOrFramework, setEngineOrFramework] = useState('HTML5 Canvas');
  const [supportedPlatforms, setSupportedPlatforms] = useState<TargetPlatform[]>(['web']);
  const [supportedRuntimes, setSupportedRuntimes] = useState<RuntimeKind[]>(['web', 'html5']);
  const [savingGame, setSavingGame] = useState(false);
  const [uploadingMediaSlot, setUploadingMediaSlot] = useState<
    'cover' | 'banner' | 'gallery' | null
  >(null);
  const [gameToDelete, setGameToDelete] = useState<GameDetailDto | null>(null);
  const [deletingGame, setDeletingGame] = useState(false);

  // Versions & Builds state (/api/versions & /api/builds)
  const [versions, setVersions] = useState<GameVersionDto[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [versionNumber, setVersionNumber] = useState('1.0.0');
  const [changelog, setChangelog] = useState('');
  const [manifestJson, setManifestJson] = useState('');
  const [creatingVersion, setCreatingVersion] = useState(false);

  // Build .zip upload state
  const [targetVersionId, setTargetVersionId] = useState('');
  const [buildPlatform, setBuildPlatform] = useState<TargetPlatform>('web');
  const [buildArchitecture, setBuildArchitecture] = useState<CpuArchitecture>('any');
  const [buildRuntime, setBuildRuntime] = useState<RuntimeKind>('web');
  const [buildEntryPoint, setBuildEntryPoint] = useState('index.html');
  const [buildZipFile, setBuildZipFile] = useState<File | null>(null);
  const [uploadingBuild, setUploadingBuild] = useState(false);
  const [submittingVersionId, setSubmittingVersionId] = useState<string | null>(null);

  const selectedGame = useMemo(
    () => (selectedGameId === 'new' ? null : myGames.find((g) => g.id === selectedGameId) ?? null),
    [myGames, selectedGameId],
  );

  const populateFormFromGame = (game: GameDetailDto | null, availableCategories: CategoryDto[]) => {
    if (!game) {
      setTitle('');
      setShortDescription('');
      setDescription('');
      setCoverImageUrl('');
      setBannerImageUrl('');
      setGalleryImages([]);
      setSelectedCategorySlug(availableCategories[0]?.slug || availableCategories[0]?.name || 'action');
      setProgrammingLanguage('TypeScript');
      setEngineOrFramework('HTML5 Canvas');
      setSupportedPlatforms(['web']);
      setSupportedRuntimes(['web', 'html5']);
      setVersions([]);
      setTargetVersionId('');
      return;
    }

    setTitle(game.title);
    setShortDescription(game.shortDescription);
    setDescription(game.description || game.shortDescription);
    setCoverImageUrl(game.coverImageUrl);
    setBannerImageUrl(game.bannerImageUrl ?? '');
    setGalleryImages(Array.isArray(game.galleryImages) ? game.galleryImages : []);

    const matchedCategory = availableCategories.find(
      (c) =>
        c.slug.toLowerCase() === (game.primaryCategory || '').toLowerCase() ||
        c.name.toLowerCase() === (game.primaryCategory || '').toLowerCase(),
    );
    setSelectedCategorySlug(
      matchedCategory?.slug || game.primaryCategory || availableCategories[0]?.slug || 'action',
    );
    setProgrammingLanguage(game.programmingLanguage || 'TypeScript');
    setEngineOrFramework(game.engineOrFramework || 'HTML5 Canvas');
    setSupportedPlatforms(
      game.supportedPlatforms?.length ? [...game.supportedPlatforms] : ['web'],
    );
    setSupportedRuntimes(
      game.supportedRuntimes?.length ? [...game.supportedRuntimes] : ['web'],
    );
  };

  const loadStudioWorkspace = async (preferredGameId?: string) => {
    setIsLoadingGames(true);
    setLoadError(null);
    try {
      const [gamesRes, catsRes] = await Promise.allSettled([
        developersApi.getMyGames(),
        categoriesApi.list(),
      ]);

      const fetchedCats =
        catsRes.status === 'fulfilled' && Array.isArray(catsRes.value) ? catsRes.value : [];
      setCategories(fetchedCats);

      if (gamesRes.status === 'rejected') {
        throw gamesRes.reason instanceof Error
          ? gamesRes.reason
          : new Error('Impossible de charger les jeux du studio.');
      }

      const list = Array.isArray(gamesRes.value) ? gamesRes.value : [];
      setMyGames(list);

      const nextTargetId =
        preferredGameId && list.some((g) => g.id === preferredGameId)
          ? preferredGameId
          : selectedGameId !== 'new' && list.some((g) => g.id === selectedGameId)
            ? selectedGameId
            : list[0]?.id ?? 'new';

      setSelectedGameId(nextTargetId);
      const activeGame = nextTargetId === 'new' ? null : list.find((g) => g.id === nextTargetId) ?? null;
      populateFormFromGame(activeGame, fetchedCats);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Erreur lors du chargement du portail développeur.',
      );
    } finally {
      setIsLoadingGames(false);
    }
  };

  const loadVersionsForGame = async (game: GameDetailDto) => {
    setLoadingVersions(true);
    try {
      const list = await versionsApi.listByGame(game.id);
      const safe = Array.isArray(list) ? list : game.versions ?? [];
      setVersions(safe);
      setTargetVersionId((prev) =>
        prev && safe.some((v) => v.id === prev) ? prev : safe[0]?.id ?? '',
      );
    } catch {
      const fallback = Array.isArray(game.versions) ? game.versions : [];
      setVersions(fallback);
      setTargetVersionId(fallback[0]?.id ?? '');
    } finally {
      setLoadingVersions(false);
    }
  };

  useEffect(() => {
    if (isDeveloperOrAbove) {
      void loadStudioWorkspace();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDeveloperOrAbove]);

  useEffect(() => {
    if (selectedGame) {
      populateFormFromGame(selectedGame, categories);
      void loadVersionsForGame(selectedGame);
    } else if (selectedGameId === 'new') {
      populateFormFromGame(null, categories);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGameId]);

  const handleActivateStudio = async (e: FormEvent) => {
    e.preventDefault();
    if (studioName.trim().length < 2) {
      pushToast({
        tone: 'warning',
        title: 'Nom du studio requis',
        description: 'Saisissez au moins 2 caractères pour identifier votre studio.',
      });
      return;
    }
    setActivatingStudio(true);
    try {
      const profile = await developersApi.becomeDeveloper({
        studioName: studioName.trim(),
        bio: studioBio.trim(),
        websiteUrl: websiteUrl.trim() || undefined,
      });
      setStudioActivatedSession(profile);
      await refreshMe();
      pushToast({
        tone: 'success',
        title: `Studio « ${profile.studioName} » activé`,
        description: 'Votre espace de création et de publication est prêt.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Activation refusée',
        description: err instanceof Error ? err.message : 'Erreur serveur',
      });
    } finally {
      setActivatingStudio(false);
    }
  };

  const togglePlatform = (plat: TargetPlatform) => {
    setSupportedPlatforms((prev) => {
      if (prev.includes(plat)) {
        return prev.length > 1 ? prev.filter((p) => p !== plat) : prev;
      }
      return [...prev, plat];
    });
  };

  const toggleRuntime = (rt: RuntimeKind) => {
    setSupportedRuntimes((prev) => {
      if (prev.includes(rt)) {
        return prev.length > 1 ? prev.filter((r) => r !== rt) : prev;
      }
      return [...prev, rt];
    });
  };

  const handleUploadImage = async (
    e: ChangeEvent<HTMLInputElement>,
    slot: 'cover' | 'banner' | 'gallery',
  ) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    setUploadingMediaSlot(slot);
    try {
      const folder = slot === 'cover' ? 'covers' : slot === 'banner' ? 'banners' : 'gallery';
      const uploadedUrls: string[] = [];
      for (const file of files) {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error(`Le fichier "${file.name}" dépasse la limite de 10 Mo.`);
        }
        const res = await uploadsApi.uploadImage(file, folder);
        uploadedUrls.push(res.url);
      }

      if (slot === 'cover' && uploadedUrls[0]) {
        setCoverImageUrl(uploadedUrls[0]);
      } else if (slot === 'banner' && uploadedUrls[0]) {
        setBannerImageUrl(uploadedUrls[0]);
      } else if (slot === 'gallery') {
        setGalleryImages((prev) => Array.from(new Set([...prev, ...uploadedUrls])));
      }

      pushToast({
        tone: 'success',
        title: 'Média téléversé sur le stockage S3',
        description: `${uploadedUrls.length} image(s) vérifiée(s) et enregistrée(s).`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Échec du téléversement image',
        description: err instanceof Error ? err.message : 'Format PNG, JPEG ou WEBP requis.',
      });
    } finally {
      setUploadingMediaSlot(null);
      e.target.value = '';
    }
  };

  const handleSaveGame = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !shortDescription.trim()) {
      pushToast({
        tone: 'warning',
        title: 'Champs obligatoires manquants',
        description: 'Veuillez renseigner le titre et le résumé du jeu.',
      });
      return;
    }

    const chosenCat = categories.find(
      (c) => c.slug === selectedCategorySlug || c.name === selectedCategorySlug,
    );
    const categorySlug = chosenCat?.slug || selectedCategorySlug || 'action';
    const primaryCategoryName = chosenCat?.name || selectedCategorySlug || 'Action';
    const effectiveCover = coverImageUrl.trim() || '/assets/covers/nebula-vanguard.png';

    setSavingGame(true);
    try {
      const payload = {
        title: title.trim(),
        shortDescription: shortDescription.trim(),
        description: description.trim() || shortDescription.trim(),
        coverImageUrl: effectiveCover,
        bannerImageUrl: bannerImageUrl.trim() || null,
        galleryImages,
        primaryCategory: primaryCategoryName,
        categories: [primaryCategoryName],
        categorySlugs: [categorySlug],
        programmingLanguage: programmingLanguage.trim() || 'TypeScript',
        engineOrFramework: engineOrFramework.trim() || 'HTML5 Canvas',
        supportedPlatforms,
        supportedRuntimes,
      };

      if (selectedGameId === 'new') {
        const created = await gamesApi.create(payload);
        pushToast({
          tone: 'success',
          title: `Fiche « ${created.title} » créée`,
          description: 'Créez maintenant une version SemVer et téléversez votre archive .zip.',
        });
        await loadStudioWorkspace(created.id);
        setWorkspaceTab('versions');
      } else {
        const updated = await gamesApi.update(selectedGameId, payload);
        pushToast({
          tone: 'success',
          title: 'Fiche mise à jour',
          description: `Les métadonnées de « ${updated.title} » ont été enregistrées.`,
        });
        await loadStudioWorkspace(updated.id);
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Enregistrement refusé',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setSavingGame(false);
    }
  };

  const handleConfirmDeleteGame = async () => {
    if (!gameToDelete) return;
    setDeletingGame(true);
    try {
      await gamesApi.remove(gameToDelete.id);
      pushToast({
        tone: 'info',
        title: `Fiche « ${gameToDelete.title} » supprimée`,
      });
      setGameToDelete(null);
      setSelectedGameId('new');
      await loadStudioWorkspace();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Suppression impossible',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setDeletingGame(false);
    }
  };

  const handleGenerateManifestTemplate = () => {
    const slugId = selectedGame?.slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'mon-jeu';
    const template = {
      manifestVersion: 1,
      gameId: slugId,
      name: selectedGame?.title || title || 'Mon Jeu',
      version: versionNumber || '1.0.0',
      developer: user?.displayName || user?.userName || 'Studio',
      description: shortDescription || 'Build distribué via GameLauncher',
      targets: [
        {
          platform: buildPlatform,
          architecture: buildArchitecture,
          runtime: buildRuntime,
          entryPoint: buildEntryPoint || 'index.html',
          arguments: [],
        },
      ],
    };
    setManifestJson(JSON.stringify(template, null, 2));
  };

  const handleCreateVersion = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedGame) return;

    const cleanVer = versionNumber.trim();
    if (!SEMVER_REGEX.test(cleanVer)) {
      pushToast({
        tone: 'warning',
        title: 'Format SemVer invalide',
        description: 'Utilisez le format majeur.mineur.correctif (ex. 1.0.0 ou 1.2.0-beta.1).',
      });
      return;
    }

    if (manifestJson.trim()) {
      try {
        JSON.parse(manifestJson);
      } catch {
        pushToast({
          tone: 'error',
          title: 'JSON du manifeste invalide',
          description: 'Corrigez la syntaxe JSON de game.manifest.json avant de continuer.',
        });
        return;
      }
    }

    setCreatingVersion(true);
    try {
      const created = await versionsApi.create(selectedGame.id, {
        versionNumber: cleanVer,
        changelog: changelog.trim() || `Version ${cleanVer}`,
        manifestJson: manifestJson.trim() || undefined,
      });
      setChangelog('');
      await loadVersionsForGame(selectedGame);
      setTargetVersionId(created.id);
      pushToast({
        tone: 'success',
        title: `Version v${created.versionNumber} créée`,
        description: 'Associez maintenant une ou plusieurs archives .zip à cette version.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Création de version refusée',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setCreatingVersion(false);
    }
  };

  const handleUploadBuildZip = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedGame || !targetVersionId) {
      pushToast({
        tone: 'warning',
        title: 'Sélectionnez une version',
        description: 'Créez ou choisissez une version SemVer avant de téléverser une archive.',
      });
      return;
    }
    if (!buildZipFile) {
      pushToast({
        tone: 'warning',
        title: 'Archive .zip manquante',
        description: 'Sélectionnez une archive .zip contenant les fichiers du build.',
      });
      return;
    }
    if (!buildZipFile.name.toLowerCase().endsWith('.zip')) {
      pushToast({
        tone: 'error',
        title: 'Extension non autorisée',
        description: 'Seules les archives au format .zip sont acceptées par le scanner anti-Zip-Slip.',
      });
      return;
    }
    if (!buildEntryPoint.trim() || buildEntryPoint.includes('..')) {
      pushToast({
        tone: 'error',
        title: "Point d'entrée invalide",
        description: "Indiquez un chemin relatif sain dans l'archive (ex. index.html ou Game.exe).",
      });
      return;
    }

    setUploadingBuild(true);
    try {
      const uploaded = await buildsApi.uploadBuild(targetVersionId, {
        file: buildZipFile,
        platform: buildPlatform,
        architecture: buildArchitecture,
        runtime: buildRuntime,
        entryPoint: buildEntryPoint.trim(),
      });
      setBuildZipFile(null);
      await loadVersionsForGame(selectedGame);
      await loadStudioWorkspace(selectedGame.id);
      pushToast({
        tone: 'success',
        title: 'Build analysé et stocké avec succès',
        description: `SHA-256 : ${uploaded.sha256.slice(0, 18)}... (${formatBytes(uploaded.sizeBytes)})`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: "Échec de l'envoi du build",
        description: err instanceof Error ? err.message : 'Archive rejetée par le validateur',
      });
    } finally {
      setUploadingBuild(false);
    }
  };

  const handleSubmitForModeration = async (ver: GameVersionDto) => {
    if (!selectedGame) return;
    setSubmittingVersionId(ver.id);
    try {
      const updated = await versionsApi.submit(ver.id);
      await loadVersionsForGame(selectedGame);
      await loadStudioWorkspace(selectedGame.id);
      pushToast({
        tone: 'success',
        title: `Version v${updated.versionNumber} soumise en modération`,
        description:
          'Votre publication est désormais au statut PendingReview et sera examinée par un modérateur.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Soumission refusée',
        description:
          err instanceof Error
            ? err.message
            : 'Vérifiez qu’au moins un build .zip valide est attaché à cette version.',
      });
    } finally {
      setSubmittingVersionId(null);
    }
  };

  const handlePublishApprovedVersion = async (ver: GameVersionDto) => {
    if (!selectedGame) return;
    setSubmittingVersionId(ver.id);
    try {
      const published = await versionsApi.publish(ver.id);
      await loadVersionsForGame(selectedGame);
      await loadStudioWorkspace(selectedGame.id);
      pushToast({
        tone: 'success',
        title: `Version v${published.versionNumber} publiée`,
        description: 'Le jeu est désormais accessible dans le catalogue public.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Publication impossible',
        description: err instanceof Error ? err.message : 'Approbation modérateur requise',
      });
    } finally {
      setSubmittingVersionId(null);
    }
  };

  // Studio aggregated analytics
  const studioStats = useMemo(() => {
    const totalGames = myGames.length;
    const publishedCount = myGames.filter((g) => g.status === 'Published').length;
    const pendingCount = myGames.filter((g) => g.status === 'PendingReview').length;
    const rejectedCount = myGames.filter((g) => g.status === 'Rejected').length;
    const totalDownloads = myGames.reduce((acc, g) => acc + (g.downloadsCount || 0), 0);
    const totalLaunches = myGames.reduce((acc, g) => acc + (g.launchesCount || 0), 0);
    const ratedGames = myGames.filter((g) => (g.reviewsCount || 0) > 0);
    const avgRating =
      ratedGames.length > 0
        ? ratedGames.reduce((acc, g) => acc + (g.averageRating || 0), 0) / ratedGames.length
        : 0;
    return {
      totalGames,
      publishedCount,
      pendingCount,
      rejectedCount,
      totalDownloads,
      totalLaunches,
      avgRating,
    };
  }, [myGames]);

  // 1. Onboarding view when simple Member has not yet activated Developer studio
  if (!isDeveloperOrAbove) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="rounded-2xl border border-border-strong bg-surface p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-accent/40 bg-accent-soft text-accent-hover">
              <Code2 className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
                Activer votre studio Développeur
              </h1>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Passez gratuitement du statut Membre au rôle Développeur pour créer vos fiches de
                jeux, téléverser vos archives `.zip` vérifiées par SHA-256 et les soumettre au
                workflow officiel de modération.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border-subtle bg-base p-4 space-y-1">
              <p className="text-xs font-semibold text-ink-primary">1. Multi-runtimes</p>
              <p className="text-xs text-ink-secondary">
                Distribuez des jeux HTML5/WebGL jouables dans le navigateur ou des binaires Desktop.
              </p>
            </div>
            <div className="rounded-xl border border-border-subtle bg-base p-4 space-y-1">
              <p className="text-xs font-semibold text-ink-primary">2. Sécurité SHA-256</p>
              <p className="text-xs text-ink-secondary">
                Chaque archive `.zip` est contrôlée contre Zip-Slip et signée par empreinte SHA-256.
              </p>
            </div>
            <div className="rounded-xl border border-border-subtle bg-base p-4 space-y-1">
              <p className="text-xs font-semibold text-ink-primary">3. Modération claire</p>
              <p className="text-xs text-ink-secondary">
                Suivez l'état Draft, PendingReview, Rejected (avec motif) et Published en temps réel.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleActivateStudio(e)} className="space-y-4 border-t border-border-subtle pt-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="onboard-studio-name" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Nom public du studio ou créateur
                </label>
                <input
                  id="onboard-studio-name"
                  type="text"
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="Ex: Studio Nova Interactive"
                  className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                />
              </div>

              <div>
                <label htmlFor="onboard-studio-url" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Site officiel ou dépôt (optionnel)
                </label>
                <input
                  id="onboard-studio-url"
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://studio-exemple.fr"
                  className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                />
              </div>
            </div>

            <div>
              <label htmlFor="onboard-studio-bio" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Présentation du studio
              </label>
              <textarea
                id="onboard-studio-bio"
                rows={3}
                required
                value={studioBio}
                onChange={(e) => setStudioBio(e.target.value)}
                placeholder="Décrivez vos univers de jeu, moteurs utilisés et philosophie de création..."
                className="w-full rounded-lg border border-border-subtle bg-base p-3 text-sm text-ink-primary"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={activatingStudio}
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                <Rocket className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>
                  {activatingStudio
                    ? 'Activation en cours...'
                    : 'Activer mon studio Développeur'}
                </span>
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  // 2. Full Developer Studio Portal
  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-accent/40 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-medium text-accent-contrast">
              <Code2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Portail Studio
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary">
            Espace Développeur & Publication
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Gérez vos fiches de jeux, versions SemVer, archives `.zip` multi-plateformes et soumissions en modération.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadStudioWorkspace(selectedGame?.id)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3.5 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-elevated"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Actualiser</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedGameId('new');
              setWorkspaceTab('metadata');
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Nouveau jeu</span>
          </button>
        </div>
      </div>

      {/* Studio KPI Strip */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <p className="text-xs text-ink-muted">Projets du studio</p>
          <p className="mt-1 text-2xl font-semibold text-ink-primary tabular-nums">
            {studioStats.totalGames}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <p className="text-xs text-ink-muted">Publiés</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-400 tabular-nums">
            {studioStats.publishedCount}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <p className="text-xs text-ink-muted">En modération</p>
          <p className="mt-1 text-2xl font-semibold text-amber-300 tabular-nums">
            {studioStats.pendingCount}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <p className="text-xs text-ink-muted">Téléchargements</p>
          <p className="mt-1 text-2xl font-semibold text-ink-primary tabular-nums">
            {studioStats.totalDownloads}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <p className="text-xs text-ink-muted">Lancements</p>
          <p className="mt-1 text-2xl font-semibold text-accent-secondary-hover tabular-nums">
            {studioStats.totalLaunches}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <p className="text-xs text-ink-muted">Note moyenne</p>
          <p className="mt-1 text-2xl font-semibold text-ink-primary tabular-nums">
            {studioStats.avgRating > 0 ? studioStats.avgRating.toFixed(1) : '—'}
          </p>
        </div>
      </section>

      {loadError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-500/35 bg-red-500/10 p-4 text-sm text-red-200"
        >
          {loadError}
        </div>
      ) : null}

      {/* Main Split: Left Studio Games List | Right Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Studio Games Selector */}
        <aside className="space-y-3 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink-primary">
              Mes jeux ({myGames.length})
            </h2>
          </div>

          {isLoadingGames ? (
            <div className="space-y-2.5">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-20 animate-pulse rounded-xl border border-border-subtle bg-surface"
                />
              ))}
            </div>
          ) : myGames.length === 0 ? (
            <div className="rounded-xl border border-border-subtle bg-surface p-6 text-center space-y-2">
              <FolderPlus className="mx-auto h-7 w-7 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
              <p className="text-xs font-medium text-ink-primary">
                Aucune fiche de jeu enregistrée
              </p>
              <p className="text-xs text-ink-secondary">
                Remplissez le formulaire ci-contre pour créer votre premier titre.
              </p>
            </div>
          ) : (
            <ul role="list" className="space-y-2.5">
              {myGames.map((game) => {
                const isSelected = selectedGameId === game.id;
                return (
                  <li key={game.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedGameId(game.id)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                        isSelected
                          ? 'border-accent bg-elevated'
                          : 'border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60'
                      }`}
                    >
                      <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-border-subtle bg-base">
                        <CoverImage
                          src={game.coverImageUrl}
                          alt={game.title}
                          fallbackTitle={game.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-ink-primary">
                            {game.title}
                          </span>
                          <DemoBadge isDemo={game.isDemoContent} />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <PublicationStatusBadge status={game.status} />
                          <span className="font-mono text-[11px] text-ink-muted">
                            v{game.currentVersion || '0.1.0'}
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                          {game.downloadsCount} téléch. • {game.launchesCount} lanc.
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Right column: Active Game Workspace */}
        <div className="space-y-5 lg:col-span-8">
          {/* Workspace Header & Sub-navigation */}
          <div className="rounded-2xl border border-border-strong bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-ink-primary">
                    {selectedGame
                      ? selectedGame.title
                      : 'Création d’une nouvelle fiche de jeu'}
                  </h2>
                  {selectedGame ? <PublicationStatusBadge status={selectedGame.status} /> : null}
                </div>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {selectedGame
                    ? `Slug : ${selectedGame.slug} • Dernière version : v${selectedGame.currentVersion}`
                    : 'Étape 1 : renseignez les métadonnées et téléversez votre couverture.'}
                </p>
              </div>

              {selectedGame ? (
                <div className="flex items-center gap-2">
                  {selectedGame.status === 'Published' ? (
                    <Link
                      to={`/games/${encodeURIComponent(selectedGame.slug)}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-base px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-elevated"
                    >
                      <span>Voir la fiche publique</span>
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setGameToDelete(selectedGame)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Supprimer</span>
                  </button>
                </div>
              ) : null}
            </div>

            <div
              role="tablist"
              aria-label="Sections de gestion du jeu"
              className="flex flex-wrap gap-1.5 border-t border-border-subtle pt-4"
            >
              {[
                { id: 'metadata', label: '1. Fiche & Médias', Icon: Sparkles, disabled: false },
                {
                  id: 'versions',
                  label: `2. Versions & Builds .zip (${versions.length})`,
                  Icon: Layers,
                  disabled: !selectedGame,
                },
                {
                  id: 'moderation',
                  label: '3. Modération & Statut',
                  Icon: ShieldCheck,
                  disabled: !selectedGame,
                },
                {
                  id: 'analytics',
                  label: '4. Statistiques Studio',
                  Icon: BarChart3,
                  disabled: false,
                },
              ].map((tabItem) => {
                const TabIcon = tabItem.Icon;
                const active = workspaceTab === tabItem.id;
                return (
                  <button
                    key={tabItem.id}
                    type="button"
                    role="tab"
                    disabled={tabItem.disabled}
                    aria-selected={active}
                    onClick={() => setWorkspaceTab(tabItem.id as StudioWorkspaceTab)}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      active
                        ? 'bg-accent text-accent-contrast font-semibold'
                        : 'bg-base text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                    }`}
                  >
                    <TabIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{tabItem.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* TAB 1: Metadata & Media Uploads */}
          {workspaceTab === 'metadata' ? (
            <form
              onSubmit={(e) => void handleSaveGame(e)}
              className="rounded-2xl border border-border-subtle bg-surface p-6 space-y-6"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="dev-game-title" className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Titre du jeu
                  </label>
                  <input
                    id="dev-game-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: Starlight Bastion"
                    className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                  />
                </div>

                <div>
                  <label htmlFor="dev-game-category" className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Catégorie principale
                  </label>
                  <select
                    id="dev-game-category"
                    value={selectedCategorySlug}
                    onChange={(e) => setSelectedCategorySlug(e.target.value)}
                    className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                  >
                    {categories.length === 0 ? (
                      <>
                        <option value="action">Action</option>
                        <option value="rpg">RPG</option>
                        <option value="strategy">Stratégie</option>
                        <option value="puzzle">Puzzle</option>
                        <option value="arcade">Arcade</option>
                      </>
                    ) : (
                      categories.map((cat) => (
                        <option key={cat.id} value={cat.slug}>
                          {cat.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="dev-game-short" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Résumé court (affiché sur les cartes du catalogue)
                </label>
                <input
                  id="dev-game-short"
                  type="text"
                  required
                  maxLength={220}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="Une phrase percutante résumant la boucle de gameplay..."
                  className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                />
              </div>

              <div>
                <label htmlFor="dev-game-desc" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Description complète
                </label>
                <textarea
                  id="dev-game-desc"
                  rows={5}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Détaillez les mécaniques, contrôles clavier/manette, modes de jeu et prérequis..."
                  className="w-full rounded-lg border border-border-subtle bg-base p-3 text-sm text-ink-primary"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="dev-game-lang" className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Langage principal
                  </label>
                  <input
                    id="dev-game-lang"
                    type="text"
                    value={programmingLanguage}
                    onChange={(e) => setProgrammingLanguage(e.target.value)}
                    placeholder="TypeScript, C#, Rust, C++, GDScript..."
                    className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                  />
                </div>

                <div>
                  <label htmlFor="dev-game-engine" className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Moteur ou Framework
                  </label>
                  <input
                    id="dev-game-engine"
                    type="text"
                    value={engineOrFramework}
                    onChange={(e) => setEngineOrFramework(e.target.value)}
                    placeholder="HTML5 Canvas, Three.js, Unity, Godot, .NET..."
                    className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                  />
                </div>
              </div>

              {/* Platforms & Runtimes */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <fieldset className="space-y-2">
                  <legend className="text-xs font-medium text-ink-secondary">
                    Plateformes cibles
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {ALL_PLATFORMS.map((plat) => {
                      const active = supportedPlatforms.includes(plat);
                      return (
                        <button
                          key={plat}
                          type="button"
                          aria-pressed={active}
                          onClick={() => togglePlatform(plat)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-accent bg-accent-soft text-ink-primary'
                              : 'border-border-subtle bg-base text-ink-secondary hover:text-ink-primary'
                          }`}
                        >
                          {plat}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <fieldset className="space-y-2">
                  <legend className="text-xs font-medium text-ink-secondary">
                    Runtimes supportés
                  </legend>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_RUNTIMES.map((rt) => {
                      const active = supportedRuntimes.includes(rt);
                      return (
                        <button
                          key={rt}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleRuntime(rt)}
                          className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs transition-colors ${
                            active
                              ? 'border-accent bg-accent-soft text-ink-primary'
                              : 'border-border-subtle bg-base text-ink-secondary hover:text-ink-primary'
                          }`}
                        >
                          {rt}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>

              {/* Real Cover, Banner & Gallery Upload (/api/uploads/image) */}
              <div className="space-y-4 border-t border-border-subtle pt-5">
                <h3 className="text-sm font-semibold text-ink-primary">
                  Illustrations & Galerie (stockage S3 `/api/uploads/image`)
                </h3>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-border-subtle bg-base p-4">
                    <div className="flex items-center justify-between">
                      <label htmlFor="dev-cover-url" className="text-xs font-medium text-ink-secondary">
                        Image de couverture (16:9)
                      </label>
                      <label
                        htmlFor="dev-cover-file"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-ink-primary hover:bg-surface-hover"
                      >
                        <Upload className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>
                          {uploadingMediaSlot === 'cover' ? 'Envoi...' : 'Téléverser'}
                        </span>
                        <input
                          id="dev-cover-file"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => void handleUploadImage(e, 'cover')}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    <input
                      id="dev-cover-url"
                      type="text"
                      value={coverImageUrl}
                      onChange={(e) => setCoverImageUrl(e.target.value)}
                      placeholder="/assets/covers/nebula-vanguard.png ou URL S3"
                      className="h-9 w-full rounded-lg border border-border-subtle bg-surface px-3 font-mono text-xs text-ink-primary"
                    />
                    <div className="aspect-[16/9] overflow-hidden rounded-lg border border-border-subtle bg-canvas">
                      <CoverImage
                        src={coverImageUrl || undefined}
                        alt="Aperçu couverture"
                        fallbackTitle={title || 'Aperçu'}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-border-subtle bg-base p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-ink-secondary">
                        Galerie de captures ({galleryImages.length})
                      </span>
                      <label
                        htmlFor="dev-gallery-files"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-ink-primary hover:bg-surface-hover"
                      >
                        <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>
                          {uploadingMediaSlot === 'gallery'
                            ? 'Téléversement...'
                            : 'Ajouter des captures'}
                        </span>
                        <input
                          id="dev-gallery-files"
                          type="file"
                          multiple
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => void handleUploadImage(e, 'gallery')}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    <div>
                      <label htmlFor="dev-banner-url" className="block text-[11px] text-ink-muted mb-1">
                        Bannière large optionnelle
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="dev-banner-url"
                          type="text"
                          value={bannerImageUrl}
                          onChange={(e) => setBannerImageUrl(e.target.value)}
                          placeholder="URL bannière héroïque (optionnel)"
                          className="h-9 flex-1 rounded-lg border border-border-subtle bg-surface px-3 font-mono text-xs text-ink-primary"
                        />
                        <label
                          htmlFor="dev-banner-file"
                          className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-border-subtle bg-elevated px-2.5 text-xs text-ink-primary hover:bg-surface-hover"
                        >
                          <span>{uploadingMediaSlot === 'banner' ? '...' : 'Fichier'}</span>
                          <input
                            id="dev-banner-file"
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(e) => void handleUploadImage(e, 'banner')}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>

                    {galleryImages.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        {galleryImages.map((imgUrl) => (
                          <div
                            key={imgUrl}
                            className="group relative aspect-[16/9] overflow-hidden rounded-lg border border-border-subtle bg-canvas"
                          >
                            <CoverImage
                              src={imgUrl}
                              alt="Capture galerie"
                              fallbackTitle={title}
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setGalleryImages((prev) => prev.filter((u) => u !== imgUrl))
                              }
                              aria-label="Retirer cette capture"
                              className="absolute top-1 right-1 inline-flex h-6 w-6 items-center justify-center rounded-md bg-black/75 text-red-300 hover:bg-red-600 hover:text-white"
                            >
                              <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="pt-2 text-xs text-ink-muted">
                        Téléversez des captures PNG/JPEG/WEBP (max 10 Mo par image) pour illustrer la fiche détail.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-border-subtle pt-4">
                <button
                  type="submit"
                  disabled={savingGame}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
                >
                  <Save className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  <span>
                    {savingGame
                      ? 'Enregistrement...'
                      : selectedGameId === 'new'
                        ? 'Créer la fiche du jeu'
                        : 'Enregistrer les modifications'}
                  </span>
                </button>
              </div>
            </form>
          ) : null}

          {/* TAB 2: SemVer Versions & .zip Build Uploads */}
          {workspaceTab === 'versions' && selectedGame ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                {/* Create SemVer Version */}
                <form
                  onSubmit={(e) => void handleCreateVersion(e)}
                  className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-ink-primary">
                      Nouvelle version SemVer
                    </h3>
                    <button
                      type="button"
                      onClick={handleGenerateManifestTemplate}
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-secondary-hover hover:underline"
                    >
                      <FileJson className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Pré-remplir manifeste</span>
                    </button>
                  </div>

                  <div>
                    <label htmlFor="ver-semver" className="block text-xs font-medium text-ink-secondary mb-1">
                      Numéro de version (SemVer)
                    </label>
                    <input
                      id="ver-semver"
                      type="text"
                      required
                      value={versionNumber}
                      onChange={(e) => setVersionNumber(e.target.value)}
                      placeholder="1.0.0"
                      className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 font-mono text-sm text-ink-primary"
                    />
                  </div>

                  <div>
                    <label htmlFor="ver-changelog" className="block text-xs font-medium text-ink-secondary mb-1">
                      Notes de version (changelog)
                    </label>
                    <textarea
                      id="ver-changelog"
                      rows={3}
                      required
                      value={changelog}
                      onChange={(e) => setChangelog(e.target.value)}
                      placeholder="Nouveautés, équilibrage, correctifs de sécurité..."
                      className="w-full rounded-lg border border-border-subtle bg-base p-2.5 text-xs text-ink-primary"
                    />
                  </div>

                  <div>
                    <label htmlFor="ver-manifest" className="block text-xs font-medium text-ink-secondary mb-1">
                      Descripteur `game.manifest.json` (optionnel)
                    </label>
                    <textarea
                      id="ver-manifest"
                      rows={4}
                      value={manifestJson}
                      onChange={(e) => setManifestJson(e.target.value)}
                      placeholder='{"manifestVersion": 1, ...}'
                      className="w-full rounded-lg border border-border-subtle bg-canvas p-2.5 font-mono text-[11px] text-emerald-300"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={creatingVersion}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    <span>
                      {creatingVersion ? 'Création...' : 'Créer la version SemVer'}
                    </span>
                  </button>
                </form>

                {/* Upload .zip Build Archive */}
                <form
                  onSubmit={(e) => void handleUploadBuildZip(e)}
                  className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <FileArchive className="h-4 w-4 text-accent-secondary-hover" strokeWidth={1.75} aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-ink-primary">
                      Téléverser une archive build (`.zip`)
                    </h3>
                  </div>

                  <div>
                    <label htmlFor="build-target-ver" className="block text-xs font-medium text-ink-secondary mb-1">
                      Version SemVer cible
                    </label>
                    <select
                      id="build-target-ver"
                      value={targetVersionId}
                      onChange={(e) => setTargetVersionId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 font-mono text-xs text-ink-primary"
                    >
                      <option value="">Sélectionner une version...</option>
                      {versions.map((v) => (
                        <option key={v.id} value={v.id}>
                          v{v.versionNumber} ({v.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="build-platform" className="block text-xs font-medium text-ink-secondary mb-1">
                        Plateforme (`platform`)
                      </label>
                      <select
                        id="build-platform"
                        value={buildPlatform}
                        onChange={(e) => {
                          const p = e.target.value as TargetPlatform;
                          setBuildPlatform(p);
                          if (p === 'web') {
                            setBuildArchitecture('any');
                            setBuildRuntime('web');
                            setBuildEntryPoint('index.html');
                          } else if (buildEntryPoint === 'index.html') {
                            setBuildArchitecture('x64');
                            setBuildRuntime('native');
                            setBuildEntryPoint(`${selectedGame.slug}.exe`);
                          }
                        }}
                        className="h-9 w-full rounded-lg border border-border-subtle bg-base px-2.5 text-xs text-ink-primary"
                      >
                        {ALL_PLATFORMS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="build-arch" className="block text-xs font-medium text-ink-secondary mb-1">
                        Architecture (`architecture`)
                      </label>
                      <select
                        id="build-arch"
                        value={buildArchitecture}
                        onChange={(e) => setBuildArchitecture(e.target.value as CpuArchitecture)}
                        className="h-9 w-full rounded-lg border border-border-subtle bg-base px-2.5 font-mono text-xs text-ink-primary"
                      >
                        {ALL_ARCHITECTURES.map((arch) => (
                          <option key={arch} value={arch}>
                            {arch}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="build-runtime" className="block text-xs font-medium text-ink-secondary mb-1">
                        Runtime (`runtime`)
                      </label>
                      <select
                        id="build-runtime"
                        value={buildRuntime}
                        onChange={(e) => setBuildRuntime(e.target.value as RuntimeKind)}
                        className="h-9 w-full rounded-lg border border-border-subtle bg-base px-2.5 font-mono text-xs text-ink-primary"
                      >
                        {ALL_RUNTIMES.map((rt) => (
                          <option key={rt} value={rt}>
                            {rt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="build-entrypoint" className="block text-xs font-medium text-ink-secondary mb-1">
                        Point d'entrée (`entryPoint`)
                      </label>
                      <input
                        id="build-entrypoint"
                        type="text"
                        required
                        value={buildEntryPoint}
                        onChange={(e) => setBuildEntryPoint(e.target.value)}
                        placeholder="index.html ou Game.exe"
                        className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 font-mono text-xs text-ink-primary"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="build-zip-input" className="block text-xs font-medium text-ink-secondary mb-1">
                      Archive `.zip` du build
                    </label>
                    <input
                      id="build-zip-input"
                      type="file"
                      accept=".zip,application/zip"
                      onChange={(e) => setBuildZipFile(e.target.files?.[0] ?? null)}
                      className="block w-full rounded-lg border border-border-subtle bg-base p-2 text-xs text-ink-secondary file:mr-3 file:rounded-md file:border-0 file:bg-elevated file:px-3 file:py-1 file:text-xs file:font-medium file:text-ink-primary"
                    />
                    {buildZipFile ? (
                      <p className="mt-1 font-mono text-[11px] text-emerald-300">
                        Sélectionné : {buildZipFile.name} ({formatBytes(buildZipFile.size)})
                      </p>
                    ) : null}
                  </div>

                  <button
                    type="submit"
                    disabled={uploadingBuild || !targetVersionId}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
                  >
                    <Upload className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    <span>
                      {uploadingBuild
                        ? 'Analyse anti-Zip-Slip & calcul SHA-256...'
                        : 'Téléverser le build .zip'}
                    </span>
                  </button>
                </form>
              </div>

              {/* Existing Versions & Attached Builds */}
              <section className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
                <h3 className="text-sm font-semibold text-ink-primary">
                  Versions enregistrées ({versions.length})
                </h3>

                {loadingVersions ? (
                  <div className="h-24 animate-pulse rounded-xl bg-base" />
                ) : versions.length === 0 ? (
                  <p className="text-xs text-ink-secondary">
                    Aucune version créée pour ce jeu. Commencez par créer une version `1.0.0`.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {versions.map((ver) => (
                      <div
                        key={ver.id}
                        className="rounded-xl border border-border-subtle bg-base p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-sm font-semibold text-ink-primary">
                              v{ver.versionNumber}
                            </span>
                            <PublicationStatusBadge status={ver.status} />
                            <span className="text-xs text-ink-muted">
                              {formatDate(ver.publishedAt || ver.createdAt)}
                            </span>
                          </div>

                          {(ver.status === 'Draft' || ver.status === 'Rejected') ? (
                            <button
                              type="button"
                              disabled={submittingVersionId === ver.id}
                              onClick={() => void handleSubmitForModeration(ver)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
                            >
                              <Send className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                              <span>
                                {ver.status === 'Rejected'
                                  ? 'Re-soumettre en modération'
                                  : 'Soumettre en modération'}
                              </span>
                            </button>
                          ) : null}
                        </div>

                        <p className="text-xs text-ink-secondary">{ver.changelog}</p>

                        {ver.builds?.length ? (
                          <div className="space-y-1.5 border-t border-border-subtle pt-2.5">
                            {ver.builds.map((b) => (
                              <div
                                key={b.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <PlatformBadges platforms={[b.platform]} />
                                  <RuntimeBadge runtime={b.runtime} />
                                  <span className="font-mono text-ink-primary">
                                    {b.architecture} • {b.entryPoint}
                                  </span>
                                </div>
                                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                                  {formatBytes(b.sizeBytes)} • SHA-256 {b.sha256.slice(0, 16)}...
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-amber-300">
                            Aucun build `.zip` attaché — téléversez au moins une archive avant soumission.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {/* TAB 3: Moderation Workflow, Rejection Reasons & Resubmission */}
          {workspaceTab === 'moderation' && selectedGame ? (
            <section className="rounded-2xl border border-border-subtle bg-surface p-6 space-y-5">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-ink-primary">
                  Suivi du workflow de modération
                </h3>
                <p className="text-xs text-ink-secondary">
                  Conformément aux règles de sécurité GameLauncher, toute nouvelle version passe par
                  l'état `PendingReview` avant publication dans le catalogue public.
                </p>
              </div>

              {versions.length === 0 ? (
                <div className="rounded-xl border border-border-subtle bg-base p-6 text-center space-y-2">
                  <p className="text-sm font-medium text-ink-primary">Aucune version à soumettre</p>
                  <p className="text-xs text-ink-secondary">
                    Rendez-vous dans l'onglet « Versions & Builds .zip » pour préparer votre première release.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {versions.map((ver) => (
                    <div
                      key={ver.id}
                      className="rounded-xl border border-border-subtle bg-base p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-base font-semibold text-ink-primary">
                            v{ver.versionNumber}
                          </span>
                          <PublicationStatusBadge status={ver.status} />
                        </div>
                        <span className="font-mono text-xs text-ink-muted">
                          {ver.builds?.length ?? 0} build(s) attaché(s)
                        </span>
                      </div>

                      {ver.status === 'Rejected' ? (
                        <div
                          role="alert"
                          className="rounded-xl border border-red-500/35 bg-red-500/10 p-4 space-y-2"
                        >
                          <div className="flex items-center gap-2 text-xs font-semibold text-red-200">
                            <AlertTriangle className="h-4 w-4 text-red-400" strokeWidth={1.75} aria-hidden="true" />
                            <span>Publication refusée par l'équipe de modération</span>
                          </div>
                          <p className="text-xs leading-relaxed text-red-100">
                            <span className="font-semibold">Motif communiqué :</span>{' '}
                            {ver.moderationNotes ||
                              'Veuillez vérifier le manifeste, le point d’entrée et les captures avant nouvelle soumission.'}
                          </p>
                          <div className="pt-1">
                            <button
                              type="button"
                              disabled={submittingVersionId === ver.id}
                              onClick={() => void handleSubmitForModeration(ver)}
                              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
                            >
                              <Send className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                              <span>
                                {submittingVersionId === ver.id
                                  ? 'Envoi...'
                                  : 'Corriger et re-soumettre en modération'}
                              </span>
                            </button>
                          </div>
                        </div>
                      ) : ver.status === 'PendingReview' ? (
                        <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100">
                          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" strokeWidth={1.75} aria-hidden="true" />
                          <div>
                            <p className="font-semibold">Version en attente d'examen (`PendingReview`)</p>
                            <p className="mt-0.5 text-amber-200/90">
                              Vous recevrez une notification temps réel SignalR dès qu'un modérateur
                              ou administrateur aura statué sur cette version.
                            </p>
                          </div>
                        </div>
                      ) : ver.status === 'Approved' ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-500/35 bg-teal-500/10 p-4 text-xs text-teal-100">
                          <div>
                            <p className="font-semibold">Version approuvée par la modération</p>
                            {ver.moderationNotes ? (
                              <p className="mt-0.5 text-teal-200">Note : {ver.moderationNotes}</p>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            disabled={submittingVersionId === ver.id}
                            onClick={() => void handlePublishApprovedVersion(ver)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                          >
                            <Rocket className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                            <span>Publier maintenant</span>
                          </button>
                        </div>
                      ) : ver.status === 'Published' ? (
                        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            Version active dans le catalogue public depuis le{' '}
                            {formatDate(ver.publishedAt || ver.createdAt)}.
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface p-4 text-xs">
                          <span className="text-ink-secondary">
                            Brouillon prêt à être soumis dès que vos archives `.zip` sont complètes.
                          </span>
                          <button
                            type="button"
                            disabled={submittingVersionId === ver.id}
                            onClick={() => void handleSubmitForModeration(ver)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                            <span>Soumettre à la modération</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {/* TAB 4: Studio Statistics */}
          {workspaceTab === 'analytics' ? (
            <section className="rounded-2xl border border-border-subtle bg-surface p-6 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-ink-primary">
                  Performances des titres du studio
                </h3>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Téléchargements Desktop, sessions lancées (WebRuntime + Desktop) et retours joueurs.
                </p>
              </div>

              {myGames.length === 0 ? (
                <p className="text-xs text-ink-secondary">
                  Publiez un premier jeu pour visualiser ses métriques d'audience.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <caption className="sr-only">Statistiques par jeu du studio</caption>
                    <thead className="border-b border-border-subtle bg-base text-ink-muted">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-medium">
                          Jeu
                        </th>
                        <th scope="col" className="px-4 py-3 font-medium">
                          Statut
                        </th>
                        <th scope="col" className="px-4 py-3 font-medium text-right">
                          Téléchargements
                        </th>
                        <th scope="col" className="px-4 py-3 font-medium text-right">
                          Lancements
                        </th>
                        <th scope="col" className="px-4 py-3 font-medium text-right">
                          Note
                        </th>
                        <th scope="col" className="px-4 py-3 font-medium text-right">
                          Volume builds
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {myGames.map((g) => (
                        <tr key={g.id} className="hover:bg-elevated/50">
                          <th scope="row" className="px-4 py-3 font-semibold text-ink-primary">
                            {g.title}{' '}
                            <span className="font-mono text-[11px] font-normal text-ink-muted">
                              v{g.currentVersion}
                            </span>
                          </th>
                          <td className="px-4 py-3">
                            <PublicationStatusBadge status={g.status} />
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-ink-primary tabular-nums">
                            {g.downloadsCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-accent-secondary-hover tabular-nums">
                            {g.launchesCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-ink-secondary tabular-nums">
                            {Number(g.averageRating || 0).toFixed(1)} ({g.reviewsCount})
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-ink-muted tabular-nums">
                            {formatBytes(g.totalSizeBytes)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(gameToDelete)}
        onClose={() => setGameToDelete(null)}
        onConfirm={handleConfirmDeleteGame}
        destructive
        isBusy={deletingGame}
        title="Supprimer cette fiche de jeu ?"
        description={
          gameToDelete
            ? `La fiche « ${gameToDelete.title} » ainsi que ses versions non protégées seront retirées.`
            : ''
        }
        confirmLabel="Supprimer définitivement"
      />
    </div>
  );
}
