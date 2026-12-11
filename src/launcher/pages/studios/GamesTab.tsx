import { useMemo, useState, type FormEvent } from 'react';
import {
  Bug,
  CheckCircle2,
  FileArchive,
  FlaskConical,
  Gamepad2,
  History,
  Plus,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useStudiosStore } from '@/launcher/studios/store';
import { can } from '@/launcher/studios/permissions';
import {
  BANNER_STYLES,
  BUG_STATUS_LABELS,
  CATEGORIES,
  demoFile,
  formatBytes,
  formatDate,
  formatNumber,
  hashPreview,
  relativeTime,
  STUDIO_COLORS,
} from '@/launcher/studios/model';
import type {
  BannerStyle,
  BugReport,
  BugSeverity,
  BugStatus,
  GameFile,
  Studio,
  StudioGame,
} from '@/launcher/studios/types';
import type { CreateGameInput } from '@/launcher/studios/store';
import {
  Field,
  GameCover,
  GameStatusPill,
  GhostButton,
  Panel,
  Pill,
  PrimaryButton,
  SecurityBadge,
  SectionHeading,
  Stars,
  SubmissionStatusPill,
  Tabs,
  inputClass,
  selectClass,
  useRunStudioAction,
} from './components';

interface Props {
  studio: Studio;
  actorPseudo: string;
}

