import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CircleAlert,
  PackagePlus,
  Pause,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useLauncherStore } from '@/launcher/store';
import { useStudiosStore } from '@/launcher/studios/store';
import { can } from '@/launcher/studios/permissions';
import { usePlatformStore, isPlatformModerator } from '@/launcher/platform/store';
import {
  DLC_CATEGORIES,
  DLC_CATEGORY_BY_ID,
  DLC_STATUS_CLASSES,
  DLC_STATUS_LABELS,
  canEditDlc,
  canSubmitDlc,
  checkDlcCompatibility,
  dlcCategoryLabel,
  dlcTypeLabel,
  emptyDlcInput,
  installationsForActor,
  validateDlcInput,
  type DlcCategory,
  type DlcContent,
  type DlcInput,
  type DlcModerationDecision,
} from '@/launcher/platform/dlc';
import { anonymousRef, formatDateTime, isValidSemver, parseCommaList, parseLineList } from '@/launcher/platform/utils';
import { formatNumber } from '@/launcher/studios/model';

const inputClass =
  'w-full rounded-lg border border-white/12 bg-black/20 px-3 py-2 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60';
const labelClass = 'block text-xs font-medium text-ink-secondary';

function Field({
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
    <div className={`block ${className}`}>
      <label className="block">
        <span className={labelClass}>{label}</span>
        <span className="mt-1 block">{children}</span>
      </label>
      {hint ? <span className="mt-1 block text-[0.625rem] leading-snug text-ink-muted">{hint}</span> : null}
    </div>
  );
}

