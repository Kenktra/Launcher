import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  FileJson,
  HardDrive,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import type {
  CategoryDto,
  DeveloperProfileDto,
  GameBuildDto,
  GameSummaryDto,
  GameVersionDto,
} from '@shared/contracts';
import type { GameManifest } from '@shared/types';
import {
  adminApi,
  type AdminStorageStatsDto,
  buildsApi,
  categoriesApi,
  developersApi,
  gamesApi,
  uploadsApi,
  versionsApi,
} from '@/api/endpoints';
import { CoverImage } from '@/components/ui/CoverImage';
import { ConfirmDialog, ModalDialog } from '@/components/ui/ModalDialog';
import {
  DemoBadge,
  PlatformBadges,
  PublicationStatusBadge,
  RuntimeBadge,
} from '@/components/ui/PlatformBadges';
import { formatBytes, formatDate } from '@/config/env';
import { useToastStore } from '@/stores/toastStore';

// --- 5. JEUX (Gestion des jeux + Ajout rapide en quelques clics) ---
export function AdminGamesSection({
  categories,
  onCatalogChanged,
}: {
  categories: CategoryDto[];
  onCatalogChanged?: () => void;
}) {
  const pushToast = useToastStore((s) => s.pushToast);

  const [games, setGames] = useState<GameSummaryDto[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Quick-create modal (/api/admin/games/quick-create)
  const [quickOpen, setQuickOpen] = useState(false);
  const [qcTitle, setQcTitle] = useState('');
  const [qcShort, setQcShort] = useState('');
  const [qcDesc, setQcDesc] = useState('');
  const [qcCategorySlug, setQcCategorySlug] = useState('');
  const [qcLang, setQcLang] = useState('TypeScript');
  const [qcEngine, setQcEngine] = useState('HTML5 Canvas');
  const [qcCoverUrl, setQcCoverUrl] = useState('/assets/covers/nebula-vanguard.png');
  const [qcVersion, setQcVersion] = useState('1.0.0');
  const [qcPublishNow, setQcPublishNow] = useState(true);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [savingQuick, setSavingQuick] = useState(false);

  // Edit modal (/api/games/{id})
  const [editingGame, setEditingGame] = useState<GameSummaryDto | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editShort, setEditShort] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategorySlug, setEditCategorySlug] = useState('');
  const [editLang, setEditLang] = useState('');
  const [editEngine, setEditEngine] = useState('');
  const [editCover, setEditCover] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<GameSummaryDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadGames = async (targetPage = page, q = search) => {
    setLoading(true);
    try {
      const res = await gamesApi.list({
        search: q.trim() || undefined,
        sort: 'newest',
        page: targetPage,
        pageSize: 10,
      });
      setGames(Array.isArray(res?.items) ? res.items : []);
      setTotalCount(res?.totalCount ?? 0);
      setTotalPages(Math.max(1, res?.totalPages ?? 1));
      setPage(targetPage);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erreur de chargement des jeux',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGames(1, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!qcCategorySlug && categories[0]) {
      setQcCategorySlug(categories[0].slug);
    }
  }, [categories, qcCategorySlug]);

  const handleUploadQuickCover = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const res = await uploadsApi.uploadImage(file, 'covers');
      setQcCoverUrl(res.url);
      pushToast({ tone: 'success', title: 'Couverture téléversée' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Téléversement refusé',
        description: err instanceof Error ? err.message : 'Image invalide',
      });
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleQuickCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!qcTitle.trim() || !qcShort.trim()) return;
    setSavingQuick(true);
    try {
      const chosenCat = categories.find(
        (c) => c.slug === qcCategorySlug || c.name === qcCategorySlug,
      );
      const created = await adminApi.quickCreateGame({
        title: qcTitle.trim(),
        shortDescription: qcShort.trim(),
        description: qcDesc.trim() || qcShort.trim(),
        categorySlug: chosenCat?.slug || qcCategorySlug || 'action',
        primaryCategory: chosenCat?.name || qcCategorySlug || 'Action',
        programmingLanguage: qcLang.trim() || 'TypeScript',
        engineOrFramework: qcEngine.trim() || 'HTML5 Canvas',
        coverImageUrl: qcCoverUrl.trim() || '/assets/covers/nebula-vanguard.png',
        versionNumber: qcVersion.trim() || '1.0.0',
        publishImmediately: qcPublishNow,
      });

      setQuickOpen(false);
      setQcTitle('');
      setQcShort('');
      setQcDesc('');
      await loadGames(1, search);
      onCatalogChanged?.();
      pushToast({
        tone: 'success',
        title: `Jeu « ${created.title} » ajouté`,
        description: qcPublishNow
          ? 'Publié immédiatement dans le catalogue.'
          : 'Enregistré comme brouillon.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: "Échec de l'ajout rapide",
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setSavingQuick(false);
    }
  };

  const openEditModal = async (g: GameSummaryDto) => {
    setEditingGame(g);
    setEditTitle(g.title);
    setEditShort(g.shortDescription);
    setEditDesc(g.shortDescription);
    setEditCover(g.coverImageUrl);
    setEditLang(g.programmingLanguage);
    setEditEngine(g.engineOrFramework);
    const matchedCat = categories.find(
      (c) =>
        c.name.toLowerCase() === (g.primaryCategory || '').toLowerCase() ||
        c.slug.toLowerCase() === (g.primaryCategory || '').toLowerCase(),
    );
    setEditCategorySlug(matchedCat?.slug || categories[0]?.slug || 'action');

    try {
      const full = await gamesApi.getByIdOrSlug(g.id);
      setEditDesc(full.description || full.shortDescription);
    } catch {
      // Keep summary description if detail call fails
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingGame) return;
    setSavingEdit(true);
    try {
      const chosenCat = categories.find((c) => c.slug === editCategorySlug);
      await gamesApi.update(editingGame.id, {
        title: editTitle.trim(),
        shortDescription: editShort.trim(),
        description: editDesc.trim() || editShort.trim(),
        coverImageUrl: editCover.trim(),
        categorySlugs: [editCategorySlug],
        primaryCategory: chosenCat?.name || editCategorySlug,
        programmingLanguage: editLang.trim(),
        engineOrFramework: editEngine.trim(),
      });
      setEditingGame(null);
      await loadGames(page, search);
      onCatalogChanged?.();
      pushToast({ tone: 'success', title: 'Fiche de jeu mise à jour' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Modification refusée',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await gamesApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      await loadGames(1, search);
      onCatalogChanged?.();
      pushToast({ tone: 'info', title: 'Jeu supprimé du catalogue' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Suppression refusée',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-primary">
            Gestion des jeux ({totalCount})
          </h2>
          <p className="text-xs text-ink-secondary">
            Ajout rapide d'un jeu en quelques clics, édition des métadonnées et retrait contrôlé.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setQuickOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
        >
          <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          <span>Ajouter un jeu</span>
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void loadGames(1, search);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Filtrer les jeux"
            placeholder="Rechercher un titre, studio ou moteur..."
            className="h-9 w-full rounded-lg border border-border-subtle bg-base pr-3 pl-9 text-xs text-ink-primary"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg border border-border-subtle bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink-primary hover:bg-surface-hover"
        >
          Filtrer
        </button>
      </form>

      {loading ? (
        <div className="h-60 animate-pulse rounded-xl bg-base" />
      ) : games.length === 0 ? (
        <div className="rounded-xl border border-border-subtle bg-base p-10 text-center text-xs text-ink-secondary">
          Aucun jeu trouvé. Cliquez sur « Ajouter un jeu » pour publier un titre en quelques clics.
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="Tableau de gestion des jeux"
          className="overflow-x-auto rounded-xl border border-border-subtle bg-base"
        >
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle bg-surface text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Image
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Nom
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Catégorie
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Statut
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {games.map((g) => (
                <tr key={g.id} className="hover:bg-elevated/50">
                  <td className="px-4 py-3">
                    <div className="h-12 w-20 overflow-hidden rounded-lg border border-border-subtle bg-canvas">
                      <CoverImage
                        src={g.coverImageUrl}
                        alt={g.title}
                        fallbackTitle={g.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </td>
                  <th scope="row" className="px-4 py-3 font-semibold text-ink-primary">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/games/${encodeURIComponent(g.slug)}`}
                        className="hover:text-accent-secondary-hover"
                      >
                        {g.title}
                      </Link>
                      <DemoBadge isDemo={g.isDemoContent} />
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] font-normal text-ink-muted">
                      {g.developerName} • v{g.currentVersion} • {g.engineOrFramework}
                    </p>
                  </th>
                  <td className="px-4 py-3 text-ink-secondary">{g.primaryCategory}</td>
                  <td className="px-4 py-3">
                    <PublicationStatusBadge status={g.status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => void openEditModal(g)}
                        aria-label={`Modifier ${g.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-accent/30 bg-accent-soft text-ink-primary hover:bg-accent hover:text-accent-contrast"
                      >
                        <Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(g)}
                        aria-label={`Supprimer ${g.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-600 hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-ink-muted tabular-nums">
            Page {page} / {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => void loadGames(page - 1, search)}
              aria-label="Page précédente"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-base text-ink-primary disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-accent px-2.5 font-mono text-xs font-semibold text-accent-contrast tabular-nums">
              {page}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => void loadGames(page + 1, search)}
              aria-label="Page suivante"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-base text-ink-primary disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Quick Create Game Modal */}
      <ModalDialog
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        title="Ajout rapide d'un jeu en quelques clics"
        description="Créez et publiez directement une fiche de jeu administrateur via POST /api/admin/games/quick-create."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={(e) => void handleQuickCreate(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="qc-title" className="block text-xs font-medium text-ink-secondary mb-1">
                Titre du jeu
              </label>
              <input
                id="qc-title"
                type="text"
                required
                value={qcTitle}
                onChange={(e) => setQcTitle(e.target.value)}
                placeholder="Ex: Horizon Tactics"
                className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
              />
            </div>

            <div>
              <label htmlFor="qc-cat" className="block text-xs font-medium text-ink-secondary mb-1">
                Catégorie
              </label>
              <select
                id="qc-cat"
                value={qcCategorySlug}
                onChange={(e) => setQcCategorySlug(e.target.value)}
                className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
              >
                {categories.length === 0 ? (
                  <>
                    <option value="action">Action</option>
                    <option value="rpg">RPG</option>
                    <option value="puzzle">Puzzle</option>
                  </>
                ) : (
                  categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="qc-short" className="block text-xs font-medium text-ink-secondary mb-1">
              Résumé court
            </label>
            <input
              id="qc-short"
              type="text"
              required
              value={qcShort}
              onChange={(e) => setQcShort(e.target.value)}
              placeholder="Résumé concis affiché dans la bibliothèque"
              className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
            />
          </div>

          <div>
            <label htmlFor="qc-desc" className="block text-xs font-medium text-ink-secondary mb-1">
              Description détaillée (optionnelle)
            </label>
            <textarea
              id="qc-desc"
              rows={2}
              value={qcDesc}
              onChange={(e) => setQcDesc(e.target.value)}
              className="w-full rounded-lg border border-border-subtle bg-base p-2.5 text-xs text-ink-primary"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="qc-lang" className="block text-xs font-medium text-ink-secondary mb-1">
                Langage
              </label>
              <input
                id="qc-lang"
                type="text"
                value={qcLang}
                onChange={(e) => setQcLang(e.target.value)}
                className="h-9 w-full rounded-lg border border-border-subtle bg-base px-2.5 text-xs text-ink-primary"
              />
            </div>
            <div>
              <label htmlFor="qc-engine" className="block text-xs font-medium text-ink-secondary mb-1">
                Moteur
              </label>
              <input
                id="qc-engine"
                type="text"
                value={qcEngine}
                onChange={(e) => setQcEngine(e.target.value)}
                className="h-9 w-full rounded-lg border border-border-subtle bg-base px-2.5 text-xs text-ink-primary"
              />
            </div>
            <div>
              <label htmlFor="qc-version" className="block text-xs font-medium text-ink-secondary mb-1">
                Version
              </label>
              <input
                id="qc-version"
                type="text"
                value={qcVersion}
                onChange={(e) => setQcVersion(e.target.value)}
                className="h-9 w-full rounded-lg border border-border-subtle bg-base px-2.5 font-mono text-xs text-ink-primary"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="qc-cover" className="text-xs font-medium text-ink-secondary">
                Illustration de couverture
              </label>
              <label
                htmlFor="qc-cover-upload"
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-elevated px-2 py-1 text-[11px] text-ink-primary"
              >
                <Upload className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>{uploadingCover ? 'Envoi...' : 'Téléverser'}</span>
                <input
                  id="qc-cover-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleUploadQuickCover(e)}
                  className="sr-only"
                />
              </label>
            </div>
            <input
              id="qc-cover"
              type="text"
              value={qcCoverUrl}
              onChange={(e) => setQcCoverUrl(e.target.value)}
              className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 font-mono text-xs text-ink-primary"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-ink-primary">
            <input
              type="checkbox"
              checked={qcPublishNow}
              onChange={(e) => setQcPublishNow(e.target.checked)}
              className="rounded border-border-strong"
            />
            <span>Publier immédiatement dans le catalogue public</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setQuickOpen(false)}
              className="rounded-lg border border-border-subtle bg-elevated px-4 py-2 text-xs font-medium text-ink-primary"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={savingQuick}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
            >
              <Rocket className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>{savingQuick ? 'Création...' : 'Créer le jeu'}</span>
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Edit Game Modal */}
      <ModalDialog
        open={Boolean(editingGame)}
        onClose={() => setEditingGame(null)}
        title={`Modifier « ${editingGame?.title ?? ''} »`}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
          <div>
            <label htmlFor="adm-edit-title" className="block text-xs font-medium text-ink-secondary mb-1">
              Titre
            </label>
            <input
              id="adm-edit-title"
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
            />
          </div>
          <div>
            <label htmlFor="adm-edit-short" className="block text-xs font-medium text-ink-secondary mb-1">
              Résumé
            </label>
            <input
              id="adm-edit-short"
              type="text"
              required
              value={editShort}
              onChange={(e) => setEditShort(e.target.value)}
              className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
            />
          </div>
          <div>
            <label htmlFor="adm-edit-desc" className="block text-xs font-medium text-ink-secondary mb-1">
              Description
            </label>
            <textarea
              id="adm-edit-desc"
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-lg border border-border-subtle bg-base p-2.5 text-xs text-ink-primary"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              aria-label="Catégorie"
              value={editCategorySlug}
              onChange={(e) => setEditCategorySlug(e.target.value)}
              className="h-9 rounded-lg border border-border-subtle bg-base px-2 text-xs text-ink-primary"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              aria-label="Langage"
              value={editLang}
              onChange={(e) => setEditLang(e.target.value)}
              className="h-9 rounded-lg border border-border-subtle bg-base px-2.5 text-xs text-ink-primary"
            />
            <input
              type="text"
              aria-label="Moteur"
              value={editEngine}
              onChange={(e) => setEditEngine(e.target.value)}
              className="h-9 rounded-lg border border-border-subtle bg-base px-2.5 text-xs text-ink-primary"
            />
          </div>
          <div>
            <label htmlFor="adm-edit-cover" className="block text-xs font-medium text-ink-secondary mb-1">
              URL Couverture
            </label>
            <input
              id="adm-edit-cover"
              type="text"
              value={editCover}
              onChange={(e) => setEditCover(e.target.value)}
              className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 font-mono text-xs text-ink-primary"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingGame(null)}
              className="rounded-lg border border-border-subtle bg-elevated px-4 py-2 text-xs font-medium text-ink-primary"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
            >
              {savingEdit ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        destructive
        isBusy={deleting}
        title="Supprimer ce jeu du catalogue ?"
        description={
          deleteTarget
            ? `La fiche « ${deleteTarget.title} » sera retirée définitivement. Cette opération est journalisée.`
            : ''
        }
        confirmLabel="Supprimer le jeu"
      />
    </div>
  );
}

// --- 6. CATÉGORIES (CRUD complet) ---
export function AdminCategoriesSection({
  categories,
  onRefreshCategories,
}: {
  categories: CategoryDto[];
  onRefreshCategories: () => Promise<void>;
}) {
  const pushToast = useToastStore((s) => s.pushToast);

  const [editingCat, setEditingCat] = useState<CategoryDto | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [iconName, setIconName] = useState('Gamepad2');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CategoryDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const startEdit = (cat: CategoryDto) => {
    setEditingCat(cat);
    setName(cat.name);
    setDescription(cat.description);
    setIconName(cat.iconName || 'Gamepad2');
  };

  const resetForm = () => {
    setEditingCat(null);
    setName('');
    setDescription('');
    setIconName('Gamepad2');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || `Jeux ${name.trim()}`,
        iconName: iconName.trim() || 'Gamepad2',
      };
      if (editingCat) {
        await categoriesApi.update(editingCat.id, payload);
        pushToast({ tone: 'success', title: 'Catégorie mise à jour' });
      } else {
        await categoriesApi.create(payload);
        pushToast({ tone: 'success', title: 'Catégorie créée' });
      }
      resetForm();
      await onRefreshCategories();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Opération refusée',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await categoriesApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      await onRefreshCategories();
      pushToast({ tone: 'info', title: 'Catégorie supprimée' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Suppression impossible',
        description: err instanceof Error ? err.message : 'Catégorie utilisée par des jeux',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-ink-primary">
          Catégories du catalogue ({categories.length})
        </h2>
        <p className="text-xs text-ink-secondary">
          Créez, modifiez et organisez les genres utilisés dans les filtres Web et Desktop.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-base p-4 md:grid-cols-12"
      >
        <div className="md:col-span-3">
          <label htmlFor="cat-name" className="block text-[11px] text-ink-muted mb-1">
            Nom de la catégorie
          </label>
          <input
            id="cat-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Roguelike"
            className="h-9 w-full rounded-lg border border-border-subtle bg-surface px-3 text-xs text-ink-primary"
          />
        </div>
        <div className="md:col-span-5">
          <label htmlFor="cat-desc" className="block text-[11px] text-ink-muted mb-1">
            Description
          </label>
          <input
            id="cat-desc"
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description affichée dans la navigation..."
            className="h-9 w-full rounded-lg border border-border-subtle bg-surface px-3 text-xs text-ink-primary"
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="cat-icon" className="block text-[11px] text-ink-muted mb-1">
            Icône Lucide
          </label>
          <input
            id="cat-icon"
            type="text"
            value={iconName}
            onChange={(e) => setIconName(e.target.value)}
            className="h-9 w-full rounded-lg border border-border-subtle bg-surface px-3 font-mono text-xs text-ink-primary"
          />
        </div>
        <div className="flex items-end gap-2 md:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="h-9 flex-1 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
          >
            {editingCat ? 'Modifier' : 'Ajouter'}
          </button>
          {editingCat ? (
            <button
              type="button"
              onClick={resetForm}
              className="h-9 rounded-lg border border-border-subtle bg-surface px-2.5 text-xs text-ink-secondary"
            >
              Annuler
            </button>
          ) : null}
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-border-subtle bg-base">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border-subtle bg-surface text-ink-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Nom
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Slug
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Description
              </th>
              <th scope="col" className="px-4 py-3 font-medium text-right">
                Jeux
              </th>
              <th scope="col" className="px-4 py-3 font-medium text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {categories.map((cat) => (
              <tr key={cat.id} className="hover:bg-elevated/40">
                <th scope="row" className="px-4 py-3 font-semibold text-ink-primary">
                  {cat.name}
                </th>
                <td className="px-4 py-3 font-mono text-ink-muted">{cat.slug}</td>
                <td className="px-4 py-3 text-ink-secondary">{cat.description}</td>
                <td className="px-4 py-3 text-right font-mono text-ink-primary tabular-nums">
                  {cat.gamesCount}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(cat)}
                      aria-label={`Modifier ${cat.name}`}
                      className="rounded-lg border border-border-subtle bg-surface p-1.5 text-ink-secondary hover:text-ink-primary"
                    >
                      <Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(cat)}
                      aria-label={`Supprimer ${cat.name}`}
                      className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-600 hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        destructive
        isBusy={deleting}
        title="Supprimer cette catégorie ?"
        description={
          deleteTarget
            ? `La catégorie « ${deleteTarget.name} » sera supprimée si aucun jeu verrouillé n'en dépend.`
            : ''
        }
        confirmLabel="Supprimer"
      />
    </div>
  );
}

// --- 7. DÉVELOPPEURS ---
export function AdminDevelopersSection() {
  const [studios, setStudios] = useState<DeveloperProfileDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    developersApi
      .list()
      .then((list) => setStudios(Array.isArray(list) ? list : []))
      .catch(() => setStudios([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = studios.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return s.studioName.toLowerCase().includes(q) || s.slug.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-primary">
            Studios développeurs ({studios.length})
          </h2>
          <p className="text-xs text-ink-secondary">
            Supervision des créateurs enregistrés, volume de jeux publiés et téléchargements cumulés.
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Rechercher un studio"
          placeholder="Filtrer un studio..."
          className="h-9 w-64 rounded-lg border border-border-subtle bg-base px-3 text-xs text-ink-primary"
        />
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl bg-base" />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border-subtle bg-base p-8 text-center text-xs text-ink-secondary">
          Aucun studio enregistré.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border-subtle bg-base">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle bg-surface text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Studio
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Statut
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Jeux publiés
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Téléchargements
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Vitrine
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filtered.map((st) => (
                <tr key={st.id} className="hover:bg-elevated/40">
                  <th scope="row" className="px-4 py-3 font-semibold text-ink-primary">
                    <div>{st.studioName}</div>
                    <div className="font-mono text-[11px] font-normal text-ink-muted">
                      /{st.slug}
                    </div>
                  </th>
                  <td className="px-4 py-3">
                    {st.isVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                        <UserCheck className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        Vérifié
                      </span>
                    ) : (
                      <span className="rounded-md bg-surface px-2 py-0.5 text-[11px] text-ink-muted">
                        Standard
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-ink-primary tabular-nums">
                    {st.publishedGamesCount}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-ink-secondary tabular-nums">
                    {st.totalDownloads}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/developers/${encodeURIComponent(st.slug)}`}
                      className="inline-flex items-center gap-1 text-accent-secondary-hover hover:underline"
                    >
                      <span>Ouvrir</span>
                      <ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// --- 9. VERSIONS ---
export function AdminVersionsSection({ catalogGames }: { catalogGames: GameSummaryDto[] }) {
  const pushToast = useToastStore((s) => s.pushToast);

  const [selectedGameId, setSelectedGameId] = useState(catalogGames[0]?.id ?? '');
  const [versions, setVersions] = useState<GameVersionDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [publishTarget, setPublishTarget] = useState<GameVersionDto | null>(null);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (!selectedGameId && catalogGames[0]) {
      setSelectedGameId(catalogGames[0].id);
    }
  }, [catalogGames, selectedGameId]);

  const loadVersions = async (gid: string) => {
    if (!gid) return;
    setLoading(true);
    try {
      const list = await versionsApi.listByGame(gid);
      setVersions(Array.isArray(list) ? list : []);
    } catch {
      setVersions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedGameId) {
      void loadVersions(selectedGameId);
    }
  }, [selectedGameId]);

  const handleConfirmPublish = async () => {
    if (!publishTarget) return;
    setPublishing(true);
    try {
      await versionsApi.publish(publishTarget.id);
      setPublishTarget(null);
      await loadVersions(selectedGameId);
      pushToast({ tone: 'success', title: `Version v${publishTarget.versionNumber} publiée` });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Publication refusée',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-primary">Gestion des versions SemVer</h2>
          <p className="text-xs text-ink-secondary">
            Consultez l'historique des versions par jeu, les notes de modération et forcez la publication si requis.
          </p>
        </div>

        <select
          aria-label="Sélectionner un jeu"
          value={selectedGameId}
          onChange={(e) => setSelectedGameId(e.target.value)}
          className="h-9 min-w-[240px] rounded-lg border border-border-subtle bg-base px-3 text-xs text-ink-primary"
        >
          {catalogGames.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title} (v{g.currentVersion})
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-xl bg-base" />
      ) : versions.length === 0 ? (
        <div className="rounded-xl border border-border-subtle bg-base p-8 text-center text-xs text-ink-secondary">
          Aucune version enregistrée pour ce jeu.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border-subtle bg-base">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle bg-surface text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Version
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Statut
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Changelog & Notes
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Builds
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Date
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {versions.map((ver) => (
                <tr key={ver.id} className="hover:bg-elevated/40">
                  <th scope="row" className="px-4 py-3 font-mono font-semibold text-ink-primary">
                    v{ver.versionNumber}
                  </th>
                  <td className="px-4 py-3">
                    <PublicationStatusBadge status={ver.status} />
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">
                    <p>{ver.changelog}</p>
                    {ver.moderationNotes ? (
                      <p className="mt-0.5 text-[11px] text-amber-300">
                        Note : {ver.moderationNotes}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-ink-primary tabular-nums">
                    {ver.builds?.length ?? 0}
                  </td>
                  <td className="px-4 py-3 text-right text-ink-muted">
                    {formatDate(ver.publishedAt || ver.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {ver.status !== 'Published' ? (
                      <button
                        type="button"
                        onClick={() => setPublishTarget(ver)}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-xs font-semibold text-accent-contrast hover:bg-accent-hover"
                      >
                        <Rocket className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                        <span>Publier</span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-emerald-400">En ligne</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(publishTarget)}
        onClose={() => setPublishTarget(null)}
        onConfirm={handleConfirmPublish}
        isBusy={publishing}
        title="Publier cette version dans le catalogue ?"
        description={
          publishTarget
            ? `La version v${publishTarget.versionNumber} deviendra immédiatement téléchargeable et jouable.`
            : ''
        }
        confirmLabel="Publier la version"
      />
    </div>
  );
}

// --- 10. FICHIERS (Inventaire des archives builds & manifestes) ---
export function AdminFilesSection({ catalogGames }: { catalogGames: GameSummaryDto[] }) {
  const pushToast = useToastStore((s) => s.pushToast);

  const [selectedGameId, setSelectedGameId] = useState(catalogGames[0]?.id ?? '');
  const [builds, setBuilds] = useState<Array<GameBuildDto & { versionNumber?: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [inspectedManifest, setInspectedManifest] = useState<GameManifest | null>(null);

  useEffect(() => {
    if (!selectedGameId && catalogGames[0]) {
      setSelectedGameId(catalogGames[0].id);
    }
  }, [catalogGames, selectedGameId]);

  useEffect(() => {
    async function loadFiles() {
      setLoading(true);
      try {
        const [versRes, storageRes] = await Promise.allSettled([
          selectedGameId ? versionsApi.listByGame(selectedGameId) : Promise.resolve([]),
          adminApi.getStorage(),
        ]);

        const byId = new Map<string, GameBuildDto & { versionNumber?: string }>();
        if (versRes.status === 'fulfilled' && Array.isArray(versRes.value)) {
          for (const v of versRes.value) {
            for (const b of v.builds ?? []) {
              byId.set(b.id, { ...b, versionNumber: v.versionNumber });
            }
          }
        }
        if (
          byId.size === 0 &&
          storageRes.status === 'fulfilled' &&
          Array.isArray(storageRes.value?.recentBuilds)
        ) {
          for (const b of storageRes.value.recentBuilds) {
            byId.set(b.id, b);
          }
        }
        setBuilds(Array.from(byId.values()));
      } finally {
        setLoading(false);
      }
    }
    void loadFiles();
  }, [selectedGameId]);

  const handleInspectManifest = async (buildId: string) => {
    try {
      const m = await buildsApi.getManifest(buildId);
      setInspectedManifest(m);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Manifeste indisponible',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-primary">
            Fichiers & Archives de builds ({builds.length})
          </h2>
          <p className="text-xs text-ink-secondary">
            Contrôle des archives distribuées, empreintes cryptographiques SHA-256 et points d'entrée.
          </p>
        </div>

        <select
          aria-label="Filtrer les fichiers par jeu"
          value={selectedGameId}
          onChange={(e) => setSelectedGameId(e.target.value)}
          className="h-9 min-w-[240px] rounded-lg border border-border-subtle bg-base px-3 text-xs text-ink-primary"
        >
          {catalogGames.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-xl bg-base" />
      ) : builds.length === 0 ? (
        <div className="rounded-xl border border-border-subtle bg-base p-8 text-center text-xs text-ink-secondary">
          Aucune archive binaire enregistrée pour cette sélection.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border-subtle bg-base">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle bg-surface text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Fichier
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Cible & Runtime
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Point d'entrée
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  SHA-256
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Taille
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {builds.map((b) => (
                <tr key={b.id} className="hover:bg-elevated/40">
                  <th scope="row" className="px-4 py-3 font-mono font-medium text-ink-primary">
                    <div>{b.fileName}</div>
                    {b.versionNumber ? (
                      <div className="text-[11px] font-normal text-ink-muted">
                        v{b.versionNumber}
                      </div>
                    ) : null}
                  </th>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PlatformBadges platforms={[b.platform]} />
                      <RuntimeBadge runtime={b.runtime} />
                      <span className="font-mono text-[11px] text-ink-muted">{b.architecture}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-ink-secondary">{b.entryPoint}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-emerald-300">
                    {b.sha256.slice(0, 20)}...
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-ink-primary tabular-nums">
                    {formatBytes(b.sizeBytes)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleInspectManifest(b.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface px-2.5 py-1 text-xs text-ink-primary hover:bg-elevated"
                      >
                        <FileJson className="h-3.5 w-3.5 text-accent-secondary-hover" strokeWidth={1.75} aria-hidden="true" />
                        <span>Manifeste</span>
                      </button>
                      <a
                        href={buildsApi.getDownloadUrl(b.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface px-2.5 py-1 text-xs text-ink-secondary hover:text-ink-primary"
                      >
                        <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Binaire</span>
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        open={Boolean(inspectedManifest)}
        onClose={() => setInspectedManifest(null)}
        title="Inspecteur de manifeste d'exécution"
        maxWidthClass="max-w-2xl"
      >
        <pre className="max-h-[60vh] overflow-auto rounded-xl bg-canvas p-4 font-mono text-xs text-emerald-300">
          {JSON.stringify(inspectedManifest, null, 2)}
        </pre>
      </ModalDialog>
    </div>
  );
}

// --- 11. STOCKAGE (/api/admin/storage) ---
export function AdminStorageSection() {
  const [storage, setStorage] = useState<AdminStorageStatsDto | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStorage = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getStorage();
      setStorage(res);
    } catch {
      setStorage(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStorage();
  }, []);

  const providerLabel = storage?.providerMode || storage?.provider || 'S3 / MinIO';
  const usedBytes = storage?.totalSizeBytes ?? storage?.usedBytes ?? storage?.totalBytes ?? 0;
  const totalObjects = storage?.totalObjects ?? storage?.objectsCount ?? 0;
  const healthy = storage?.isHealthy !== false;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-primary">
            Supervision du stockage objet S3
          </h2>
          <p className="text-xs text-ink-secondary">
            État du bucket distribuant les archives `.zip` (HTTP Range) et les illustrations vérifiées.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStorage()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-base px-3 py-2 text-xs font-medium text-ink-primary hover:bg-elevated"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Actualiser</span>
        </button>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl bg-base" />
      ) : !storage ? (
        <div className="rounded-xl border border-border-subtle bg-base p-8 text-center text-xs text-ink-secondary">
          Métriques de stockage indisponibles.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border-subtle bg-base p-4">
              <p className="text-xs text-ink-muted">État du service</p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{healthy ? 'Opérationnel' : 'Dégradé'}</span>
              </p>
              <p className="mt-1 font-mono text-[11px] text-ink-muted">{providerLabel}</p>
            </div>

            <div className="rounded-xl border border-border-subtle bg-base p-4">
              <p className="text-xs text-ink-muted">Bucket & Endpoint</p>
              <p className="mt-1 truncate font-mono text-sm font-semibold text-ink-primary">
                {storage.bucketName || 'gamelauncher'}
              </p>
              <p className="mt-1 truncate font-mono text-[11px] text-ink-muted">
                {storage.endpoint || 'Local S3'}
              </p>
            </div>

            <div className="rounded-xl border border-border-subtle bg-base p-4">
              <p className="text-xs text-ink-muted">Espace occupé</p>
              <p className="mt-1 text-xl font-semibold text-ink-primary tabular-nums">
                {formatBytes(usedBytes)}
              </p>
            </div>

            <div className="rounded-xl border border-border-subtle bg-base p-4">
              <p className="text-xs text-ink-muted">Objets stockés</p>
              <p className="mt-1 text-xl font-semibold text-accent-secondary-hover tabular-nums">
                {totalObjects}
              </p>
            </div>
          </div>

          {storage.recentBuilds?.length ? (
            <div className="rounded-xl border border-border-subtle bg-base p-4 space-y-3">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="text-xs font-semibold text-ink-primary">
                  Derniers builds enregistrés dans le stockage
                </h3>
              </div>
              <div className="space-y-2">
                {storage.recentBuilds.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-xs"
                  >
                    <span className="font-mono text-ink-primary">
                      {b.fileName} ({b.platform}/{b.runtime})
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                      {formatBytes(b.sizeBytes)} • SHA-256 {b.sha256.slice(0, 16)}...
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