function hexDigest(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function fileToGameFile(file: File): Promise<GameFile> {
  let sha256 = hashPreview(`${file.name}-${file.size}`);
  try {
    if (globalThis.crypto?.subtle) {
      sha256 = hexDigest(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    }
  } catch {
    // Le nom et la taille restent une empreinte locale de secours.
  }
  const extension = file.name.split('.').pop()?.toUpperCase() ?? 'BIN';
  return { name: file.name, sizeBytes: file.size, format: extension, sha256 };
}

function BuildFilePicker({
  file,
  onChange,
  slug,
  version,
}: {
  file: GameFile | null;
  onChange: (file: GameFile | null) => void;
  slug: string;
  version: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-2.5 py-1.5 text-[10px] font-medium text-ink-primary hover:bg-white/[0.08]">
          <Upload className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
          {busy ? 'Calcul de l’empreinte…' : 'Choisir un fichier'}
          <input
            type="file"
            className="sr-only"
            onChange={(event) => {
              const selected = event.target.files?.[0];
              if (!selected) return;
              setBusy(true);
              void fileToGameFile(selected)
                .then(onChange)
                .finally(() => setBusy(false));
            }}
          />
        </label>
        <GhostButton
          className="px-2.5 py-1.5 text-[10px]"
          onClick={() =>
            onChange({
              ...demoFile(`${slug}-${version || 'build'}.zip`, 180_000_000),
              format: 'ZIP',
            })
          }
        >
          Fichier de démonstration
        </GhostButton>
        {file ? (
          <button type="button" onClick={() => onChange(null)} className="text-[10px] text-ink-muted hover:text-red-200">
            Retirer
          </button>
        ) : null}
      </div>
      {file ? (
        <div className="flex items-start gap-2 rounded-lg border border-white/10 bg-black/20 px-2.5 py-2">
          <FileArchive className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.7} aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate text-[10px] font-medium text-ink-primary">{file.name}</p>
            <p className="text-[9px] text-ink-muted">
              {formatBytes(file.sizeBytes)} · {file.format} · SHA-256 {file.sha256.slice(0, 16)}…
            </p>
          </div>
        </div>
      ) : (
        <p className="text-[10px] text-ink-muted">Aucun fichier joint. Un build est obligatoire pour soumettre.</p>
      )}
    </div>
  );
}

function CreateGameDialog({
  studio,
  actorPseudo,
  onClose,
  onCreated,
}: Props & { onClose: () => void; onCreated: (game: StudioGame) => void }) {
  const createGame = useStudiosStore((state) => state.createGame);
  const run = useRunStudioAction();
  const [form, setForm] = useState<CreateGameInput>({
    name: '',
    tagline: '',
    description: '',
    category: 'Action',
    version: '0.1.0',
    minSpec: '',
    recSpec: '',
    notes: '',
    logoInitial: '',
    color: STUDIO_COLORS[0],
    accent: STUDIO_COLORS[1],
    bannerStyle: 'aurora',
  });
  const patch = <K extends keyof CreateGameInput>(key: K, value: CreateGameInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(() => {
      const game = createGame(actorPseudo, studio.id, form);
      onCreated(game);
      onClose();
    }, 'Fiche de jeu créée');
  };

  return (
    <ModalDialog open onClose={onClose} title="Créer une fiche de jeu" maxWidthClass="max-w-2xl">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Nom du jeu">
          <input value={form.name} onChange={(event) => patch('name', event.target.value)} className={inputClass} required />
        </Field>
        <Field label="Catégorie">
          <select value={form.category} onChange={(event) => patch('category', event.target.value)} className={`${selectClass} w-full`}>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>{category}</option>
            ))}
          </select>
        </Field>
        <Field label="Accroche" className="sm:col-span-2">
          <input value={form.tagline} onChange={(event) => patch('tagline', event.target.value)} className={inputClass} maxLength={120} />
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <textarea value={form.description} onChange={(event) => patch('description', event.target.value)} className={`${inputClass} min-h-24`} />
        </Field>
        <Field label="Version de travail">
          <input value={form.version} onChange={(event) => patch('version', event.target.value)} className={inputClass} />
        </Field>
        <Field label="Initiales du logo">
          <input value={form.logoInitial} onChange={(event) => patch('logoInitial', event.target.value)} className={inputClass} maxLength={3} placeholder="AR" />
        </Field>
        <Field label="Couleur principale">
          <div className="flex flex-wrap gap-1.5">
            {STUDIO_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => patch('color', color)}
                aria-label={`Couleur ${color}`}
                aria-pressed={form.color === color}
                className={`h-6 w-6 rounded-full border-2 ${form.color === color ? 'border-white' : 'border-transparent'}`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </Field>
        <Field label="Couleur secondaire">
          <div className="flex flex-wrap gap-1.5">
            {STUDIO_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => patch('accent', color)}
                aria-label={`Couleur secondaire ${color}`}
                aria-pressed={form.accent === color}
                className={`h-6 w-6 rounded-full border-2 ${form.accent === color ? 'border-white' : 'border-transparent'}`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </Field>
        <Field label="Style de bannière">
          <select value={form.bannerStyle} onChange={(event) => patch('bannerStyle', event.target.value as BannerStyle)} className={`${selectClass} w-full`}>
            {BANNER_STYLES.map((style) => (
              <option key={style.id} value={style.id}>{style.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Configuration minimale">
          <input value={form.minSpec} onChange={(event) => patch('minSpec', event.target.value)} className={inputClass} placeholder="Windows 10 · 8 Go · GTX 960" />
        </Field>
        <Field label="Configuration recommandée">
          <input value={form.recSpec} onChange={(event) => patch('recSpec', event.target.value)} className={inputClass} />
        </Field>
        <Field label="Notes complémentaires" className="sm:col-span-2">
          <textarea value={form.notes} onChange={(event) => patch('notes', event.target.value)} className={`${inputClass} min-h-16`} />
        </Field>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <GhostButton onClick={onClose}>Annuler</GhostButton>
          <PrimaryButton type="submit">Créer la fiche</PrimaryButton>
        </div>
      </form>
    </ModalDialog>
  );
}

function SubmitForm({
  game,
  studio,
  actorPseudo,
  onDone,
}: Props & { game: StudioGame; onDone: () => void }) {
  const submitGame = useStudiosStore((state) => state.submitGame);
  const run = useRunStudioAction();
  const [version, setVersion] = useState(() => {
    const parts = game.version.split('.').map((part) => Number(part) || 0);
    if (parts.length === 1) return `${parts[0]}.1.0`;
    return `${parts[0]}.${parts[1] + 1}.0`;
  });
  const [notes, setNotes] = useState('');
  const [features, setFeatures] = useState('');
  const [fixes, setFixes] = useState('');
  const [technical, setTechnical] = useState('');
  const [file, setFile] = useState<GameFile | null>(null);
  const kind = game.status === 'published' ? 'Mise à jour' : 'Première publication';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!file) return;
    run(() => {
      submitGame({
        studioId: studio.id,
        gameId: game.id,
        actor: actorPseudo,
        version,
        notes,
        features: features.split('\n'),
        fixes: fixes.split('\n'),
        technical: technical.split('\n'),
        files: [file],
      });
      setNotes('');
      setFeatures('');
      setFixes('');
      setTechnical('');
      setFile(null);
      onDone();
    }, 'Demande envoyée au Super Admin');
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="flex items-start gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[0.04] p-2.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" strokeWidth={1.8} aria-hidden="true" />
        <p className="text-[10px] leading-relaxed text-ink-secondary">
          {kind} · la version actuelle {game.status === 'published' ? `v${game.version}` : 'reste privée'} reste
          disponible tant que le Super Admin n’a pas accepté cette demande. Aucune publication n’est automatique.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nouvelle version">
          <input value={version} onChange={(event) => setVersion(event.target.value)} className={inputClass} required />
        </Field>
        <Field label="Fichier du build">
          <BuildFilePicker file={file} onChange={setFile} slug={game.slug} version={version} />
        </Field>
      </div>
      <Field label="Notes de mise à jour">
        <textarea value={notes} onChange={(event) => setNotes(event.target.value)} className={`${inputClass} min-h-20`} required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Nouveautés" hint="Une par ligne.">
          <textarea value={features} onChange={(event) => setFeatures(event.target.value)} className={`${inputClass} min-h-20`} />
        </Field>
        <Field label="Corrections" hint="Une par ligne.">
          <textarea value={fixes} onChange={(event) => setFixes(event.target.value)} className={`${inputClass} min-h-20`} />
        </Field>
        <Field label="Modifications techniques" hint="Une par ligne.">
          <textarea value={technical} onChange={(event) => setTechnical(event.target.value)} className={`${inputClass} min-h-20`} />
        </Field>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <GhostButton onClick={onDone}>Annuler</GhostButton>
        <PrimaryButton type="submit" disabled={!file}>
          <Upload className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Soumettre au Super Admin
        </PrimaryButton>
      </div>
    </form>
  );
}

function BugDialog({
  studio,
  actorPseudo,
  bug,
  onClose,
}: Props & { bug: BugReport; onClose: () => void }) {
  const updateBug = useStudiosStore((state) => state.updateBug);
  const addBugComment = useStudiosStore((state) => state.addBugComment);
  const run = useRunStudioAction();
  const [status, setStatus] = useState<BugStatus>(bug.status);
  const [severity, setSeverity] = useState<BugSeverity>(bug.severity);
  const [assignedTo, setAssignedTo] = useState(bug.assignedTo ?? '');
  const [comment, setComment] = useState('');
  const canManage = can(studio, actorPseudo, 'bugs.manage');

  const save = () => {
    run(() => {
      updateBug(actorPseudo, bug.id, {
        status,
        severity,
        assignedTo: assignedTo || null,
      });
      onClose();
    }, 'Signalement mis à jour');
  };
  const submitComment = (event: FormEvent) => {
    event.preventDefault();
    run(() => {
      addBugComment(actorPseudo, bug.id, comment);
      setComment('');
    });
  };

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={bug.title}
      description={`Signalé par ${bug.reporter} · ${relativeTime(bug.createdAt)}`}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone={bug.severity === 'critical' ? 'danger' : bug.severity === 'high' ? 'warning' : 'neutral'}>
            Gravité {bug.severity}
          </Pill>
          <Pill tone={bug.status === 'fixed' || bug.status === 'closed' ? 'success' : 'info'}>
            {BUG_STATUS_LABELS[bug.status]}
          </Pill>
          {bug.assignedTo ? <Pill>Assigné à {bug.assignedTo}</Pill> : null}
        </div>
        <p className="rounded-xl border border-white/10 bg-black/15 p-3 text-xs leading-relaxed text-ink-secondary">
          {bug.body}
        </p>
        {canManage ? (
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Statut">
              <select value={status} onChange={(event) => setStatus(event.target.value as BugStatus)} className={`${selectClass} w-full`}>
                {(Object.entries(BUG_STATUS_LABELS) as [BugStatus, string][]).map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </Field>
            <Field label="Gravité">
              <select value={severity} onChange={(event) => setSeverity(event.target.value as BugSeverity)} className={`${selectClass} w-full`}>
                <option value="low">Basse</option>
                <option value="medium">Moyenne</option>
                <option value="high">Haute</option>
                <option value="critical">Critique</option>
              </select>
            </Field>
            <Field label="Assigner à">
              <select value={assignedTo} onChange={(event) => setAssignedTo(event.target.value)} className={`${selectClass} w-full`}>
                <option value="">Personne</option>
                {studio.members.map((member) => (
                  <option key={member.pseudo} value={member.pseudo}>{member.displayName}</option>
                ))}
              </select>
            </Field>
          </div>
        ) : null}
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Suivi</p>
          <div className="space-y-1.5">
            {bug.comments.length === 0 ? <p className="text-[10px] text-ink-muted">Aucun commentaire.</p> : null}
            {bug.comments.map((item) => (
              <div key={item.id} className="rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5">
                <p className="text-[9px] text-ink-muted">{item.author} · {formatDate(item.at, true)}</p>
                <p className="text-[10px] text-ink-secondary">{item.body}</p>
              </div>
            ))}
          </div>
          {canManage || bug.reporter === actorPseudo ? (
            <form onSubmit={submitComment} className="mt-2 flex gap-1.5">
              <input value={comment} onChange={(event) => setComment(event.target.value)} className={`${inputClass} flex-1`} placeholder="Ajouter un commentaire…" />
              <GhostButton type="submit" disabled={!comment.trim()} className="px-2">Envoyer</GhostButton>
            </form>
          ) : null}
        </div>
        <div className="flex justify-end gap-2">
          <GhostButton onClick={onClose}>Fermer</GhostButton>
          {canManage ? <PrimaryButton onClick={save}>Enregistrer</PrimaryButton> : null}
        </div>
      </div>
    </ModalDialog>
  );
}

function EditGameForm({
  game,
  actorPseudo,
  onDone,
}: {
  game: StudioGame;
  actorPseudo: string;
  onDone: () => void;
}) {
  const updateGame = useStudiosStore((state) => state.updateGame);
  const run = useRunStudioAction();
  const [name, setName] = useState(game.name);
  const [tagline, setTagline] = useState(game.tagline);
  const [description, setDescription] = useState(game.description);
  const [category, setCategory] = useState(game.category);
  const [minSpec, setMinSpec] = useState(game.minSpec);
  const [recSpec, setRecSpec] = useState(game.recSpec);
  const [notes, setNotes] = useState(game.notes);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run(() => {
          updateGame(actorPseudo, game.id, { name, tagline, description, category, minSpec, recSpec, notes });
          onDone();
        }, 'Fiche du jeu mise à jour');
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <Field label="Nom">
        <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} required />
      </Field>
      <Field label="Catégorie">
        <select value={category} onChange={(event) => setCategory(event.target.value)} className={`${selectClass} w-full`}>
          {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </Field>
      <Field label="Accroche" className="sm:col-span-2">
        <input value={tagline} onChange={(event) => setTagline(event.target.value)} className={inputClass} />
      </Field>
      <Field label="Description" className="sm:col-span-2">
        <textarea value={description} onChange={(event) => setDescription(event.target.value)} className={`${inputClass} min-h-24`} />
      </Field>
      <Field label="Configuration minimale">
        <input value={minSpec} onChange={(event) => setMinSpec(event.target.value)} className={inputClass} />
      </Field>
      <Field label="Configuration recommandée">
        <input value={recSpec} onChange={(event) => setRecSpec(event.target.value)} className={inputClass} />
      </Field>
      <Field label="Notes complémentaires" className="sm:col-span-2">
        <textarea value={notes} onChange={(event) => setNotes(event.target.value)} className={`${inputClass} min-h-16`} />
      </Field>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <GhostButton onClick={onDone}>Annuler</GhostButton>
        <PrimaryButton type="submit">Enregistrer la fiche</PrimaryButton>
      </div>
    </form>
  );
}

function BetaPanel({ studio, actorPseudo, game }: Props & { game: StudioGame }) {
  const createBeta = useStudiosStore((state) => state.createBeta);
  const inviteBetaTester = useStudiosStore((state) => state.inviteBetaTester);
  const addBetaFeedback = useStudiosStore((state) => state.addBetaFeedback);
  const run = useRunStudioAction();
  const [version, setVersion] = useState(`${game.version}-beta`);
  const [file, setFile] = useState<GameFile | null>(null);
  const [testers, setTesters] = useState('');
  const [testerPseudo, setTesterPseudo] = useState('');
  const [feedback, setFeedback] = useState('');
  const [rating, setRating] = useState(4);
  const canManage = can(studio, actorPseudo, 'beta.manage');
  const isTester = game.beta?.testers.some((tester) => tester.pseudo.toLowerCase() === actorPseudo.toLowerCase());

  if (!game.beta) {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-white/10 bg-black/15 p-4 text-[11px] text-ink-secondary">
          <p className="font-semibold text-ink-primary">Aucune version bêta</p>
          <p className="mt-1 leading-relaxed">
            Un programme bêta est privé : seuls les testeurs invités y ont accès. Le build n’est jamais distribué
            comme une version officielle.
          </p>
        </div>
        {canManage ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!file) return;
              run(() => {
                createBeta(actorPseudo, game.id, {
                  version,
                  file,
                  testers: testers.split(',').map((item) => item.trim()),
                });
                setFile(null);
                setTesters('');
              }, 'Programme bêta créé');
            }}
            className="grid gap-3 sm:grid-cols-2"
          >
            <Field label="Version de test">
              <input value={version} onChange={(event) => setVersion(event.target.value)} className={inputClass} required />
            </Field>
            <Field label="Build privé">
              <BuildFilePicker file={file} onChange={setFile} slug={game.slug} version={version} />
            </Field>
            <Field label="Inviter des testeurs" hint="Pseudos séparés par des virgules." className="sm:col-span-2">
              <input value={testers} onChange={(event) => setTesters(event.target.value)} className={inputClass} placeholder="alex, ari, demo" />
            </Field>
            <div className="sm:col-span-2">
              <PrimaryButton type="submit" disabled={!file}>
                <FlaskConical className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Créer la bêta
              </PrimaryButton>
            </div>
          </form>
        ) : (
          <p className="text-[10px] text-ink-muted">Ton rôle ne permet pas de gérer les bêta.</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Pill tone="info">
          <FlaskConical className="h-3 w-3" aria-hidden="true" /> Bêta {game.beta.version}
        </Pill>
        <Pill>Accès privé · {game.beta.testers.length} testeur(s)</Pill>
        <Pill>{game.beta.stats.sessions} session(s)</Pill>
        <Pill>{game.beta.stats.averageMinutes} min en moyenne</Pill>
        <Pill tone={game.beta.stats.crashRate > 1 ? 'warning' : 'success'}>
          Crashs {game.beta.stats.crashRate} %
        </Pill>
      </div>
      <div className="rounded-xl border border-white/10 bg-black/15 p-3">
        <p className="text-[9px] font-semibold uppercase tracking-wider text-ink-muted">Build de test</p>
        <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
          {game.beta.build.name} · {formatBytes(game.beta.build.sizeBytes)} · {game.beta.build.format}
        </p>
        <p className="text-[9px] text-ink-muted">SHA-256 {game.beta.build.sha256.slice(0, 24)}…</p>
      </div>
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Testeurs autorisés</p>
        <div className="flex flex-wrap gap-1">
          {game.beta.testers.map((tester) => (
            <Pill key={tester.pseudo} tone="neutral">@{tester.pseudo}</Pill>
          ))}
        </div>
        {canManage ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              run(() => {
                inviteBetaTester(actorPseudo, game.id, testerPseudo);
                setTesterPseudo('');
              }, 'Testeur invité');
            }}
            className="mt-2 flex gap-1.5"
          >
            <input value={testerPseudo} onChange={(event) => setTesterPseudo(event.target.value)} placeholder="Pseudo du testeur" className={`${inputClass} flex-1`} />
            <GhostButton type="submit" disabled={!testerPseudo.trim()} className="px-2">
              <Users className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" /> Inviter
            </GhostButton>
          </form>
        ) : null}
      </div>
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Retours des testeurs</p>
        <div className="space-y-1.5">
          {game.beta.feedback.length === 0 ? <p className="text-[10px] text-ink-muted">Aucun retour.</p> : null}
          {game.beta.feedback.map((item) => (
            <div key={item.id} className="rounded-lg border border-white/8 bg-white/[0.03] p-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-medium text-ink-primary">{item.pseudo}</p>
                <Pill tone={item.kind === 'bug' ? 'warning' : 'neutral'}>{item.kind === 'bug' ? 'Bug' : 'Retour'}</Pill>
              </div>
              <p className="mt-0.5 text-[10px] text-ink-secondary">{item.body}</p>
              <p className="mt-0.5 text-[9px] text-ink-muted">{item.rating}/5 · {relativeTime(item.at)}</p>
            </div>
          ))}
        </div>
        {canManage || isTester ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              run(() => {
                addBetaFeedback(actorPseudo, game.id, { kind: 'feedback', body: feedback, rating });
                setFeedback('');
              }, 'Retour enregistré');
            }}
            className="mt-2 flex flex-wrap gap-1.5"
          >
            <input value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="Ajouter un retour reçu…" className={`${inputClass} min-w-40 flex-1`} />
            <select value={rating} onChange={(event) => setRating(Number(event.target.value))} className={selectClass} aria-label="Note du retour">
              {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}/5</option>)}
            </select>
            <GhostButton type="submit" disabled={!feedback.trim()} className="px-2">Ajouter</GhostButton>
          </form>
        ) : null}
      </div>
    </div>
  );
}

