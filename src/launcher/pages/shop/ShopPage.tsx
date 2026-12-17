import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Eye,
  Flag,
  Heart,
  PackageOpen,
  Palette,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { PageHeader } from '@/launcher/components';
import { useLauncherStore } from '@/launcher/store';
import { isLocalSuperAdmin } from '@/launcher/localAdmin';
import { useToastStore } from '@/stores/toastStore';
import { collectMissingComponents } from '@/launcher/presets/registry';
import { isPlainObject } from '@/launcher/presets/schema';
import {
  SHOP_CATEGORIES,
  ratingSummary,
  shopCategoryLabel,
  type ShopCategory,
  type ShopListing,
  type ShopListingStatus,
} from '@/launcher/shop/types';
import { useShopStore } from '@/launcher/shop/store';
import { describeShopPayload } from '@/launcher/shop/validation';
import { ShopPublishDialog } from '@/launcher/shop/ShopPublishDialog';

type ShopScope = 'all' | 'favorites' | 'mine' | 'moderation';
type ShopSort = 'recent' | 'name' | 'rating';

const STATUS_LABELS: Record<ShopListingStatus, string> = {
  published: 'Publiée',
  pending: 'En attente de modération',
  rejected: 'Rejetée',
  hidden: 'Masquée',
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function widgetConsentRequired(listing: ShopListing): boolean {
  if (listing.kind === 'widgets') return true;
  return (
    listing.kind === 'community-packs' &&
    Array.isArray(listing.payload.items) &&
    listing.payload.items.some((item) => isPlainObject(item) && item.kind === 'widgets')
  );
}

function listingWidgetPermissions(listing: ShopListing): string[] {
  const permissions = new Set<string>();
  const addFrom = (value: unknown) => {
    if (!isPlainObject(value) || !Array.isArray(value.permissions)) return;
    for (const permission of value.permissions) {
      if (typeof permission === 'string') permissions.add(permission);
    }
  };
  if (listing.kind === 'widgets') {
    addFrom(listing.payload.widget);
  } else if (listing.kind === 'community-packs' && Array.isArray(listing.payload.items)) {
    for (const item of listing.payload.items) {
      if (isPlainObject(item) && item.kind === 'widgets' && isPlainObject(item.payload)) {
        addFrom(item.payload.widget);
      }
    }
  }
  return Array.from(permissions);
}

function StatusBadge({ status, reason }: { status: ShopListingStatus; reason?: string }) {
  if (status === 'published') return null;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-amber-300/25 bg-amber-300/10 px-2 py-0.5 text-[10px] font-semibold text-amber-100"
      title={reason}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function ShopPage() {
  const profile = useLauncherStore((state) => state.profile);
  const pushToast = useToastStore((state) => state.pushToast);
  const listings = useShopStore((state) => state.listings);
  const favorites = useShopStore((state) => state.favorites);
  const ratings = useShopStore((state) => state.ratings);
  const reports = useShopStore((state) => state.reports);
  const moderate = useShopStore((state) => state.moderate);
  const removeListing = useShopStore((state) => state.removeListing);
  const toggleFavorite = useShopStore((state) => state.toggleFavorite);
  const rateListing = useShopStore((state) => state.rateListing);
  const reportListing = useShopStore((state) => state.reportListing);
  const installListing = useShopStore((state) => state.installListing);

  const account = (profile?.pseudo ?? 'local').trim() || 'local';
  const isAdmin = isLocalSuperAdmin(profile);
  const isOwner = (listing: ShopListing) =>
    Boolean(profile?.pseudo) && listing.author.toLowerCase() === profile!.pseudo.trim().toLowerCase();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | ShopCategory>('all');
  const [scope, setScope] = useState<ShopScope>('all');
  const [sort, setSort] = useState<ShopSort>('recent');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [widgetConsent, setWidgetConsent] = useState(false);

  const favoriteIds = favorites[account] ?? [];

  const publishedCountByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const listing of listings) {
      if (listing.status !== 'published') continue;
      counts[listing.kind] = (counts[listing.kind] ?? 0) + 1;
    }
    return counts;
  }, [listings]);

  const visibleListings = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = listings.filter((listing) => {
      if (scope === 'moderation') {
        // Vue de modération : toutes les publications, y compris signalées.
        if (!isAdmin) return false;
      } else if (scope === 'mine') {
        if (!isOwner(listing)) return false;
      } else {
        if (listing.status !== 'published') return false;
        if (scope === 'favorites' && !favoriteIds.includes(listing.id)) return false;
      }
      if (category !== 'all' && listing.kind !== category) return false;
      if (!needle) return true;
      return (
        listing.name.toLowerCase().includes(needle) ||
        listing.author.toLowerCase().includes(needle) ||
        listing.description.toLowerCase().includes(needle) ||
        shopCategoryLabel(listing.kind).toLowerCase().includes(needle)
      );
    });
    const sorted = [...filtered];
    if (sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    else if (sort === 'rating') {
      sorted.sort(
        (a, b) => ratingSummary(ratings[b.id]).average - ratingSummary(ratings[a.id]).average,
      );
    } else {
      sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    return sorted;
  }, [listings, scope, isAdmin, profile, category, query, sort, favoriteIds, ratings]);

  const previewListing = previewId ? listings.find((listing) => listing.id === previewId) ?? null : null;
  const reportListingTarget = reportId
    ? listings.find((listing) => listing.id === reportId) ?? null
    : null;

  const handleInstall = (listing: ShopListing) => {
    const result = installListing(listing.id, account);
    pushToast(
      result.ok
        ? { tone: 'success', title: 'Personnalisation installée', description: result.message }
        : { tone: 'error', title: 'Installation impossible', description: result.error },
    );
    if (result.ok) setPreviewId(null);
    return result.ok;
  };

  const handleModerate = (
    listing: ShopListing,
    status: 'published' | 'rejected' | 'hidden',
  ) => {
    const ok = moderate(listing.id, status, isAdmin);
    pushToast(
      ok
        ? {
            tone: 'info',
            title: 'Modération mise à jour',
            description: `${listing.name} : ${STATUS_LABELS[status].toLowerCase()}.`,
          }
        : { tone: 'error', title: 'Modération refusée', description: 'Action réservée au Super Admin local.' },
    );
  };

  const handleReportSubmit = () => {
    if (!reportListingTarget) return;
    const result = reportListing(reportListingTarget.id, account, reportReason);
    if (!result.ok) {
      setReportError(result.error ?? 'Signalement impossible.');
      return;
    }
    pushToast({
      tone: 'success',
      title: 'Signalement envoyé',
      description: 'La publication sera vérifiée par la modération locale.',
    });
    setReportId(null);
    setReportReason('');
    setReportError(null);
  };

  const emptyBoutique = listings.length === 0;

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Boutique de personnalisation"
        description="Découvre, prévisualise et installe des thèmes, presets, widgets, fonds et packs publiés sur cet appareil. Tout est gratuit : aucun paiement n’est activé."
        actions={
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setPublishOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Publier une création
            </button>
            <Link
              to="/themes"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" /> Éditeur de thèmes
            </Link>
            <Link
              to="/presets"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <PackageOpen className="h-3.5 w-3.5" aria-hidden="true" /> Presets & packs
            </Link>
          </div>
        }
      />

      <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-[11px] text-ink-muted">
        Boutique locale : les publications sont créées et stockées sur cet appareil, sans serveur ni
        paiement. Publie une création ici ou depuis l’éditeur de thèmes, Presets & packs, Widgets et
        Profils d’usage. Un contenu signalé par plusieurs comptes passe en attente de modération et
        une mise à jour par son auteur ne contourne jamais ce statut.
      </div>

      {emptyBoutique ? (
        <section
          aria-label="Boutique vide"
          className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center"
        >
          <Store className="mx-auto h-9 w-9 text-ink-muted" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-ink-primary">La boutique est vide pour l’instant</h2>
          <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-ink-secondary">
            Aucune publication fictive n’est affichée. Publie une création réelle depuis ce bouton,
            l’éditeur de thèmes, Presets & packs, Widgets ou Profils d’usage.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link
              to="/themes"
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90"
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" /> Créer un thème
            </Link>
            <Link
              to="/presets"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.06]"
            >
              <PackageOpen className="h-3.5 w-3.5" aria-hidden="true" /> Ouvrir Presets & packs
            </Link>
          </div>
        </section>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-white/10 bg-black/20 p-0.5" role="group" aria-label="Portée">
              {(
                [
                  { id: 'all', label: 'Explorer' },
                  { id: 'favorites', label: 'Favoris' },
                  { id: 'mine', label: 'Mes publications' },
                  ...(isAdmin ? [{ id: 'moderation', label: 'Modération' }] : []),
                ] as { id: ShopScope; label: string }[]
              ).map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={scope === entry.id}
                  onClick={() => setScope(entry.id)}
                  className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium ${
                    scope === entry.id
                      ? 'bg-white/[0.12] text-ink-primary'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            <label className="relative min-w-[12rem] flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                aria-label="Rechercher dans la boutique"
                placeholder="Rechercher une création, un auteur…"
                onChange={(event) => setQuery(event.target.value)}
                className="w-full rounded-lg border border-white/12 bg-black/20 py-2 pl-8 pr-2.5 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              />
            </label>
            <select
              value={category}
              aria-label="Catégorie"
              onChange={(event) => setCategory(event.target.value as 'all' | ShopCategory)}
              className="rounded-lg border border-white/12 bg-base px-2.5 py-2 text-xs text-ink-primary outline-none focus:border-accent/60"
            >
              <option value="all">Toutes les catégories</option>
              {SHOP_CATEGORIES.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label} ({publishedCountByCategory[entry.id] ?? 0})
                </option>
              ))}
            </select>
            <select
              value={sort}
              aria-label="Trier"
              onChange={(event) => setSort(event.target.value as ShopSort)}
              className="rounded-lg border border-white/12 bg-base px-2.5 py-2 text-xs text-ink-primary outline-none focus:border-accent/60"
            >
              <option value="recent">Plus récentes</option>
              <option value="name">Nom (A→Z)</option>
              <option value="rating">Mieux notées</option>
            </select>
          </div>

          {visibleListings.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-6 text-center text-xs text-ink-secondary">
              Aucune publication ne correspond à ces filtres.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="shop-grid">
              {visibleListings.map((listing) => {
                const summary = ratingSummary(ratings[listing.id]);
                const ownRating = ratings[listing.id]?.[account]?.rating ?? 0;
                const isFav = favoriteIds.includes(listing.id);
                const reportCount = (reports[listing.id] ?? []).length;
                const owner = isOwner(listing);
                return (
                  <article
                    key={listing.id}
                    aria-label={listing.name}
                    className="liquid-glass-panel flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
                  >
                    <div className="relative aspect-[16/9] w-full bg-black/30">
                      {listing.images[0] ? (
                        <img
                          src={listing.images[0]}
                          alt={`Aperçu de ${listing.name}`}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : null}
                      <span className="absolute left-2 top-2 rounded-full border border-white/15 bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur">
                        {shopCategoryLabel(listing.kind)}
                      </span>
                      <button
                        type="button"
                        aria-label={`${isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'} — ${listing.name}`}
                        aria-pressed={isFav}
                        onClick={() => toggleFavorite(listing.id, account)}
                        className={`absolute right-2 top-2 rounded-full border p-1.5 backdrop-blur ${
                          isFav
                            ? 'border-rose-300/40 bg-rose-400/25 text-rose-100'
                            : 'border-white/15 bg-black/60 text-white/80 hover:text-white'
                        }`}
                      >
                        <Heart className="h-3.5 w-3.5" aria-hidden="true" fill={isFav ? 'currentColor' : 'none'} />
                      </button>
                    </div>

                    <div className="flex flex-1 flex-col gap-2 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="truncate text-sm font-semibold text-ink-primary">{listing.name}</h2>
                          <p className="truncate text-[11px] text-ink-muted">
                            par {listing.author} · v{listing.version}
                          </p>
                        </div>
                        <StatusBadge status={listing.status} reason={listing.moderationReason} />
                      </div>
                      {listing.description ? (
                        <p className="line-clamp-2 text-[11px] leading-relaxed text-ink-secondary">
                          {listing.description}
                        </p>
                      ) : null}
                      {listing.moderationReason && listing.status !== 'published' ? (
                        <p className="text-[10px] text-amber-100/80">{listing.moderationReason}</p>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-ink-muted">
                        <span className="rounded border border-white/10 px-1.5 py-0.5 text-emerald-200/90">Gratuit</span>
                        <span>Mise à jour le {formatDate(listing.updatedAt)}</span>
                      </div>

                      <p className="text-[10px] text-ink-muted">
                        Compatible Onyx Boot ≥ {listing.compatibility.minLauncher} ·{' '}
                        {listing.compatibility.platforms.join(', ')}
                      </p>
                      <p className="text-[10px] text-ink-muted">
                        {listing.dependencies.length > 0
                          ? `Dépendances : ${listing.dependencies.join(', ')}`
                          : 'Aucune dépendance'}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-0.5" role="group" aria-label={`Note de ${listing.name}`}>
                          {[1, 2, 3, 4, 5].map((value) => (
                            <button
                              key={value}
                              type="button"
                              aria-label={`Noter ${value} étoile${value > 1 ? 's' : ''} — ${listing.name}`}
                              aria-pressed={ownRating === value}
                              onClick={() => {
                                rateListing(listing.id, account, value);
                                pushToast({ tone: 'success', title: 'Note enregistrée', description: `${listing.name} : ${value}/5.` });
                              }}
                              className={`rounded p-0.5 ${
                                value <= (ownRating || Math.round(summary.average))
                                  ? 'text-amber-300'
                                  : 'text-ink-muted hover:text-amber-200'
                              }`}
                            >
                              <Star
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                                fill={value <= (ownRating || Math.round(summary.average)) ? 'currentColor' : 'none'}
                              />
                            </button>
                          ))}
                          <span className="ml-1 text-[10px] text-ink-muted" data-testid={`rating-summary-${listing.id}`}>
                            {summary.count > 0 ? `${summary.average}/5 (${summary.count})` : 'Pas encore noté'}
                          </span>
                        </div>
                        {reportCount > 0 && isAdmin ? (
                          <span className="text-[10px] text-amber-100/80">{reportCount} signalement{reportCount > 1 ? 's' : ''}</span>
                        ) : null}
                      </div>

                      <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          aria-label={`Prévisualiser ${listing.name}`}
                          onClick={() => {
                            setWidgetConsent(false);
                            setPreviewId(listing.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Prévisualiser
                        </button>
                        {listing.status === 'published' ? (
                          <button
                            type="button"
                            aria-label={`Installer ${listing.name}`}
                            onClick={() => {
                              if (widgetConsentRequired(listing)) {
                                setWidgetConsent(false);
                                setPreviewId(listing.id);
                              } else {
                                handleInstall(listing);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast hover:opacity-90"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" /> Installer
                          </button>
                        ) : null}
                        <button
                          type="button"
                          aria-label={`Signaler ${listing.name}`}
                          onClick={() => {
                            setReportId(listing.id);
                            setReportReason('');
                            setReportError(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-rose-100"
                        >
                          <Flag className="h-3.5 w-3.5" aria-hidden="true" /> Signaler
                        </button>
                        {owner || isAdmin ? (
                          <button
                            type="button"
                            aria-label={`Supprimer ${listing.name}`}
                            onClick={() => {
                              const ok = removeListing(listing.id, { pseudo: account, isAdmin });
                              if (ok) {
                                pushToast({ tone: 'info', title: 'Publication supprimée', description: listing.name });
                                if (previewId === listing.id) setPreviewId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-300/20 px-2.5 py-1.5 text-[11px] font-medium text-rose-100/90 hover:bg-rose-400/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Supprimer
                          </button>
                        ) : null}
                      </div>

                      {scope === 'moderation' && isAdmin ? (
                        <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-2" role="group" aria-label={`Modération de ${listing.name}`}>
                          <span className="w-full text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                            Modération · {STATUS_LABELS[listing.status]}
                          </span>
                          <button
                            type="button"
                            aria-label={`Valider ${listing.name}`}
                            onClick={() => handleModerate(listing, 'published')}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/25 px-2 py-1 text-[10px] font-medium text-emerald-100 hover:bg-emerald-400/10"
                          >
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Valider
                          </button>
                          <button
                            type="button"
                            aria-label={`Rejeter ${listing.name}`}
                            onClick={() => handleModerate(listing, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-300/25 px-2 py-1 text-[10px] font-medium text-amber-100 hover:bg-amber-400/10"
                          >
                            <X className="h-3 w-3" aria-hidden="true" /> Rejeter
                          </button>
                          <button
                            type="button"
                            aria-label={`Masquer ${listing.name}`}
                            onClick={() => handleModerate(listing, 'hidden')}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[10px] font-medium text-ink-secondary hover:bg-white/[0.06]"
                          >
                            Masquer
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {previewListing ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setPreviewId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Aperçu de ${previewListing.name}`}
            className="glass-panel max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/12 bg-base p-4 shadow-strong"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink-primary">{previewListing.name}</h2>
                <p className="text-[11px] text-ink-muted">
                  {shopCategoryLabel(previewListing.kind)} · v{previewListing.version} · par {previewListing.author}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fermer l’aperçu"
                onClick={() => setPreviewId(null)}
                className="rounded-lg border border-white/12 p-1.5 text-ink-secondary hover:bg-white/[0.06]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {previewListing.images[0] ? (
              <img
                src={previewListing.images[0]}
                alt={`Aperçu de ${previewListing.name}`}
                className="mt-3 aspect-[16/9] w-full rounded-xl border border-white/10 object-cover"
              />
            ) : null}
            {previewListing.description ? (
              <p className="mt-3 text-xs leading-relaxed text-ink-secondary">{previewListing.description}</p>
            ) : null}
            <ul className="mt-3 space-y-1 text-[11px] text-ink-secondary">
              {describeShopPayload(previewListing.kind, previewListing.payload).map((line, index) => (
                <li key={`${line}-${index}`} className="rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1.5">
                  {line}
                </li>
              ))}
            </ul>
            {previewListing.kind === 'presets' && isPlainObject(previewListing.payload.preset) ? (
              (() => {
                const missing = collectMissingComponents(
                  isPlainObject(previewListing.payload.preset.payload)
                    ? (previewListing.payload.preset.payload as Record<string, unknown>)
                    : {},
                );
                if (missing.length === 0) return null;
                return (
                  <div className="mt-3 rounded-lg border border-amber-300/25 bg-amber-300/10 p-2.5 text-[11px] text-amber-100">
                    <p className="font-semibold">Composants manquants sur ce launcher :</p>
                    <ul className="mt-1 list-disc pl-4">
                      {missing.map((entry, index) => (
                        <li key={`${entry.section}-${entry.item}-${index}`}>
                          {entry.section} · {entry.item} — {entry.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()
            ) : null}
            {widgetConsentRequired(previewListing) ? (
              <div className="mt-3 rounded-lg border border-amber-300/25 bg-amber-300/10 p-2.5 text-[11px] text-amber-100">
                <p className="font-semibold">Widget communautaire isolé</p>
                <p className="mt-1">
                  Permissions demandées :{' '}
                  {listingWidgetPermissions(previewListing).join(', ') || 'aucune'}. Le code tourne
                  dans une iframe sans réseau ni accès au launcher.
                </p>
                <label className="mt-2 flex items-start gap-2 text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={widgetConsent}
                    onChange={(event) => setWidgetConsent(event.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent-primary)]"
                  />
                  J’ai lu les permissions et j’autorise l’installation de ce widget dans son bac à sable.
                </label>
              </div>
            ) : null}
            <p className="mt-3 text-[10px] text-ink-muted">
              Compatibilité : Onyx Boot ≥ {previewListing.compatibility.minLauncher} ·{' '}
              {previewListing.compatibility.platforms.join(', ')} · Gratuit · Mise à jour le{' '}
              {formatDate(previewListing.updatedAt)}
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewId(null)}
                className="rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.06]"
              >
                Fermer
              </button>
              {previewListing.status === 'published' ? (
                <button
                  type="button"
                  disabled={widgetConsentRequired(previewListing) && !widgetConsent}
                  onClick={() => handleInstall(previewListing)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" /> Installer
                </button>
              ) : (
                <span className="self-center text-[11px] text-amber-100">
                  {STATUS_LABELS[previewListing.status]} : installation indisponible.
                </span>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {reportListingTarget ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setReportId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Signaler la publication"
            className="glass-panel w-full max-w-md rounded-2xl border border-white/12 bg-base p-4 shadow-strong"
          >
            <h2 className="text-sm font-semibold text-ink-primary">Signaler « {reportListingTarget.name} »</h2>
            <p className="mt-1 text-[11px] text-ink-secondary">
              Explique brièvement le problème (contenu trompeur, illisible, inapproprié…). Deux
              signalements de comptes différents placent la publication en attente de modération.
            </p>
            <textarea
              value={reportReason}
              rows={3}
              maxLength={300}
              aria-label="Motif du signalement"
              onChange={(event) => setReportReason(event.target.value)}
              className="mt-3 w-full resize-none rounded-lg border border-white/12 bg-black/20 px-2.5 py-2 text-xs text-ink-primary outline-none focus:border-accent/60"
              placeholder="Motif du signalement…"
            />
            {reportError ? (
              <p role="alert" className="mt-1.5 text-[11px] text-rose-200">
                {reportError}
              </p>
            ) : null}
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportId(null)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.06]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleReportSubmit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast hover:opacity-90"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" /> Envoyer le signalement
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {publishOpen ? <ShopPublishDialog onClose={() => setPublishOpen(false)} /> : null}
    </div>
  );
}