function StatusPill({ dlc }: { dlc: DlcContent }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[0.5625rem] font-semibold ${DLC_STATUS_CLASSES[dlc.status]}`}
    >
      {DLC_STATUS_LABELS[dlc.status]}
    </span>
  );
}

type Tab = 'developer' | 'admin' | 'catalog';

/**
 * Espace de gestion des DLC : création côté développeur, modération côté
 * administrateur autorisé et catalogue public des contenus approuvés.
 */
export function DlcHubPage() {
  const profile = useLauncherStore((state) => state.profile);
  const actor = profile?.pseudo?.trim() ?? '';
  const studios = useStudiosStore((state) => state.studios);
  const games = useStudiosStore((state) => state.games);
  const dlcs = usePlatformStore((state) => state.dlcs);
  const installations = usePlatformStore((state) => state.installations);
  const saveDlc = usePlatformStore((state) => state.saveDlc);
  const submitDlc = usePlatformStore((state) => state.submitDlc);
  const moderateDlc = usePlatformStore((state) => state.moderateDlc);

  const moderator = isPlatformModerator(actor);
  const myStudios = useMemo(() => {
    const normalized = actor.toLowerCase();
    if (!normalized) return [];
    return studios.filter((studio) =>
      studio.members.some((member) => member.pseudo.toLowerCase() === normalized),
    );
  }, [studios, actor]);
  const myStudioIds = myStudios.map((studio) => studio.id);
  const myGames = useMemo(
    () => games.filter((game) => myStudioIds.includes(game.studioId)),
    [games, myStudioIds],
  );
  const myDlcs = useMemo(
    () => dlcs.filter((dlc) => myStudioIds.includes(dlc.studioId)),
    [dlcs, myStudioIds],
  );
  const approvedDlcs = useMemo(() => dlcs.filter((dlc) => dlc.status === 'approved'), [dlcs]);

  const [tab, setTab] = useState<Tab>(() => (myStudios.length > 0 ? 'developer' : 'catalog'));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<DlcInput | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [hubError, setHubError] = useState<string | null>(null);
  const [hubNotice, setHubNotice] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [catalogCategory, setCatalogCategory] = useState<'all' | DlcCategory>('all');
  const [catalogQuery, setCatalogQuery] = useState('');

  const canCreate = myGames.some((game) => {
    const studio = studios.find((item) => item.id === game.studioId);
    return studio ? can(studio, actor, 'games.edit') : false;
  });

  const openNewDlc = () => {
    setFormError(null);
    setFormNotice(null);
    const preferred =
      myGames.find((game) => game.status === 'published') ?? myGames[0] ?? null;
    if (!preferred) {
      setFormError('Crée d’abord un jeu dans ton studio avant d’ajouter un DLC.');
      return;
    }
    setEditingId(null);
    setForm(emptyDlcInput(preferred.id, preferred.version));
  };

  const openEditDlc = (dlc: DlcContent) => {
    setFormError(null);
    setFormNotice(null);
    setEditingId(dlc.id);
    setForm({
      gameId: dlc.gameId,
      name: dlc.name,
      description: dlc.description,
      category: dlc.category,
      subtype: dlc.subtype,
      customType: dlc.customType,
      logoUrl: dlc.logoUrl,
      coverUrl: dlc.coverUrl,
      screenshots: [...dlc.screenshots],
      version: dlc.version,
      files: dlc.files.map((file) => ({ ...file })),
      publishDate: dlc.publishDate,
      compatibility: { ...dlc.compatibility },
      prerequisites: {
        requiredDlcIds: [...dlc.prerequisites.requiredDlcIds],
        technical: [...dlc.prerequisites.technical],
      },
      incompatibilities: [...dlc.incompatibilities],
      changelog: dlc.changelog,
    });
  };

  const patchForm = (patch: Partial<DlcInput>) => {
    setForm((current) => (current ? { ...current, ...patch } : current));
    setFormNotice(null);
  };

  const patchFile = (
    index: number,
    patch: Partial<{ name: string; sizeBytes: number; format: string; sha256: string }>,
  ) => {
    if (!form) return;
    patchForm({
      files: form.files.map((file, position) =>
        position === index ? { ...file, ...patch } : file,
      ),
    });
  };

  const changeCategory = (category: DlcCategory) => {
    if (!form) return;
    patchForm({
      category,
      subtype: DLC_CATEGORY_BY_ID[category]?.subtypes[0] ?? '',
    });
  };

  const toggleListValue = (
    field: 'requiredDlcIds' | 'incompatibilities',
    value: string,
  ) => {
    if (!form) return;
    if (field === 'requiredDlcIds') {
      const current = form.prerequisites.requiredDlcIds;
      patchForm({
        prerequisites: {
          ...form.prerequisites,
          requiredDlcIds: current.includes(value)
            ? current.filter((item) => item !== value)
            : [...current, value],
        },
      });
    } else {
      const current = form.incompatibilities;
      patchForm({
        incompatibilities: current.includes(value)
          ? current.filter((item) => item !== value)
          : [...current, value],
      });
    }
  };

  const saveForm = (submitAfter: boolean) => {
    if (!form) return;
    setFormError(null);
    setFormNotice(null);
    if (!actor) {
      setFormError('Connecte-toi avec un compte de développeur pour gérer un DLC.');
      return;
    }
    try {
      const saved = saveDlc(actor, form, editingId ?? undefined);
      setEditingId(saved.id);
      if (submitAfter) {
        const submitted = submitDlc(actor, saved.id);
        setFormNotice(`« ${submitted.name} » a été soumis à la validation administrative.`);
        setForm({ ...form });
      } else {
        setFormNotice(`« ${saved.name} » est enregistré (${DLC_STATUS_LABELS[saved.status].toLowerCase()}).`);
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Enregistrement impossible.');
    }
  };

  const quickSubmit = (dlc: DlcContent) => {
    setHubError(null);
    setHubNotice(null);
    try {
      const submitted = submitDlc(actor, dlc.id);
      setHubNotice(`« ${submitted.name} » a été soumis à la validation administrative.`);
    } catch (error) {
      setHubError(error instanceof Error ? error.message : 'Soumission impossible.');
    }
  };

  const moderate = (dlc: DlcContent, decision: DlcModerationDecision) => {
    setHubError(null);
    setHubNotice(null);
    try {
      const updated = moderateDlc(actor, dlc.id, decision, reasons[dlc.id] ?? '');
      setHubNotice(`« ${updated.name} » : ${DLC_STATUS_LABELS[updated.status].toLowerCase()}.`);
      setReasons((current) => ({ ...current, [dlc.id]: '' }));
    } catch (error) {
      setHubError(error instanceof Error ? error.message : 'Décision impossible.');
    }
  };

  const formGame = form ? games.find((game) => game.id === form.gameId) : undefined;
  const formCandidates = form
    ? dlcs.filter((dlc) => dlc.gameId === form.gameId && dlc.id !== editingId)
    : [];
  const formIssues = form && actor ? validateDlcInput(form, dlcs, { requireFiles: false, currentId: editingId ?? undefined }) : [];

  const installedByActor = actor
    ? installationsForActor(actor, installations, anonymousRef(actor))
    : [];

  const activeTab: Tab =
    tab === 'admin' && !moderator
      ? 'catalog'
      : tab === 'developer' && myStudios.length === 0
        ? 'catalog'
        : tab;

  const catalogRows = approvedDlcs
    .filter((dlc) => (catalogCategory === 'all' ? true : dlc.category === catalogCategory))
    .filter((dlc) => {
      const query = catalogQuery.trim().toLowerCase();
      if (!query) return true;
      const game = games.find((item) => item.id === dlc.gameId);
      return `${dlc.name} ${dlc.description} ${game?.name ?? ''}`.toLowerCase().includes(query);
    });

  const pendingQueue = useMemo(
    () =>
      [...dlcs].sort((left, right) => {
        const leftPending = left.status === 'pending' ? 0 : 1;
        const rightPending = right.status === 'pending' ? 0 : 1;
        if (leftPending !== rightPending) return leftPending - rightPending;
        return Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
      }),
    [dlcs],
  );

  const tabs: { id: Tab; label: string; show: boolean; count?: number }[] = [
    { id: 'developer', label: 'Développeur', show: myStudios.length > 0, count: myDlcs.length },
    { id: 'admin', label: 'Administration', show: moderator, count: dlcs.filter((dlc) => dlc.status === 'pending').length },
    { id: 'catalog', label: 'Catalogue', show: true, count: approvedDlcs.length },
  ];

  return (
    <div data-testid="dlc-hub" className="mx-auto max-w-6xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
            <PackagePlus className="h-6 w-6 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Contenus additionnels
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Crée des DLC pour tes jeux publiés, suis leur validation et découvre les contenus approuvés.
            Chaque DLC garde sa propre version et vérifie sa compatibilité avant installation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/catalog"
            className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.08]"
          >
            Catalogue des jeux
          </Link>
          {form ? null : (
            <button
              type="button"
              onClick={openNewDlc}
              disabled={!canCreate}
              title={
                canCreate
                  ? undefined
                  : myStudios.length === 0
                    ? 'Crée un studio et un jeu pour ajouter un DLC.'
                    : 'Ton rôle ne permet pas de gérer les DLC de ce studio.'
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              Nouveau DLC
            </button>
          )}
        </div>
      </div>

      {!actor ? (
        <div className="mb-4 rounded-xl border border-amber-300/25 bg-amber-300/[0.06] px-3.5 py-2.5 text-xs text-amber-100">
          Connecte-toi avec un compte local pour créer des DLC, les installer ou les modérer.
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Sections des contenus additionnels">
        {tabs
          .filter((item) => item.show)
          .map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeTab === item.id}
              onClick={() => {
                setTab(item.id);
                setHubError(null);
                setHubNotice(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === item.id
                  ? 'bg-white/[0.13] text-ink-primary'
                  : 'text-ink-secondary hover:bg-white/[0.06]'
              }`}
            >
              {item.label}
              {typeof item.count === 'number' && item.count > 0 ? (
                <span className="rounded-full border border-white/12 bg-black/20 px-1.5 py-0.5 text-[0.5625rem] tabular-nums">
                  {item.count}
                </span>
              ) : null}
            </button>
          ))}
      </div>

      {hubError ? (
        <p role="alert" className="mb-3 rounded-xl border border-rose-300/30 bg-rose-300/[0.07] px-3.5 py-2.5 text-xs text-rose-100">
          {hubError}
        </p>
      ) : null}
      {hubNotice ? (
        <p role="status" className="mb-3 rounded-xl border border-emerald-300/25 bg-emerald-300/[0.06] px-3.5 py-2.5 text-xs text-emerald-100">
          {hubNotice}
        </p>
      ) : null}

      {activeTab === 'developer' ? (
        <div className="space-y-4">
          {form ? (
            <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5" aria-label="Formulaire de contenu additionnel">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink-primary">
                  {editingId ? 'Modifier le contenu additionnel' : 'Nouveau contenu additionnel'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setForm(null);
                    setEditingId(null);
                    setFormError(null);
                    setFormNotice(null);
                  }}
                  className="rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-ink-secondary hover:bg-white/[0.06]"
                >
                  Fermer
                </button>
              </div>

              {formError ? (
                <p role="alert" className="mt-3 rounded-xl border border-rose-300/30 bg-rose-300/[0.07] px-3 py-2 text-xs text-rose-100">
                  {formError}
                </p>
              ) : null}
              {formNotice ? (
                <p role="status" className="mt-3 rounded-xl border border-emerald-300/25 bg-emerald-300/[0.06] px-3 py-2 text-xs text-emerald-100">
                  {formNotice}
                </p>
              ) : null}

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label="Jeu parent" hint="Un DLC est toujours rattaché à un jeu publié de ton studio.">
                  <select
                    className={inputClass}
                    value={form.gameId}
                    onChange={(event) => {
                      const game = games.find((item) => item.id === event.target.value);
                      patchForm({
                        gameId: event.target.value,
                        compatibility: {
                          ...form.compatibility,
                          minGameVersion: game?.version ?? form.compatibility.minGameVersion,
                        },
                        prerequisites: { ...form.prerequisites, requiredDlcIds: [] },
                        incompatibilities: [],
                      });
                    }}
                  >
                    {myGames.map((game) => (
                      <option key={game.id} value={game.id}>
                        {game.name} · v{game.version} · {game.status === 'published' ? 'publié' : game.status}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Nom du DLC">
                  <input
                    className={inputClass}
                    value={form.name}
                    onChange={(event) => patchForm({ name: event.target.value })}
                    placeholder="Ex. Les Terres oubliées"
                  />
                </Field>
                <Field label="Description" className="sm:col-span-2">
                  <textarea
                    className={`${inputClass} min-h-20`}
                    value={form.description}
                    onChange={(event) => patchForm({ description: event.target.value })}
                    placeholder="Ce que ce contenu apporte au jeu…"
                  />
                </Field>
              </div>

              <fieldset className="mt-4">
                <legend className={labelClass}>Catégorie du contenu</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {DLC_CATEGORIES.map((category) => {
                    const active = form.category === category.id;
                    return (
                      <label
                        key={category.id}
                        className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                          active
                            ? 'border-accent/55 bg-accent/10'
                            : 'border-white/10 bg-black/15 hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="dlc-category"
                            value={category.id}
                            checked={active}
                            onChange={() => changeCategory(category.id)}
                            className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                          />
                          <span className="text-xs font-semibold text-ink-primary">{category.label}</span>
                        </span>
                        <span className="mt-1 block text-[0.625rem] leading-snug text-ink-muted">
                          {category.description}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Sous-type">
                  <select
                    className={inputClass}
                    value={form.subtype}
                    onChange={(event) => patchForm({ subtype: event.target.value })}
                  >
                    <option value="">Aucun sous-type (utiliser un type personnalisé)</option>
                    {DLC_CATEGORY_BY_ID[form.category]?.subtypes.map((subtype) => (
                      <option key={subtype} value={subtype}>
                        {subtype}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Type personnalisé" hint="Facultatif : précise un type libre si besoin.">
                  <input
                    className={inputClass}
                    value={form.customType}
                    onChange={(event) => patchForm({ customType: event.target.value })}
                    placeholder="Ex. Mode survie étendu"
                  />
                </Field>
                <Field label="URL du logo">
                  <input
                    className={inputClass}
                    value={form.logoUrl}
                    onChange={(event) => patchForm({ logoUrl: event.target.value })}
                    placeholder="https://…"
                  />
                </Field>
                <Field label="URL de l’image de couverture">
                  <input
                    className={inputClass}
                    value={form.coverUrl}
                    onChange={(event) => patchForm({ coverUrl: event.target.value })}
                    placeholder="https://…"
                  />
                </Field>
                <Field label="Captures d’écran" hint="Une URL par ligne." className="sm:col-span-2">
                  <textarea
                    className={`${inputClass} min-h-16 font-mono text-[0.6875rem]`}
                    value={form.screenshots.join('\n')}
                    onChange={(event) => patchForm({ screenshots: parseLineList(event.target.value) })}
                    placeholder={'https://…/capture-1.png\nhttps://…/capture-2.png'}
                  />
                </Field>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Field label="Version du DLC" hint="Indépendante de la version du jeu.">
                  <input
                    className={inputClass}
                    value={form.version}
                    onChange={(event) => patchForm({ version: event.target.value })}
                    placeholder="1.0.0"
                  />
                </Field>
                <Field label="Date de publication">
                  <input
                    type="date"
                    className={inputClass}
                    value={form.publishDate.slice(0, 10)}
                    onChange={(event) => patchForm({ publishDate: event.target.value })}
                  />
                </Field>
                <Field label="Changelog">
                  <input
                    className={inputClass}
                    value={form.changelog}
                    onChange={(event) => patchForm({ changelog: event.target.value })}
                    placeholder="Nouveaux contenus, équilibrage…"
                  />
                </Field>
              </div>

              <div className="mt-4 rounded-xl border border-white/10 bg-black/15 p-3">
                <h3 className="text-xs font-semibold text-ink-primary">Compatibilité avec le jeu parent</h3>
                <div className="mt-2 grid gap-3 sm:grid-cols-3">
                  <Field label="Version minimale du jeu">
                    <input
                      className={inputClass}
                      value={form.compatibility.minGameVersion}
                      onChange={(event) =>
                        patchForm({
                          compatibility: { ...form.compatibility, minGameVersion: event.target.value },
                        })
                      }
                      placeholder={formGame?.version ?? '1.0.0'}
                    />
                  </Field>
                  <Field label="Version maximale du jeu (facultative)">
                    <input
                      className={inputClass}
                      value={form.compatibility.maxGameVersion}
                      onChange={(event) =>
                        patchForm({
                          compatibility: { ...form.compatibility, maxGameVersion: event.target.value },
                        })
                      }
                      placeholder="Laisser vide si aucune limite"
                    />
                  </Field>
                  <Field label="Dépendances techniques" hint="Séparées par des virgules.">
                    <input
                      className={inputClass}
                      value={form.prerequisites.technical.join(', ')}
                      onChange={(event) =>
                        patchForm({
                          prerequisites: {
                            ...form.prerequisites,
                            technical: parseCommaList(event.target.value),
                          },
                        })
                      }
                      placeholder="Ex. DirectX 12, .NET 8"
                    />
                  </Field>
                </div>

                {formCandidates.length > 0 ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className={labelClass}>Autres DLC requis</p>
                      <div className="mt-1.5 space-y-1.5">
                        {formCandidates.map((candidate) => (
                          <label key={candidate.id} className="flex items-center gap-2 text-[0.6875rem] text-ink-secondary">
                            <input
                              type="checkbox"
                              className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                              checked={form.prerequisites.requiredDlcIds.includes(candidate.id)}
                              onChange={() => toggleListValue('requiredDlcIds', candidate.id)}
                            />
                            Requis : {candidate.name} (v{candidate.version})
                          </label>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className={labelClass}>DLC incompatibles</p>
                      <div className="mt-1.5 space-y-1.5">
                        {formCandidates.map((candidate) => (
                          <label key={candidate.id} className="flex items-center gap-2 text-[0.6875rem] text-ink-secondary">
                            <input
                              type="checkbox"
                              className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                              checked={form.incompatibilities.includes(candidate.id)}
                              onChange={() => toggleListValue('incompatibilities', candidate.id)}
                            />
                            Incompatible : {candidate.name} (v{candidate.version})
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-ink-primary">Fichiers du DLC</h3>
                  <button
                    type="button"
                    onClick={() =>
                      patchForm({
                        files: [...form.files, { name: '', sizeBytes: 0, format: '', sha256: '' }],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.09]"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                    Ajouter un fichier
                  </button>
                </div>
                {form.files.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-dashed border-white/12 p-3 text-[0.6875rem] text-ink-muted">
                    Aucun fichier. Un fichier avec une empreinte SHA-256 valide est obligatoire pour
                    soumettre le DLC.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {form.files.map((file, index) => (
                      <li key={index} className="grid gap-2 rounded-xl border border-white/10 bg-black/15 p-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_0.7fr_0.6fr_1.4fr_auto] lg:items-end">
                        <Field label={`Nom du fichier DLC ${index + 1}`}>
                          <input
                            className={inputClass}
                            value={file.name}
                            onChange={(event) => patchFile(index, { name: event.target.value })}
                            placeholder="dlc-terres-oubliees.zip"
                          />
                        </Field>
                        <Field label={`Taille en octets DLC ${index + 1}`}>
                          <input
                            type="number"
                            min={0}
                            className={inputClass}
                            value={file.sizeBytes || ''}
                            onChange={(event) => patchFile(index, { sizeBytes: Number(event.target.value) || 0 })}
                            placeholder="104857600"
                          />
                        </Field>
                        <Field label={`Format DLC ${index + 1}`}>
                          <input
                            className={inputClass}
                            value={file.format}
                            onChange={(event) => patchFile(index, { format: event.target.value })}
                            placeholder="ZIP"
                          />
                        </Field>
                        <Field label={`SHA-256 DLC ${index + 1}`}>
                          <input
                            className={`${inputClass} font-mono text-[0.6875rem]`}
                            value={file.sha256}
                            onChange={(event) => patchFile(index, { sha256: event.target.value })}
                            placeholder="64 caractères hexadécimaux"
                          />
                        </Field>
                        <button
                          type="button"
                          onClick={() => patchForm({ files: form.files.filter((_, position) => position !== index) })}
                          aria-label={`Supprimer le fichier DLC ${index + 1}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {formIssues.length > 0 ? (
                <div className="mt-4 rounded-xl border border-amber-300/25 bg-amber-300/[0.05] px-3 py-2 text-[0.6875rem] text-amber-100">
                  <p className="font-semibold">À compléter avant validation :</p>
                  <ul className="mt-1 list-inside list-disc space-y-0.5">
                    {formIssues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => saveForm(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
                >
                  <Save className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Enregistrer le brouillon
                </button>
                <button
                  type="button"
                  onClick={() => saveForm(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                >
                  <Send className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Soumettre à validation
                </button>
                {formGame && formGame.status !== 'published' ? (
                  <span className="text-[0.625rem] text-amber-100">
                    Le jeu parent « {formGame.name} » n’est pas encore publié : tu peux préparer le
                    brouillon, la soumission attendra sa publication.
                  </span>
                ) : null}
              </div>
            </section>
          ) : null}

          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <h2 className="text-base font-semibold text-ink-primary">Mes DLC</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Brouillons, demandes en attente et contenus publiés de tes studios.
            </p>
            {myDlcs.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-white/12 p-3 text-xs text-ink-muted">
                Aucun DLC pour le moment. Utilise « Nouveau DLC » pour en créer un.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {myDlcs.map((dlc) => {
                  const game = games.find((item) => item.id === dlc.gameId);
                  return (
                    <li key={dlc.id} className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/15 p-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-medium text-ink-primary">{dlc.name}</p>
                          <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[0.5625rem] text-ink-secondary">
                            {dlcTypeLabel(dlc)}
                          </span>
                          <span className="text-[0.625rem] text-ink-muted">v{dlc.version}</span>
                          <StatusPill dlc={dlc} />
                        </div>
                        <p className="mt-0.5 text-[0.625rem] text-ink-muted">
                          {game?.name ?? 'Jeu supprimé'} · {dlc.files.length} fichier(s) · compatibilité jeu{' '}
                          {dlc.compatibility.minGameVersion}
                          {dlc.compatibility.maxGameVersion ? ` → ${dlc.compatibility.maxGameVersion}` : ' et plus'}
                        </p>
                        {dlc.decisionReason ? (
                          <p className="mt-1 text-[0.625rem] text-amber-100">Motif : {dlc.decisionReason}</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-1.5">
                        {canEditDlc(dlc) ? (
                          <button
                            type="button"
                            onClick={() => openEditDlc(dlc)}
                            className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                          >
                            Modifier
                          </button>
                        ) : null}
                        {canSubmitDlc(dlc) ? (
                          <button
                            type="button"
                            onClick={() => quickSubmit(dlc)}
                            className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[0.6875rem] font-semibold text-accent-contrast"
                          >
                            <Send className="h-3 w-3" strokeWidth={1.9} aria-hidden="true" />
                            Soumettre
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {activeTab === 'admin' && moderator ? (
        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Modération des DLC">
          <h2 className="flex items-center gap-1.5 text-base font-semibold text-ink-primary">
            <ShieldCheck className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Validation des contenus additionnels
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Vérifie, approuve, refuse, demande des corrections ou suspends les DLC. Seuls les DLC
            approuvés sont installables.
          </p>
          {pendingQueue.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-white/12 p-3 text-xs text-ink-muted">
              Aucun DLC à modérer pour le moment.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {pendingQueue.map((dlc) => {
                const game = games.find((item) => item.id === dlc.gameId);
                const studio = studios.find((item) => item.id === dlc.studioId);
                return (
                  <li key={dlc.id} className="rounded-xl border border-white/10 bg-black/15 p-3" data-testid={`moderation-${dlc.id}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-semibold text-ink-primary">{dlc.name}</p>
                      <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[0.5625rem] text-ink-secondary">
                        {dlcTypeLabel(dlc)}
                      </span>
                      <span className="text-[0.625rem] text-ink-muted">v{dlc.version}</span>
                      <StatusPill dlc={dlc} />
                    </div>
                    <p className="mt-1 text-[0.6875rem] text-ink-secondary">{dlc.description}</p>
                    <p className="mt-1 text-[0.625rem] text-ink-muted">
                      Jeu : {game?.name ?? '—'} (v{game?.version ?? '?'}) · Studio : {studio?.name ?? '—'} · Soumis
                      par @{dlc.submittedBy ?? '—'} · {dlc.files.length} fichier(s) · {formatDateTime(dlc.submittedAt, true)}
                    </p>
                    <p className="mt-0.5 text-[0.625rem] text-ink-muted">
                      Compatibilité déclarée : {dlc.compatibility.minGameVersion}
                      {dlc.compatibility.maxGameVersion ? ` → ${dlc.compatibility.maxGameVersion}` : ' et plus'} ·
                      Dépendances : {dlc.prerequisites.requiredDlcIds.length} · Incompatibilités :{' '}
                      {dlc.incompatibilities.length}
                    </p>
                    {dlc.decisionReason ? (
                      <p className="mt-1 text-[0.625rem] text-amber-100">Dernier motif : {dlc.decisionReason}</p>
                    ) : null}
                    <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                      <Field label={`Motif de modération pour ${dlc.name}`}>
                        <input
                          className={inputClass}
                          value={reasons[dlc.id] ?? ''}
                          onChange={(event) =>
                            setReasons((current) => ({ ...current, [dlc.id]: event.target.value }))
                          }
                          placeholder="Motif obligatoire pour un refus, des corrections ou une suspension"
                        />
                      </Field>
                      <div className="flex flex-wrap gap-1.5">
                        {dlc.status === 'pending' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => moderate(dlc, 'approved')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-400/90 px-2.5 py-1.5 text-[0.6875rem] font-semibold text-emerald-950"
                            >
                              <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                              Approuver
                            </button>
                            <button
                              type="button"
                              onClick={() => moderate(dlc, 'changes-requested')}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300/35 bg-amber-300/10 px-2.5 py-1.5 text-[0.6875rem] font-medium text-amber-100"
                            >
                              <CircleAlert className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                              Demander des corrections
                            </button>
                            <button
                              type="button"
                              onClick={() => moderate(dlc, 'rejected')}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-300/35 bg-rose-300/10 px-2.5 py-1.5 text-[0.6875rem] font-medium text-rose-100"
                            >
                              <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                              Refuser
                            </button>
                          </>
                        ) : null}
                        {dlc.status === 'approved' ? (
                          <button
                            type="button"
                            onClick={() => moderate(dlc, 'suspend')}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-300/35 bg-rose-300/10 px-2.5 py-1.5 text-[0.6875rem] font-medium text-rose-100"
                          >
                            <Pause className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                            Suspendre
                          </button>
                        ) : null}
                        {dlc.status === 'suspended' ? (
                          <button
                            type="button"
                            onClick={() => moderate(dlc, 'reactivate')}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/35 bg-emerald-300/10 px-2.5 py-1.5 text-[0.6875rem] font-medium text-emerald-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                            Réactiver
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {activeTab === 'catalog' ? (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(['all', ...DLC_CATEGORIES.map((category) => category.id)] as ('all' | DlcCategory)[]).map(
                (category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setCatalogCategory(category)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      catalogCategory === category
                        ? 'bg-white/[0.13] text-ink-primary'
                        : 'text-ink-secondary hover:bg-white/[0.06]'
                    }`}
                  >
                    {category === 'all' ? 'Tous' : dlcCategoryLabel(category)}
                  </button>
                ),
              )}
            </div>
            <input
              value={catalogQuery}
              onChange={(event) => setCatalogQuery(event.target.value)}
              aria-label="Rechercher un contenu additionnel"
              placeholder="Rechercher un DLC ou un jeu…"
              className="w-full rounded-lg border border-white/12 bg-black/20 px-3 py-1.5 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60 sm:max-w-xs"
            />
          </div>

          {catalogRows.length === 0 ? (
            <p className="liquid-glass-panel rounded-2xl border border-dashed border-white/14 p-6 text-center text-xs text-ink-muted">
              Aucun contenu additionnel approuvé ne correspond à cette recherche.
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {catalogRows.map((dlc) => {
                const game = games.find((item) => item.id === dlc.gameId);
                const studio = studios.find((item) => item.id === dlc.studioId);
                const cover = dlc.coverUrl || dlc.logoUrl;
                const compatOk =
                  game && isValidSemver(game.version)
                    ? checkDlcCompatibility({
                        game,
                        dlc,
                        allDlcs: dlcs,
                        installedDlcIds: installedByActor.map((item) => item.dlcId),
                        mode: 'install',
                      }).issues.filter((issue) => issue.code.startsWith('parent-version')).length === 0
                    : false;
                return (
                  <li key={dlc.id} className="liquid-glass-panel overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]" data-testid={`catalog-dlc-${dlc.id}`}>
                    <div
                      className="relative h-24 w-full overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, ${game?.color ?? '#1e293b'}, ${game?.accent ?? '#6ea8ff'})`,
                      }}
                    >
                      {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : null}
                      <span className="absolute left-2.5 top-2.5 rounded-full border border-white/20 bg-black/45 px-2 py-0.5 text-[0.5625rem] font-semibold text-white backdrop-blur">
                        {dlcCategoryLabel(dlc.category)}
                      </span>
                      <span className="absolute right-2.5 top-2.5 rounded-full border border-white/20 bg-black/45 px-2 py-0.5 text-[0.5625rem] font-semibold text-white backdrop-blur">
                        v{dlc.version}
                      </span>
                    </div>
                    <div className="p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-ink-primary">{dlc.name}</p>
                        <StatusPill dlc={dlc} />
                      </div>
                      <p className="mt-0.5 text-[0.625rem] text-ink-muted">
                        {dlcTypeLabel(dlc)} · {game?.name ?? 'Jeu'} · {studio?.name ?? 'Studio'}
                      </p>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">{dlc.description}</p>
                      <p className="mt-1.5 text-[0.625rem] text-ink-muted">
                        Compatibilité : jeu {dlc.compatibility.minGameVersion}
                        {dlc.compatibility.maxGameVersion ? ` → ${dlc.compatibility.maxGameVersion}` : ' et plus'}
                        {game ? ` · version actuelle v${game.version}` : ''}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[0.5625rem] font-medium ${
                            compatOk
                              ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-100'
                              : 'border-rose-300/30 bg-rose-300/10 text-rose-100'
                          }`}
                        >
                          {compatOk ? 'Compatible avec le jeu actuel' : 'Incompatible avec le jeu actuel'}
                        </span>
                        {game ? (
                          <Link
                            to={`/catalog/${encodeURIComponent(game.id)}`}
                            className="text-[0.6875rem] font-medium text-accent hover:underline"
                          >
                            Voir la fiche du jeu
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}

      <p className="mt-4 text-[0.625rem] text-ink-muted">
        {formatNumber(dlcs.length)} contenu(s) additionnel(s) référencé(s) sur cet appareil ·{' '}
        {formatNumber(approvedDlcs.length)} approuvé(s). Les DLC non approuvés ne sont jamais installables.
      </p>
    </div>
  );
}