type GameTab = 'sheet' | 'submit' | 'versions' | 'beta' | 'bugs';

function GameDialog({
  studio,
  actorPseudo,
  game,
  onClose,
}: Props & { game: StudioGame; onClose: () => void }) {
  const submissions = useStudiosStore((state) => state.submissions);
  const bugReports = useStudiosStore((state) => state.bugReports);
  const [tab, setTab] = useState<GameTab>('sheet');
  const [editing, setEditing] = useState(false);
  const [selectedBugId, setSelectedBugId] = useState<string | null>(null);
  const canEdit = can(studio, actorPseudo, 'games.edit');
  const canSubmit = can(studio, actorPseudo, 'games.submit');
  const gameSubmissions = submissions
    .filter((submission) => submission.gameId === game.id)
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  const pending = gameSubmissions.find(
    (submission) => submission.status === 'pending' || submission.status === 'reviewing',
  );
  const gameBugs = bugReports
    .filter((bug) => bug.gameId === game.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const selectedBug = gameBugs.find((bug) => bug.id === selectedBugId) ?? null;
  const latestChangelog = game.changelogs[0];

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={`${game.name} · v${game.version}`}
      description={`${studio.name} · ${game.category} · ${formatNumber(game.downloads)} téléchargements`}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <GameStatusPill status={game.status} />
          {pending ? <SubmissionStatusPill status={pending.status} /> : null}
          <Stars rating={game.rating} count={game.ratingCount} />
          <Pill tone="info">{formatNumber(game.activePlayers)} joueurs actifs</Pill>
          <Pill>{formatNumber(game.launches)} lancements</Pill>
        </div>

        <Tabs
          tabs={[
            { id: 'sheet', label: 'Fiche' },
            { id: 'submit', label: 'Soumission', count: gameSubmissions.filter((s) => s.status === 'pending' || s.status === 'reviewing').length },
            { id: 'versions', label: 'Versions', count: game.versions.length },
            { id: 'beta', label: 'Bêta' },
            { id: 'bugs', label: 'Bugs', count: gameBugs.filter((bug) => bug.status !== 'closed').length },
          ]}
          active={tab}
          onChange={setTab}
          ariaLabel={`Sections de ${game.name}`}
        />

        {tab === 'sheet' ? (
          <div className="space-y-3">
            {editing ? (
              <EditGameForm game={game} actorPseudo={actorPseudo} onDone={() => setEditing(false)} />
            ) : (
              <>
                <GameCover game={game} className="h-32 rounded-xl" />
                <p className="text-xs leading-relaxed text-ink-secondary">{game.description}</p>
                {game.screenshots.length > 0 ? (
                  <div>
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Captures d’écran</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {game.screenshots.map((shot) => (
                        <div key={shot.id} className="overflow-hidden rounded-lg border border-white/10">
                          <div className="h-20" style={{ background: `linear-gradient(135deg, ${shot.from}, ${shot.to})` }} />
                          <p className="truncate bg-black/20 px-2 py-1 text-[9px] text-ink-muted">{shot.label}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/10 bg-black/15 p-2.5 text-[11px]">
                    <p className="text-[9px] uppercase tracking-wider text-ink-muted">Configuration minimale</p>
                    <p className="mt-0.5 text-ink-secondary">{game.minSpec || '—'}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/15 p-2.5 text-[11px]">
                    <p className="text-[9px] uppercase tracking-wider text-ink-muted">Configuration recommandée</p>
                    <p className="mt-0.5 text-ink-secondary">{game.recSpec || '—'}</p>
                  </div>
                </div>
                {game.notes ? <p className="text-[10px] text-ink-muted">{game.notes}</p> : null}
                {latestChangelog ? (
                  <div className="rounded-xl border border-white/10 bg-black/15 p-3">
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-ink-muted">
                      Dernières notes · {latestChangelog.version}
                    </p>
                    <ul className="mt-1 list-inside list-disc text-[10px] text-ink-secondary">
                      {[...latestChangelog.features, ...latestChangelog.fixes].slice(0, 5).map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  </div>
                ) : null}
                <div className="flex justify-end gap-2">
                  <GhostButton onClick={() => setTab('submit')}>
                    <Upload className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Soumettre une version
                  </GhostButton>
                  {canEdit ? <PrimaryButton onClick={() => setEditing(true)}>Modifier la fiche</PrimaryButton> : null}
                </div>
              </>
            )}
          </div>
        ) : null}

        {tab === 'submit' ? (
          <div className="space-y-3">
            {pending ? (
              <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.05] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-ink-primary">{pending.title}</p>
                  <SubmissionStatusPill status={pending.status} />
                </div>
                <p className="mt-1 text-[10px] text-ink-muted">
                  Envoyée {relativeTime(pending.submittedAt)} par {pending.submittedBy}. La version publiée reste
                  disponible pendant l’examen.
                </p>
                {pending.feedback ? (
                  <p className="mt-1.5 rounded-lg border border-white/10 bg-black/15 p-2 text-[10px] text-ink-secondary">
                    Retour du Super Admin : {pending.feedback}
                  </p>
                ) : null}
              </div>
            ) : null}
            {!pending && canSubmit ? (
              <SubmitForm game={game} studio={studio} actorPseudo={actorPseudo} onDone={() => setTab('versions')} />
            ) : null}
            {!pending && !canSubmit ? (
              <p className="text-[11px] text-ink-muted">Ton rôle ne permet pas de soumettre une version.</p>
            ) : null}

            {gameSubmissions.length > 0 ? (
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Demandes précédentes</p>
                <div className="space-y-1">
                  {gameSubmissions.map((submission) => (
                    <div key={submission.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5">
                      <span className="text-[10px] text-ink-secondary">
                        {submission.version} · {formatDate(submission.submittedAt)}
                      </span>
                      <SubmissionStatusPill status={submission.status} />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === 'versions' ? (
          <div className="space-y-3">
            {game.versions.length === 0 ? (
              <p className="rounded-xl border border-white/10 bg-black/15 p-4 text-[11px] text-ink-muted">
                Aucune version validée. La première publication est en attente ou pas encore soumise.
              </p>
            ) : (
              <div className="space-y-2">
                {[...game.versions].reverse().map((version) => (
                  <div key={version.version} className="rounded-xl border border-white/10 bg-black/15 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-ink-primary">v{version.version}</p>
                      <Pill tone={version.status === 'published' ? 'success' : 'neutral'}>
                        {version.status === 'published' ? 'Version publiée' : 'Ancienne version conservée'}
                      </Pill>
                    </div>
                    <p className="mt-0.5 text-[10px] text-ink-muted">
                      {formatDate(version.createdAt)} · soumise par {version.submittedBy}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-secondary">{version.notes}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {version.files.map((file) => (
                        <span key={file.name} className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[9px] text-ink-muted">
                          {file.name} · {formatBytes(file.sizeBytes)}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {game.changelogs.length > 0 ? (
              <div>
                <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  <History className="h-3 w-3" aria-hidden="true" /> Changelogs
                </p>
                <div className="space-y-1.5">
                  {game.changelogs.map((log) => (
                    <div key={`${log.version}-${log.date}`} className="rounded-lg border border-white/8 bg-white/[0.03] p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-medium text-ink-primary">v{log.version}</p>
                        <span className="text-[9px] text-ink-muted">{formatDate(log.date)}</span>
                      </div>
                      <ul className="mt-1 list-inside list-disc text-[10px] text-ink-secondary">
                        {[...log.features, ...log.improvements, ...log.fixes, ...log.misc].map((line) => <li key={line}>{line}</li>)}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === 'beta' ? <BetaPanel studio={studio} actorPseudo={actorPseudo} game={game} /> : null}

        {tab === 'bugs' ? (
          <div className="space-y-2">
            {gameBugs.length === 0 ? (
              <p className="rounded-xl border border-white/10 bg-black/15 p-4 text-[11px] text-ink-muted">
                Aucun rapport de bug. Les joueurs peuvent en envoyer depuis la page publique du jeu.
              </p>
            ) : (
              gameBugs.map((bug) => (
                <button
                  key={bug.id}
                  type="button"
                  onClick={() => setSelectedBugId(bug.id)}
                  className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/15 p-2.5 text-left transition-colors hover:border-white/25 hover:bg-white/[0.04]"
                >
                  <Bug className="h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-medium text-ink-primary">{bug.title}</p>
                    <p className="text-[9px] text-ink-muted">
                      {bug.reporter} · {relativeTime(bug.createdAt)} · {bug.assignedTo ? `assigné à ${bug.assignedTo}` : 'non assigné'}
                    </p>
                  </div>
                  <Pill tone={bug.severity === 'critical' || bug.severity === 'high' ? 'danger' : 'neutral'}>
                    {bug.severity}
                  </Pill>
                  <Pill tone={bug.status === 'fixed' || bug.status === 'closed' ? 'success' : 'info'}>
                    {BUG_STATUS_LABELS[bug.status]}
                  </Pill>
                </button>
              ))
            )}
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
              <SecurityBadge verdict="review" />
              <p className="text-[10px] leading-relaxed text-ink-muted">
                Les signalements sont locaux à cet aperçu. Le serveur central les reliera aux vrais joueurs et aux
                builds publiés.
              </p>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between border-t border-white/10 pt-3">
          <span className="text-[9px] text-ink-muted">
            Dernière modification {relativeTime(game.updatedAt)}
          </span>
          <GhostButton onClick={onClose}>Fermer</GhostButton>
        </div>
      </div>

      {selectedBug ? (
        <BugDialog
          studio={studio}
          actorPseudo={actorPseudo}
          bug={selectedBug}
          onClose={() => setSelectedBugId(null)}
        />
      ) : null}
    </ModalDialog>
  );
}

export function GamesTab({ studio, actorPseudo }: Props) {
  const games = useStudiosStore((state) => state.games);
  const submissions = useStudiosStore((state) => state.submissions);
  const [creating, setCreating] = useState(false);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const studioGames = useMemo(
    () => games.filter((game) => game.studioId === studio.id),
    [games, studio.id],
  );
  const selectedGame = studioGames.find((game) => game.id === selectedGameId) ?? null;
  const canCreate = can(studio, actorPseudo, 'games.create');

  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <SectionHeading
          title="Jeux du studio"
          description="Chaque jeu a sa fiche, ses versions, sa bêta, ses bugs et ses statistiques. Une publication passe toujours par le Super Admin."
          icon={<Gamepad2 className="h-4 w-4" strokeWidth={1.8} />}
          actions={
            canCreate ? (
              <PrimaryButton onClick={() => setCreating(true)}>
                <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> Nouvelle fiche
              </PrimaryButton>
            ) : null
          }
        />
        {studioGames.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-black/15 p-4 text-xs text-ink-muted">
            Aucun jeu. Crée une fiche pour préparer une première publication.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {studioGames.map((game) => {
              const pending = submissions.find(
                (submission) =>
                  submission.gameId === game.id &&
                  (submission.status === 'pending' || submission.status === 'reviewing'),
              );
              return (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => setSelectedGameId(game.id)}
                  className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] text-left transition-colors hover:border-white/25"
                >
                  <GameCover game={game} className="h-28" />
                  <div className="p-2.5">
                    <div className="flex items-start justify-between gap-1.5">
                      <p className="truncate text-xs font-semibold text-ink-primary">{game.name}</p>
                      <GameStatusPill status={game.status} />
                    </div>
                    <p className="mt-0.5 text-[10px] text-ink-muted">
                      v{game.version} · {game.category}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {game.status === 'published' ? <Stars rating={game.rating} count={game.ratingCount} /> : null}
                      <span className="text-[9px] text-ink-muted">{formatNumber(game.downloads)} téléch.</span>
                      {pending ? <Pill tone="warning">En validation</Pill> : null}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
          <p className="text-[10px] leading-relaxed text-ink-muted">
            Un jeu soumis reste invisible dans le catalogue public. La version déjà validée reste disponible
            jusqu’à l’acceptation de la nouvelle.
          </p>
        </div>
      </Panel>

      {creating ? (
        <CreateGameDialog
          studio={studio}
          actorPseudo={actorPseudo}
          onClose={() => setCreating(false)}
          onCreated={(game) => setSelectedGameId(game.id)}
        />
      ) : null}
      {selectedGame ? (
        <GameDialog
          key={selectedGame.id}
          studio={studio}
          actorPseudo={actorPseudo}
          game={selectedGame}
          onClose={() => setSelectedGameId(null)}
        />
      ) : null}
    </div>
  );
}
