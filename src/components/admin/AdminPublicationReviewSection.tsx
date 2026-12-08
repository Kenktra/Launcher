import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  FileArchive,
  Fingerprint,
  Gamepad2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Store,
  XCircle,
} from 'lucide-react';
import type { PublicationStatusName, StudioProjectDto } from '@/api/platformApi';
import { platformApi } from '@/api/platformApi';
import { CoverImage } from '@/components/ui/CoverImage';
import { formatBytes, formatDateTime } from '@/config/env';
import { useToastStore } from '@/stores/toastStore';
import { useAuthStore } from '@/stores/authStore';
import { STATUS_LABEL } from '@/pages/StudioDashboardPage';

type QueueTab = 'pending' | 'approved' | 'live';

function StatusChip({ status }: { status: PublicationStatusName }) {
  const tone =
    status === 'Published'
      ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
      : status === 'Approved'
        ? 'border-sky-400/30 bg-sky-400/10 text-sky-200'
        : status === 'Rejected'
          ? 'border-red-400/30 bg-red-400/10 text-red-200'
          : status === 'ChangesRequested'
            ? 'border-orange-400/30 bg-orange-400/10 text-orange-200'
            : 'border-amber-400/30 bg-amber-400/10 text-amber-200';
  return <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${tone}`}>{STATUS_LABEL[status]}</span>;
}

export function AdminPublicationReviewSection() {
  const isSuperAdmin = useAuthStore((s) => s.hasAnyRole(['SuperAdmin']));
  const pushToast = useToastStore((s) => s.pushToast);
  const [projects, setProjects] = useState<StudioProjectDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<QueueTab>('pending');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await platformApi.adminProjects();
      setProjects(list);
      if (!selectedId) {
        const first = list.find((p) => p.status === 'PendingReview') ?? list.find((p) => p.status === 'Approved');
        setSelectedId(first?.id ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File de publication indisponible');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    if (tab === 'pending') return projects.filter((p) => p.status === 'PendingReview');
    if (tab === 'approved') return projects.filter((p) => p.status === 'Approved' || p.status === 'Scheduled');
    return projects.filter((p) => p.status === 'Published' || p.status === 'Suspended');
  }, [projects, tab]);

  const selected = filtered.find((p) => p.id === selectedId) ?? filtered[0] ?? null;
  const pendingVersion = selected?.versions.find((v) => v.id === selected.pendingVersionId) ?? null;
  const approvedVersion = selected?.versions.find((v) => v.status === 'Approved') ?? null;
  const publishedVersion = selected?.versions.find((v) => v.id === selected.publishedVersionId) ?? null;
  const reviewVersion = pendingVersion ?? approvedVersion ?? publishedVersion;

  const act = async (action: 'approve' | 'reject' | 'changes' | 'publish' | 'suspend') => {
    if (!selected) return;
    if ((action === 'reject' || action === 'changes' || action === 'suspend') && reason.trim().length < 5) {
      pushToast({ tone: 'warning', title: 'Motif requis', description: 'Décrivez précisément la décision.' });
      return;
    }
    setBusy(action);
    try {
      if (action === 'approve') await platformApi.approvePublication(selected.id, reason.trim() || undefined);
      if (action === 'reject') await platformApi.rejectPublication(selected.id, reason.trim());
      if (action === 'changes') await platformApi.requestPublicationChanges(selected.id, reason.trim());
      if (action === 'publish') await platformApi.publishProject(selected.id);
      if (action === 'suspend') await platformApi.suspendProject(selected.id, reason.trim());
      pushToast({
        tone: 'success',
        title:
          action === 'approve'
            ? 'Publication approuvée'
            : action === 'reject'
              ? 'Publication refusée'
              : action === 'changes'
                ? 'Modifications demandées'
                : action === 'publish'
                  ? 'Jeu publié dans DISCOVER'
                  : 'Jeu suspendu',
      });
      setReason('');
      await load();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Action refusée', description: err instanceof Error ? err.message : '' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">Contrôle</p>
          <h1 className="mt-1.5 text-xl font-semibold tracking-tight">Publication Review</h1>
          <p className="mt-0.5 max-w-2xl text-xs text-ink-secondary">
            Chaque soumission est examinée avant toute mise en ligne. Aucun fichier n’est exécuté ;
            les contrôles affichés proviennent du serveur.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/14 px-3 text-xs hover:bg-white/[0.06]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Actualiser
        </button>
      </header>

      {error ? (
        <div className="rounded-xl border border-red-400/25 bg-red-500/10 px-4 py-3 text-xs text-red-100">{error}</div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
        <section className="glass-card flex max-h-[70vh] flex-col overflow-hidden rounded-2xl">
          <div className="flex items-center gap-1 border-b border-white/10 p-2">
            {[
              ['pending', `À vérifier (${projects.filter((p) => p.status === 'PendingReview').length})`],
              ['approved', `À publier (${projects.filter((p) => p.status === 'Approved' || p.status === 'Scheduled').length})`],
              ['live', `En ligne (${projects.filter((p) => p.status === 'Published').length})`],
            ].map(([key, label]) => (
              <button
                key={key as string}
                type="button"
                onClick={() => {
                  setTab(key as QueueTab);
                  setSelectedId(null);
                }}
                className={`rounded-full px-3 py-1.5 text-[11px] font-medium ${
                  tab === key ? 'bg-white text-black' : 'text-ink-secondary hover:bg-white/[0.08]'
                }`}
              >
                {label as string}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {loading ? (
              <div className="space-y-2 p-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-white/[0.05]" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <CheckCircle2 className="h-5 w-5 text-emerald-300/80" />
                <p className="text-xs text-ink-secondary">Aucun dossier dans cet état</p>
                <p className="text-[10px] text-ink-muted">Les nouvelles soumissions apparaissent automatiquement.</p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {filtered.map((project) => (
                  <li key={project.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(project.id)}
                      className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                        selected?.id === project.id
                          ? 'border-white/25 bg-white/[0.08]'
                          : 'border-transparent hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="h-10 w-14 shrink-0 overflow-hidden rounded-lg border border-white/12">
                        <CoverImage src={project.coverImageUrl} alt="" fallbackTitle={project.title} className="h-full w-full object-cover" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">{project.title}</span>
                        <span className="block truncate text-[10px] text-ink-muted">
                          {project.studioName} · v{reviewVersion?.versionNumber ?? '—'}
                        </span>
                      </span>
                      <StatusChip status={project.status} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="glass-card rounded-2xl p-5">
          {!selected ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
              <Gamepad2 className="h-6 w-6 text-ink-muted" />
              <p className="text-xs text-ink-secondary">Sélectionnez un dossier</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-lg font-semibold">{selected.title}</h2>
                    <StatusChip status={selected.status} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    <Store className="mr-1 inline h-3 w-3" />
                    {selected.studioName} · soumis par {reviewVersion?.createdBy ?? selected.createdBy} ·{' '}
                    {reviewVersion?.submittedAt ? formatDateTime(reviewVersion.submittedAt) : 'non soumis'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selected.publishedVersionId ? (
                    <a
                      href={`/games/${selected.slug}`}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/14 px-2.5 text-[11px] hover:bg-white/[0.06]"
                    >
                      <ExternalLink className="h-3 w-3" /> Fiche publique
                    </a>
                  ) : null}
                  <a
                    href={`/studios/${selected.studioSlug}`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/14 px-2.5 text-[11px] hover:bg-white/[0.06]"
                  >
                    <Store className="h-3 w-3" /> Studio
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Version', reviewVersion?.versionNumber ?? '—'],
                  ['Plateformes', selected.platforms.join(', ') || '—'],
                  ['Taille', formatBytes((reviewVersion?.files ?? []).reduce((a, f) => a + f.sizeBytes, 0))],
                  ['Fichiers', String(reviewVersion?.files.length ?? 0)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
                    <p className="text-[9px] uppercase tracking-wider text-ink-muted">{label}</p>
                    <p className="mt-0.5 truncate font-mono text-[11px]">{value}</p>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="text-xs font-semibold">Description</h3>
                <p className="mt-1 whitespace-pre-line text-[11px] leading-relaxed text-ink-secondary">
                  {selected.description || selected.shortDescription || 'Aucune description.'}
                </p>
                {reviewVersion?.changelog ? (
                  <p className="mt-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] text-ink-secondary">
                    <span className="font-medium text-ink-primary">Notes de version : </span>
                    {reviewVersion.changelog}
                  </p>
                ) : null}
              </div>

              {selected.screenshots.length > 0 ? (
                <div>
                  <h3 className="text-xs font-semibold">Images</h3>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {selected.screenshots.slice(0, 6).map((url, index) => (
                      <div key={`${url}-${index}`} className="h-16 overflow-hidden rounded-md border border-white/10">
                        <CoverImage src={url} alt="" fallbackTitle={`Capture ${index + 1}`} className="h-full w-full object-cover" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div>
                <h3 className="text-xs font-semibold">Fichiers &amp; contrôles</h3>
                {(reviewVersion?.files.length ?? 0) === 0 ? (
                  <p className="mt-1 text-[11px] text-ink-muted">Aucun fichier téléversé.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1.5">
                    {reviewVersion!.files.map((file) => (
                      <li key={file.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <FileArchive className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                          <p className="min-w-0 flex-1 truncate text-[11px] font-medium">{file.name}</p>
                          <button
                            type="button"
                            onClick={() => {
                              void platformApi
                                .downloadProjectFile(file.id)
                                .then((blob) => {
                                  const url = URL.createObjectURL(blob);
                                  const link = document.createElement('a');
                                  link.href = url;
                                  link.download = file.name;
                                  link.click();
                                  URL.revokeObjectURL(url);
                                })
                                .catch((error: unknown) => {
                                  pushToast({
                                    tone: 'error',
                                    title: 'Téléchargement impossible',
                                    description: error instanceof Error ? error.message : 'Erreur inconnue.',
                                  });
                                });
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-white/14 px-2 text-[10px] hover:bg-white/[0.06]"
                          >
                            <Download className="h-3 w-3" /> Télécharger
                          </button>
                        </div>
                        <p className="mt-1 break-all font-mono text-[9px] text-ink-muted">
                          {formatBytes(file.sizeBytes)} · {file.platform}/{file.architecture} · {file.runtime}
                        </p>
                        <p className="break-all font-mono text-[9px] text-ink-muted">
                          <Fingerprint className="mr-1 inline h-2.5 w-2.5" /> SHA-256 {file.sha256}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1 text-[9px]">
                          <span className={`rounded-full border px-1.5 py-0.5 ${file.checks.checksum === 'verified' ? 'border-emerald-400/25 text-emerald-200' : 'border-red-400/25 text-red-200'}`}>
                            Empreinte {file.checks.checksum === 'verified' ? 'vérifiée' : 'manquante'}
                          </span>
                          <span className={`rounded-full border px-1.5 py-0.5 ${file.checks.magicBytes === 'verified' ? 'border-emerald-400/25 text-emerald-200' : 'border-amber-400/25 text-amber-200'}`}>
                            Format {file.checks.magicBytes === 'verified' ? 'cohérent' : 'non reconnu'}
                          </span>
                          <span className="rounded-full border border-amber-400/25 px-1.5 py-0.5 text-amber-200">
                            Antivirus non disponible
                          </span>
                          <span className={`rounded-full border px-1.5 py-0.5 ${file.checks.forbiddenContent === 'clean' ? 'border-white/14 text-ink-muted' : 'border-red-400/30 text-red-200'}`}>
                            Contenu {file.checks.forbiddenContent === 'clean' ? 'sans motif interdit' : 'suspect'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-ink-muted">
                  <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
                  Les vérifications sont structurelles. Aucun antivirus n’étant disponible, la décision
                  humaine reste requise et aucun fichier n’est exécuté par la plateforme.
                </p>
              </div>

              {selected.reviewHistory.length > 0 ? (
                <div>
                  <h3 className="text-xs font-semibold">Historique</h3>
                  <ol className="mt-1.5 space-y-1.5 border-l border-white/12 pl-3">
                    {selected.reviewHistory.slice(0, 6).map((event) => (
                      <li key={event.id} className="relative">
                        <span className="absolute -left-[17px] top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
                        <p className="text-[11px]">
                          <span className="font-medium">{STATUS_LABEL[event.toStatus]}</span>{' '}
                          <span className="text-ink-muted">· {formatDateTime(event.at)} · {event.actorUserName}</span>
                        </p>
                        {event.reason ? <p className="text-[10px] text-ink-muted">{event.reason}</p> : null}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}

              <div className="space-y-2.5 rounded-xl border border-white/12 bg-white/[0.03] p-3.5">
                <label htmlFor="review-reason" className="block text-[11px] font-medium text-ink-secondary">
                  Motif / instructions (obligatoire pour refus, modifications et suspension)
                </label>
                <textarea
                  id="review-reason"
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex: capture manquante, exécutable non signé, description incomplète…"
                  className="w-full rounded-lg border border-white/14 bg-black/20 px-2.5 py-2 text-[11px]"
                />
                <div className="flex flex-wrap gap-2">
                  {!isSuperAdmin ? (
                    <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-ink-secondary">
                      Consultation seule : seul le Super Admin peut approuver, refuser ou publier un jeu.
                    </p>
                  ) : null}
                  {isSuperAdmin && selected.status === 'PendingReview' ? (
                    <>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void act('approve')}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[11px] font-semibold text-accent-contrast disabled:opacity-50"
                      >
                        {busy === 'approve' ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />} Approuver
                      </button>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void act('changes')}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-orange-400/30 bg-orange-400/10 px-3 text-[11px] text-orange-100 disabled:opacity-50"
                      >
                        {busy === 'changes' ? <Loader2 className="h-3 w-3 animate-spin" /> : <AlertTriangle className="h-3 w-3" />} Demander des modifications
                      </button>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void act('reject')}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-400/30 bg-red-500/10 px-3 text-[11px] text-red-100 disabled:opacity-50"
                      >
                        {busy === 'reject' ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3" />} Refuser
                      </button>
                    </>
                  ) : null}
                  {isSuperAdmin && (selected.status === 'Approved' || selected.status === 'Scheduled') ? (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void act('publish')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[11px] font-semibold text-accent-contrast disabled:opacity-50"
                    >
                      {busy === 'publish' ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />} Publier dans DISCOVER
                    </button>
                  ) : null}
                  {isSuperAdmin && selected.status === 'Published' ? (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void act('suspend')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-400/30 px-3 text-[11px] text-red-100 disabled:opacity-50"
                    >
                      {busy === 'suspend' ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3" />} Suspendre
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function AdminStudiosSection() {
  const [studios, setStudios] = useState<Array<{
    id: string;
    slug: string;
    name: string;
    ownerUserName: string;
    projectsCount: number;
    pendingCount: number;
    membersCount: number;
    logoUrl: string | null;
  }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    platformApi
      .adminStudios()
      .then(setStudios)
      .catch(() => setStudios([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-4">
      <header>
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">Gouvernance</p>
        <h1 className="mt-1.5 text-xl font-semibold tracking-tight">Studios</h1>
        <p className="mt-0.5 text-xs text-ink-secondary">
          Les propriétaires de studio n’obtiennent aucun rôle global. Toute promotion administrative
          reste une décision du Super Admin.
        </p>
      </header>
      <div className="glass-card overflow-hidden rounded-2xl">
        {loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-white/[0.05]" />)}
          </div>
        ) : studios.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-ink-muted">Aucun studio enregistré.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5 font-medium">Studio</th>
                  <th className="px-4 py-2.5 font-medium">Propriétaire</th>
                  <th className="px-4 py-2.5 font-medium">Membres</th>
                  <th className="px-4 py-2.5 font-medium">Projets</th>
                  <th className="px-4 py-2.5 font-medium">En vérification</th>
                </tr>
              </thead>
              <tbody>
                {studios.map((studio) => (
                  <tr key={studio.id} className="border-b border-white/[0.06] last:border-0">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="h-8 w-8 overflow-hidden rounded-lg border border-white/12">
                          <CoverImage src={studio.logoUrl} alt="" fallbackTitle={studio.name} className="h-full w-full object-cover" />
                        </span>
                        <div>
                          <p className="font-medium">{studio.name}</p>
                          <p className="font-mono text-[10px] text-ink-muted">@{studio.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-ink-secondary">@{studio.ownerUserName}</td>
                    <td className="px-4 py-2.5 text-ink-secondary">{studio.membersCount}</td>
                    <td className="px-4 py-2.5 text-ink-secondary">{studio.projectsCount}</td>
                    <td className="px-4 py-2.5">
                      {studio.pendingCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200">
                          <Clock3 className="h-2.5 w-2.5" /> {studio.pendingCount}
                        </span>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
