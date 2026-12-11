import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Ban,
  Bug,
  CheckCircle2,
  Download,
  FileArchive,
  FlaskConical,
  Gamepad2,
  History,
  Lock,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Star,
  Trophy,
  Users,
} from 'lucide-react';
import { ConfirmDialog, ModalDialog } from '@/components/ui/ModalDialog';
import { useStudiosStore } from '@/launcher/studios/store';
import {
  aggregateStats,
  BADGE_BY_ID,
  BADGE_DEFINITIONS,
  BUG_STATUS_LABELS,
  formatBytes,
  formatDate,
  formatNumber,
  levelProgress,
  studioScore,
} from '@/launcher/studios/model';
import type {
  BugReport,
  DecisionKind,
  LevelConfig,
  SecurityCheckStatus,
  Studio,
  StudioGame,
  Submission,
  SubmissionStatus,
} from '@/launcher/studios/types';
import {
  GameCover,
  GhostButton,
  LockedNotice,
  Metric,
  Panel,
  Pill,
  PrimaryButton,
  SecurityBadge,
  SectionHeading,
  SubmissionStatusPill,
  Tabs,
  inputClass,
  selectClass,
  useRunStudioAction,
  useStudioActor,
} from './components';

const SUBMISSION_LABELS: Record<SubmissionStatus, string> = {
  pending: 'En attente',
  reviewing: 'En cours d’examen',
  'changes-requested': 'Modifications demandées',
  accepted: 'Acceptée',
  rejected: 'Refusée',
};

const DECISION_LABELS: Record<DecisionKind, string> = {
  accepted: 'Acceptée',
  rejected: 'Refusée',
  'changes-requested': 'Modifications demandées',
};

const CHECK_TONE: Record<SecurityCheckStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  pass: 'success',
  warn: 'warning',
  fail: 'danger',
  pending: 'neutral',
};

function downloadManifest(submission: Submission, game: StudioGame, studio: Studio) {
  const manifest = {
    note: 'Manifeste de test local. Aucun binaire de jeu n’est distribué par cet aperçu.',
    generatedAt: new Date().toISOString(),
    submission: {
      id: submission.id,
      kind: submission.kind,
      version: submission.version,
      status: submission.status,
      submittedBy: submission.submittedBy,
      submittedAt: submission.submittedAt,
    },
    studio: { id: studio.id, name: studio.name, slug: studio.slug },
    game: { id: game.id, name: game.name, category: game.category, currentVersion: game.version },
    files: submission.files.map((file) => ({
      name: file.name,
      sizeBytes: file.sizeBytes,
      format: file.format,
      sha256: file.sha256,
      integrity: file.integrity,
    })),
    security: submission.security,
  };
  const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${game.slug}-${submission.version}-manifeste.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function AdminSubmissionDialog({
  submission,
  actorPseudo,
  onClose,
}: {
  submission: Submission;
  actorPseudo: string;
  onClose: () => void;
}) {
  const studios = useStudiosStore((state) => state.studios);
  const games = useStudiosStore((state) => state.games);
  const decisions = useStudiosStore((state) => state.decisions);
  const startReview = useStudiosStore((state) => state.startReview);
  const saveSubmissionNotes = useStudiosStore((state) => state.saveSubmissionNotes);
  const runLocalSecurityScan = useStudiosStore((state) => state.runLocalSecurityScan);
  const decideSubmission = useStudiosStore((state) => state.decideSubmission);
  const run = useRunStudioAction();
  const [internalNotes, setInternalNotes] = useState(submission.internalNotes);
  const [feedback, setFeedback] = useState(submission.feedback);
  const [reason, setReason] = useState(submission.decisionReason ?? '');
  const studio = studios.find((item) => item.id === submission.studioId);
  const game = games.find((item) => item.id === submission.gameId);
  const decided = submission.status === 'accepted' || submission.status === 'rejected';
  const history = decisions.filter((decision) => decision.gameId === submission.gameId).slice(0, 4);

  if (!studio || !game) return null;

  const saveNotes = () => {
    run(() => saveSubmissionNotes(actorPseudo, submission.id, { internalNotes, feedback }), 'Notes enregistrées');
  };
  const decide = (decision: DecisionKind) => {
    run(() => {
      saveSubmissionNotes(actorPseudo, submission.id, { internalNotes, feedback });
      decideSubmission(actorPseudo, submission.id, decision, reason || feedback);
      setReason('');
    }, decision === 'accepted' ? 'Publication acceptée' : decision === 'rejected' ? 'Demande refusée' : 'Modifications demandées');
  };

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={submission.title}
      description={`${studio.name} · ${submission.kind === 'update' ? 'Mise à jour' : 'Première publication'} · soumise ${formatDate(submission.submittedAt, true)}`}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <SubmissionStatusPill status={submission.status} />
          <SecurityBadge verdict={submission.security.verdict} />
          <Pill tone="info">v{submission.version}</Pill>
          <Pill>Par @{submission.submittedBy}</Pill>
          <Pill tone="neutral">{studio.name}</Pill>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/15 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Examen de la demande</p>
              <p className="mt-0.5 text-[10px] text-ink-secondary">
                Une analyse locale positive ne garantit jamais la sécurité. Aucun build n’est exécuté dans cet aperçu.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {submission.status === 'pending' ? (
                <GhostButton onClick={() => run(() => startReview(actorPseudo, submission.id), 'Demande prise en charge')}>
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Prendre en charge
                </GhostButton>
              ) : null}
              <GhostButton onClick={() => run(() => runLocalSecurityScan(actorPseudo, submission.id), 'Analyse locale relancée')}>
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Relancer l’analyse locale
              </GhostButton>
            </div>
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <div>
            <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              <FileArchive className="h-3 w-3" aria-hidden="true" /> Fichiers soumis
            </p>
            <div className="space-y-1.5">
              {submission.files.map((file) => (
                <div key={file.name} className="rounded-lg border border-white/10 bg-black/15 p-2">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="truncate text-[10px] font-medium text-ink-primary">{file.name}</p>
                    <Pill tone={file.integrity === 'ok' ? 'success' : 'danger'}>
                      {file.integrity === 'ok' ? 'Intégrité OK' : file.integrity === 'missing' ? 'Manquant' : 'Corrompu'}
                    </Pill>
                  </div>
                  <p className="mt-0.5 text-[9px] text-ink-muted">
                    {formatBytes(file.sizeBytes)} · {file.format} · SHA-256 {file.sha256.slice(0, 20)}…
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <GhostButton onClick={() => downloadManifest(submission, game, studio)} className="px-2 py-1 text-[10px]">
                <Download className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" /> Télécharger le manifeste
              </GhostButton>
              <span className="self-center text-[9px] text-ink-muted">Environnement de test sécurisé requis pour les binaires</span>
            </div>
          </div>

          <div>
            <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Analyse de sécurité
            </p>
            <div className="space-y-1">
              {submission.security.checks.map((check) => (
                <div key={check.id} className="flex items-start gap-1.5 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5">
                  <Pill tone={CHECK_TONE[check.status]} className="shrink-0">
                    {check.status === 'pass' ? 'OK' : check.status === 'fail' ? 'Échec' : check.status === 'warn' ? 'À vérifier' : 'En attente'}
                  </Pill>
                  <div>
                    <p className="text-[10px] font-medium text-ink-primary">{check.label}</p>
                    <p className="text-[9px] text-ink-muted">{check.detail}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-[9px] leading-relaxed text-ink-muted">{submission.security.note}</p>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/15 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Contenu de la version</p>
          {submission.notes ? (
            <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">{submission.notes}</p>
          ) : (
            <p className="mt-1 text-[10px] text-ink-muted">Aucune note de version.</p>
          )}
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {[
              { label: 'Nouveautés', items: submission.features },
              { label: 'Corrections', items: submission.fixes },
              { label: 'Technique', items: submission.technical },
            ].map((group) => (
              <div key={group.label}>
                <p className="text-[9px] font-semibold uppercase tracking-wider text-ink-muted">{group.label}</p>
                {group.items.length > 0 ? (
                  <ul className="mt-0.5 list-inside list-disc text-[10px] text-ink-secondary">
                    {group.items.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                ) : (
                  <p className="mt-0.5 text-[10px] text-ink-muted">—</p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-dashed border-white/15 bg-black/15 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <FlaskConical className="mt-0.5 h-4 w-4 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
              <div>
                <p className="text-[10px] font-semibold text-ink-primary">Test du jeu en environnement isolé</p>
                <p className="text-[9px] text-ink-muted">
                  Non disponible dans cet aperçu local : aucun binaire n’est exécuté sur la machine de production.
                </p>
              </div>
            </div>
            <GhostButton disabled>
              <FlaskConical className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Lancer le test isolé
            </GhostButton>
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Notes internes</p>
            <textarea
              value={internalNotes}
              onChange={(event) => setInternalNotes(event.target.value)}
              className={`${inputClass} min-h-20`}
              placeholder="Observations réservées au Super Admin…"
            />
          </div>
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Retour au studio</p>
            <textarea
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
              className={`${inputClass} min-h-20`}
              placeholder="Message visible par le studio…"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <GhostButton onClick={saveNotes} className="px-2.5 py-1.5 text-[10px]">Enregistrer les notes</GhostButton>
        </div>

        <div className="rounded-xl border border-white/12 bg-black/20 p-3">
          <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Décision de publication
          </p>
          {decided ? (
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-[10px] text-ink-secondary">
              Décision finale : <strong className="text-ink-primary">{SUBMISSION_LABELS[submission.status]}</strong>
              {submission.decisionReason ? ` · ${submission.decisionReason}` : ''}
              <span className="block text-[9px] text-ink-muted">
                Par {submission.decidedBy} · {formatDate(submission.decidedAt, true)}
              </span>
            </div>
          ) : (
            <>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className={`${inputClass} min-h-16`}
                placeholder="Motif du refus ou des modifications demandées. Obligatoire pour ces deux décisions."
              />
              <div className="mt-2 grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
                <button
                  type="button"
                  onClick={() => decide('rejected')}
                  disabled={!reason.trim() && !feedback.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300/25 bg-red-300/10 px-3 py-2 text-xs font-medium text-red-100 disabled:opacity-40"
                >
                  <Ban className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Refuser
                </button>
                <GhostButton
                  onClick={() => decide('changes-requested')}
                  disabled={!reason.trim() && !feedback.trim()}
                >
                  <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Demander des modifications
                </GhostButton>
                <PrimaryButton onClick={() => decide('accepted')}>
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Accepter et publier
                </PrimaryButton>
              </div>
            </>
          )}
          <p className="mt-2 text-[9px] leading-relaxed text-ink-muted">
            Accepter une première publication rend le jeu visible. Accepter une mise à jour déploie la nouvelle
            version et conserve l’ancienne dans l’historique. Une décision est définitive et journalisée.
          </p>
        </div>

        {history.length > 0 ? (
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Décisions précédentes sur ce jeu</p>
            <div className="space-y-1">
              {history.map((decision) => (
                <div key={decision.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5 text-[10px]">
                  <span className="text-ink-secondary">v{decision.version} · {DECISION_LABELS[decision.decision]}</span>
                  <span className="text-ink-muted">{formatDate(decision.at)} · {decision.admin}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex justify-end border-t border-white/10 pt-3">
          <GhostButton onClick={onClose}>Fermer</GhostButton>
        </div>
      </div>
    </ModalDialog>
  );
}

function AdminEditStudioDialog({ studio, actorPseudo, onClose }: { studio: Studio; actorPseudo: string; onClose: () => void }) {
  const adminUpdateStudio = useStudiosStore((state) => state.adminUpdateStudio);
  const run = useRunStudioAction();
  const [name, setName] = useState(studio.name);
  const [tagline, setTagline] = useState(studio.tagline);
  const [description, setDescription] = useState(studio.description);
  return (
    <ModalDialog open onClose={onClose} title={`Modifier ${studio.name}`} description="Le Super Admin peut corriger les informations publiques. Les changements sont journalisés." maxWidthClass="max-w-lg">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(() => {
            adminUpdateStudio(actorPseudo, studio.id, { name, tagline, description });
            onClose();
          }, 'Studio mis à jour');
        }}
        className="space-y-3"
      >
        <label className="block">
          <span className="mb-1 block text-[11px] text-ink-secondary">Nom</span>
          <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} required />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] text-ink-secondary">Accroche</span>
          <input value={tagline} onChange={(event) => setTagline(event.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] text-ink-secondary">Description</span>
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} className={`${inputClass} min-h-24`} />
        </label>
        <div className="flex justify-end gap-2">
          <GhostButton onClick={onClose}>Annuler</GhostButton>
          <PrimaryButton type="submit">Enregistrer</PrimaryButton>
        </div>
      </form>
    </ModalDialog>
  );
}

function SuspendDialog({ studio, actorPseudo, onClose }: { studio: Studio; actorPseudo: string; onClose: () => void }) {
  const suspendStudio = useStudiosStore((state) => state.suspendStudio);
  const run = useRunStudioAction();
  const [reason, setReason] = useState('');
  return (
    <ModalDialog open onClose={onClose} title={`Suspendre ${studio.name}`} description="Les jeux publiés du studio sont masqués et les actions de gestion sont bloquées." maxWidthClass="max-w-md">
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-[11px] text-ink-secondary">Motif de la suspension</span>
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} className={`${inputClass} min-h-20`} placeholder="Motif conservé dans l’historique." />
        </label>
        <div className="flex justify-end gap-2">
          <GhostButton onClick={onClose}>Annuler</GhostButton>
          <button
            type="button"
            disabled={!reason.trim()}
            onClick={() =>
              run(() => {
                suspendStudio(actorPseudo, studio.id, reason);
                onClose();
              }, 'Studio suspendu')
            }
            className="rounded-lg border border-red-300/25 bg-red-300/10 px-3 py-2 text-xs font-medium text-red-100 disabled:opacity-40"
          >
            Suspendre le studio
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}

function MembersDialog({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  return (
    <ModalDialog open onClose={onClose} title={`Membres de ${studio.name}`} description={`${studio.members.length} membre(s).`} maxWidthClass="max-w-lg">
      <div className="space-y-1.5">
        {studio.members.map((member) => (
          <div key={member.pseudo} className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-2">
            <div>
              <p className="text-[11px] font-medium text-ink-primary">{member.displayName}</p>
              <p className="text-[9px] text-ink-muted">@{member.pseudo} · arrivé {formatDate(member.joinedAt)}</p>
            </div>
            <Pill tone={member.role === 'founder' ? 'gold' : 'neutral'}>{member.role}</Pill>
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-end"><GhostButton onClick={onClose}>Fermer</GhostButton></div>
    </ModalDialog>
  );
}

function GrantBadgeDialog({ studio, actorPseudo, onClose }: { studio: Studio; actorPseudo: string; onClose: () => void }) {
  const grantBadge = useStudiosStore((state) => state.grantBadge);
  const run = useRunStudioAction();
  const available = BADGE_DEFINITIONS.filter((badge) => !studio.badges.some((award) => award.badgeId === badge.id));
  const [badgeId, setBadgeId] = useState(available[0]?.id ?? '');
  const [note, setNote] = useState('');
  return (
    <ModalDialog open onClose={onClose} title={`Récompenser ${studio.name}`} description="Attribue un badge manuel. Le studio reçoit une notification." maxWidthClass="max-w-md">
      {available.length === 0 ? (
        <p className="text-[11px] text-ink-muted">Ce studio possède déjà tous les badges.</p>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            run(() => {
              grantBadge(actorPseudo, studio.id, badgeId, note);
              onClose();
            }, 'Badge attribué');
          }}
          className="space-y-3"
        >
          <label className="block">
            <span className="mb-1 block text-[11px] text-ink-secondary">Badge</span>
            <select value={badgeId} onChange={(event) => setBadgeId(event.target.value)} className={`${selectClass} w-full`}>
              {available.map((badge) => (
                <option key={badge.id} value={badge.id}>{badge.name} · {badge.rarity}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] text-ink-secondary">Note (optionnelle)</span>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} className={`${inputClass} min-h-16`} />
          </label>
          <div className="flex justify-end gap-2">
            <GhostButton onClick={onClose}>Annuler</GhostButton>
            <PrimaryButton type="submit">Attribuer le badge</PrimaryButton>
          </div>
        </form>
      )}
      {available.length === 0 ? <div className="mt-3 flex justify-end"><GhostButton onClick={onClose}>Fermer</GhostButton></div> : null}
    </ModalDialog>
  );
}

function LevelsEditor({ actorPseudo }: { actorPseudo: string }) {
  const levels = useStudiosStore((state) => state.levels);
  const setLevels = useStudiosStore((state) => state.setLevels);
  const run = useRunStudioAction();
  const [config, setConfig] = useState<LevelConfig>({
    names: [...levels.names],
    thresholds: [...levels.thresholds],
  });
  return (
    <Panel className="p-4">
      <SectionHeading
        title="Niveaux et seuils d’XP"
        description="Configure les six niveaux. Les seuils doivent être croissants. L’XP ne vient que des publications et mises à jour validées."
        icon={<Trophy className="h-4 w-4" strokeWidth={1.8} />}
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(() => setLevels(actorPseudo, config), 'Seuils enregistrés');
        }}
        className="space-y-2"
      >
        {config.names.map((name, index) => (
          <div key={index} className="grid grid-cols-[28px_1fr_110px_28px] items-center gap-2">
            <span className="text-[10px] font-semibold text-ink-muted">{index + 1}</span>
            <input
              value={name}
              onChange={(event) =>
                setConfig((current) => ({
                  ...current,
                  names: current.names.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)),
                }))
              }
              className={inputClass}
              aria-label={`Nom du niveau ${index + 1}`}
            />
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={0}
                value={config.thresholds[index]}
                disabled={index === 0}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    thresholds: current.thresholds.map((item, itemIndex) =>
                      itemIndex === index ? Number(event.target.value) : item,
                    ),
                  }))
                }
                className={`${inputClass} text-right`}
                aria-label={`Seuil du niveau ${index + 1}`}
              />
              <span className="text-[9px] text-ink-muted">XP</span>
            </div>
            <span />
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[9px] text-ink-muted">+320 XP par première publication validée · +140 XP par mise à jour validée.</p>
          <PrimaryButton type="submit">Enregistrer les niveaux</PrimaryButton>
        </div>
      </form>
    </Panel>
  );
}

function AdminReports() {
  const bugReports = useStudiosStore((state) => state.bugReports);
  const games = useStudiosStore((state) => state.games);
  const studios = useStudiosStore((state) => state.studios);
  const [status, setStatus] = useState<'all' | BugReport['status']>('all');
  const visible = bugReports
    .filter((bug) => status === 'all' || bug.status === status)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return (
    <Panel className="p-4">
      <SectionHeading
        title="Signalements des joueurs"
        description="Vue globale en lecture seule. Chaque studio traite ses propres bugs dans son espace."
        icon={<Bug className="h-4 w-4" strokeWidth={1.8} />}
        actions={
          <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className={selectClass} aria-label="Filtrer les signalements">
            <option value="all">Tous les statuts</option>
            {(Object.entries(BUG_STATUS_LABELS) as [BugReport['status'], string][]).map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        }
      />
      {visible.length === 0 ? (
        <p className="text-[11px] text-ink-muted">Aucun signalement pour ce filtre.</p>
      ) : (
        <div className="space-y-1.5">
          {visible.map((bug) => {
            const game = games.find((item) => item.id === bug.gameId);
            const studio = studios.find((item) => item.id === bug.studioId);
            return (
              <div key={bug.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-2">
                <Bug className="h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[10px] font-medium text-ink-primary">{bug.title}</p>
                  <p className="text-[9px] text-ink-muted">
                    {game?.name ?? 'Jeu'} · {studio?.name ?? 'Studio'} · {bug.reporter} · {formatDate(bug.createdAt)}
                  </p>
                </div>
                <Pill tone={bug.severity === 'critical' || bug.severity === 'high' ? 'danger' : 'neutral'}>{bug.severity}</Pill>
                <Pill tone={bug.status === 'fixed' || bug.status === 'closed' ? 'success' : 'info'}>{BUG_STATUS_LABELS[bug.status]}</Pill>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

function HistoryTab() {
  const decisions = useStudiosStore((state) => state.decisions);
  const [decision, setDecision] = useState<'all' | DecisionKind>('all');
  const [query, setQuery] = useState('');
  const visible = decisions
    .filter((item) => decision === 'all' || item.decision === decision)
    .filter((item) =>
      query.trim()
        ? `${item.gameName} ${item.studioName} ${item.version} ${item.admin}`.toLowerCase().includes(query.trim().toLowerCase())
        : true,
    );
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un jeu, un studio, une version…" className={`${inputClass} flex-1`} aria-label="Rechercher dans l’historique" />
        <select value={decision} onChange={(event) => setDecision(event.target.value as typeof decision)} className={selectClass} aria-label="Filtrer les décisions">
          <option value="all">Toutes les décisions</option>
          <option value="accepted">Acceptées</option>
          <option value="rejected">Refusées</option>
          <option value="changes-requested">Modifications demandées</option>
        </select>
      </div>
      {visible.length === 0 ? (
        <p className="text-[11px] text-ink-muted">Aucune décision enregistrée.</p>
      ) : (
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[10px]">
            <thead className="text-[9px] uppercase tracking-wider text-ink-muted">
              <tr className="border-b border-white/10">
                <th className="px-3 py-2 font-medium">Jeu / studio</th>
                <th className="px-2 py-2 font-medium">Version</th>
                <th className="px-2 py-2 font-medium">Type</th>
                <th className="px-2 py-2 font-medium">Décision</th>
                <th className="px-2 py-2 font-medium">Admin</th>
                <th className="px-2 py-2 font-medium">Sécurité</th>
                <th className="px-2 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Motif / commentaire</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {visible.map((item) => (
                <tr key={item.id} className="text-ink-secondary">
                  <td className="px-3 py-2">
                    <p className="text-[11px] font-medium text-ink-primary">{item.gameName}</p>
                    <p className="text-[9px] text-ink-muted">{item.studioName}</p>
                  </td>
                  <td className="px-2 py-2">v{item.version}</td>
                  <td className="px-2 py-2">{item.kind === 'update' ? 'Mise à jour' : 'Première publication'}</td>
                  <td className="px-2 py-2">
                    <Pill tone={item.decision === 'accepted' ? 'success' : item.decision === 'rejected' ? 'danger' : 'warning'}>
                      {DECISION_LABELS[item.decision]}
                    </Pill>
                  </td>
                  <td className="px-2 py-2">@{item.admin}</td>
                  <td className="px-2 py-2"><SecurityBadge verdict={item.securityVerdict} /></td>
                  <td className="px-2 py-2">{formatDate(item.at, true)}</td>
                  <td className="max-w-64 px-3 py-2">
                    <p className="line-clamp-2 text-[9px] text-ink-muted">{item.reason || '—'}</p>
                    {item.comments ? <p className="line-clamp-1 text-[8px] text-ink-muted/70">{item.comments}</p> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}

type AdminTab = 'queue' | 'studios' | 'rewards' | 'reports' | 'history';

export function StudioAdminPage() {
  const actor = useStudioActor();
  const studios = useStudiosStore((state) => state.studios);
  const games = useStudiosStore((state) => state.games);
  const submissions = useStudiosStore((state) => state.submissions);
  const decisions = useStudiosStore((state) => state.decisions);
  const notifications = useStudiosStore((state) => state.notifications);
  const reactivateStudio = useStudiosStore((state) => state.reactivateStudio);
  const markNotificationsRead = useStudiosStore((state) => state.markNotificationsRead);
  const run = useRunStudioAction();
  const [tab, setTab] = useState<AdminTab>('queue');
  const [statusFilter, setStatusFilter] = useState<'all' | SubmissionStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'first-release' | 'update'>('all');
  const [query, setQuery] = useState('');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<Studio | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<Studio | null>(null);
  const [membersTarget, setMembersTarget] = useState<Studio | null>(null);
  const [badgeTarget, setBadgeTarget] = useState<Studio | null>(null);
  const [reactivateTarget, setReactivateTarget] = useState<Studio | null>(null);

  const selectedSubmission = submissions.find((item) => item.id === selectedSubmissionId) ?? null;
  const adminNotifications = notifications.filter((item) => item.admin).slice(0, 5);
  const unread = notifications.filter(
    (item) =>
      item.admin &&
      !item.readBy.some((pseudo) => pseudo.toLowerCase() === actor.pseudo.toLowerCase()),
  ).length;

  const bugReports = useStudiosStore((state) => state.bugReports);
  const pending = submissions.filter((submission) => submission.status === 'pending' || submission.status === 'reviewing');
  const published = games.filter((game) => game.status === 'published');
  const publishedStats = aggregateStats(published);
  const allDownloads = publishedStats.downloads;
  const openBugs = bugReports.filter((bug) => bug.status !== 'fixed' && bug.status !== 'closed').length;

  const visibleSubmissions = useMemo(() => {
    const search = query.trim().toLowerCase();
    return submissions
      .filter((submission) => statusFilter === 'all' || submission.status === statusFilter)
      .filter((submission) => typeFilter === 'all' || submission.kind === typeFilter)
      .filter((submission) => {
        if (!search) return true;
        const studio = studios.find((item) => item.id === submission.studioId);
        const game = games.find((item) => item.id === submission.gameId);
        return `${submission.title} ${submission.submittedBy} ${studio?.name ?? ''} ${game?.name ?? ''}`
          .toLowerCase()
          .includes(search);
      })
      .sort((a, b) => {
        const priority: Record<SubmissionStatus, number> = {
          pending: 0,
          reviewing: 1,
          'changes-requested': 2,
          accepted: 3,
          rejected: 4,
        };
        return priority[a.status] - priority[b.status] || new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
      });
  }, [games, query, statusFilter, studios, submissions, typeFilter]);

  if (!actor.isAdmin) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">Administration des studios</h1>
        <LockedNotice
          title="Accès réservé au Super Admin"
          description="Cette page regroupe les demandes de publication, les studios, les niveaux et l’historique des décisions. Connecte-toi avec le compte @superadmin local pour y accéder."
        />
      </div>
    );
  }

  const adminTabs: { id: AdminTab; label: string; count?: number }[] = [
    { id: 'queue', label: 'File de publication', count: pending.length },
    { id: 'studios', label: 'Studios', count: studios.length },
    { id: 'rewards', label: 'Niveaux & badges' },
    { id: 'reports', label: 'Signalements' },
    { id: 'history', label: 'Historique', count: decisions.length },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted">Super Admin</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">Administration des studios</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Examen des publications, gestion des studios, niveaux, récompenses et historique des décisions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone="gold"><ShieldCheck className="h-3 w-3" aria-hidden="true" /> Super Admin local</Pill>
          <Pill tone={unread > 0 ? 'warning' : 'neutral'}><History className="h-3 w-3" aria-hidden="true" /> {unread} notification(s)</Pill>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-6">
        <Metric label="Studios" value={String(studios.length)} detail={`${studios.filter((studio) => studio.status === 'active').length} actif(s)`} icon={<Users className="h-4 w-4" />} />
        <Metric label="Jeux publiés" value={String(published.length)} detail={`${formatNumber(allDownloads)} téléch.`} icon={<Gamepad2 className="h-4 w-4" />} />
        <Metric label="Joueurs actifs" value={formatNumber(publishedStats.activePlayers)} detail={`${formatNumber(publishedStats.players)} joueurs uniques`} icon={<Users className="h-4 w-4" />} />
        <Metric label="Demandes" value={String(pending.length)} detail="Aucune publication automatique" icon={<FlaskConical className="h-4 w-4" />} />
        <Metric label="Signalements" value={String(openBugs)} detail="Bugs ouverts" icon={<Bug className="h-4 w-4" />} />
        <Metric label="Décisions" value={String(decisions.length)} detail={`${decisions.filter((item) => item.decision === 'accepted').length} acceptée(s)`} icon={<History className="h-4 w-4" />} />
      </div>

      {adminNotifications.length > 0 ? (
        <Panel className="p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Notifications administrateur</p>
            <button type="button" onClick={() => markNotificationsRead(actor.pseudo, { admin: true })} className="text-[10px] text-ink-secondary hover:text-ink-primary">
              Tout marquer comme lu
            </button>
          </div>
          <div className="mt-1.5 grid gap-1.5 lg:grid-cols-2">
            {adminNotifications.slice(0, 4).map((item) => (
              <div key={item.id} className={`rounded-lg border px-2.5 py-1.5 ${item.readBy.length === 0 ? 'border-accent/20 bg-accent/[0.06]' : 'border-white/8 bg-white/[0.03]'}`}>
                <p className="text-[10px] font-medium text-ink-primary">{item.title}</p>
                <p className="line-clamp-1 text-[9px] text-ink-secondary">{item.body}</p>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      <Tabs tabs={adminTabs} active={tab} onChange={setTab} ariaLabel="Sections du Super Admin" />

      {tab === 'queue' ? (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un jeu, un studio, un développeur…" className={`${inputClass} flex-1`} aria-label="Rechercher une demande" />
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className={selectClass} aria-label="Filtrer par statut">
              <option value="all">Tous les statuts</option>
              {(Object.entries(SUBMISSION_LABELS) as [SubmissionStatus, string][]).map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as typeof typeFilter)} className={selectClass} aria-label="Filtrer par type">
              <option value="all">Tous les types</option>
              <option value="first-release">Première publication</option>
              <option value="update">Mise à jour</option>
            </select>
          </div>

          {visibleSubmissions.length === 0 ? (
            <Panel className="p-5 text-center text-[11px] text-ink-muted">Aucune demande pour ces filtres.</Panel>
          ) : (
            <div className="space-y-2">
              {visibleSubmissions.map((submission) => {
                const studio = studios.find((item) => item.id === submission.studioId);
                const game = games.find((item) => item.id === submission.gameId);
                if (!studio || !game) return null;
                return (
                  <Panel key={submission.id} className="p-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <GameCover game={game} className="h-12 w-16 shrink-0 rounded-lg" label={false} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-semibold text-ink-primary">{submission.title}</p>
                          <SubmissionStatusPill status={submission.status} />
                          <SecurityBadge verdict={submission.security.verdict} />
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-ink-muted">
                          {studio.name} · @{submission.submittedBy} · {submission.kind === 'update' ? 'Mise à jour' : 'Première publication'} · {formatDate(submission.submittedAt, true)}
                        </p>
                      </div>
                      <div className="hidden text-right sm:block">
                        <p className="text-[9px] uppercase tracking-wider text-ink-muted">Version</p>
                        <p className="text-xs font-semibold text-ink-primary">v{submission.version}</p>
                      </div>
                      <GhostButton onClick={() => setSelectedSubmissionId(submission.id)} className="px-2.5 py-1.5 text-[10px]">
                        Examiner
                      </GhostButton>
                    </div>
                  </Panel>
                );
              })}
            </div>
          )}
          <div className="rounded-xl border border-amber-300/15 bg-amber-300/[0.04] p-3 text-[10px] leading-relaxed text-ink-secondary">
            <strong className="text-amber-100">Règle absolue :</strong> un jeu ou une mise à jour soumis n’est jamais
            publié automatiquement. Seul le Super Admin peut accepter. La version actuellement publiée reste en
            ligne tant que la nouvelle n’est pas validée.
          </div>
        </div>
      ) : null}

      {tab === 'studios' ? (
        <div className="space-y-2">
          {studios.map((studio) => {
            const studioGames = games.filter((game) => game.studioId === studio.id);
            const stats = aggregateStats(studioGames);
            const level = levelProgress(studio.xp);
            return (
              <Panel key={studio.id} className="p-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 text-[10px] font-bold text-white" style={{ background: `linear-gradient(135deg, ${studio.color}, ${studio.accent})` }}>
                    {studio.logoInitial}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-semibold text-ink-primary">{studio.name}</p>
                      <Pill tone={studio.status === 'active' ? 'success' : 'danger'}>{studio.status === 'active' ? 'Actif' : 'Suspendu'}</Pill>
                      <Pill tone="neutral">Niv. {level.level} · {level.name}</Pill>
                    </div>
                    <p className="truncate text-[10px] text-ink-muted">
                      {studio.members.length} membre(s) · {stats.published.length} jeu(x) publié(s) · {formatNumber(stats.downloads)} téléch. · score {formatNumber(studioScore(studio, studioGames))}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Link to={`/studios/${studio.slug}`} className="rounded-lg border border-white/12 px-2 py-1 text-[10px] text-ink-primary hover:bg-white/[0.06]">Voir</Link>
                    <GhostButton onClick={() => setMembersTarget(studio)} className="px-2 py-1 text-[10px]">Membres</GhostButton>
                    <GhostButton onClick={() => setEditTarget(studio)} className="px-2 py-1 text-[10px]"><Pencil className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" /> Modifier</GhostButton>
                    <GhostButton onClick={() => setBadgeTarget(studio)} className="px-2 py-1 text-[10px]"><Award className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" /> Badge</GhostButton>
                    {studio.status === 'active' ? (
                      <button type="button" onClick={() => setSuspendTarget(studio)} className="rounded-lg border border-red-300/25 bg-red-300/10 px-2 py-1 text-[10px] text-red-100 hover:bg-red-300/15">
                        Suspendre
                      </button>
                    ) : (
                      <button type="button" onClick={() => setReactivateTarget(studio)} className="rounded-lg border border-emerald-300/25 bg-emerald-300/10 px-2 py-1 text-[10px] text-emerald-100 hover:bg-emerald-300/15">
                        Réactiver
                      </button>
                    )}
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
      ) : null}

      {tab === 'rewards' ? (
        <div className="space-y-4">
          <LevelsEditor actorPseudo={actor.pseudo} />
          <Panel className="p-4">
            <SectionHeading title="Badges" description="Attribution automatique selon les données, ou manuelle par le Super Admin." icon={<Award className="h-4 w-4" strokeWidth={1.8} />} />
            <div className="grid gap-1.5 sm:grid-cols-2">
              {BADGE_DEFINITIONS.map((badge) => (
                <div key={badge.id} className="rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-[10px] font-medium text-ink-primary">{badge.name}</p>
                    <Pill tone={badge.rarity === 'legendary' ? 'gold' : badge.rarity === 'epic' ? 'warning' : 'neutral'}>{badge.rarity}</Pill>
                  </div>
                  <p className="text-[9px] text-ink-muted">{badge.description}</p>
                  <p className="text-[8px] text-ink-muted/80">{badge.condition}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select
                onChange={(event) => {
                  const studio = studios.find((item) => item.id === event.target.value);
                  if (studio) setBadgeTarget(studio);
                  event.target.value = '';
                }}
                className={selectClass}
                defaultValue=""
                aria-label="Attribuer un badge à un studio"
              >
                <option value="" disabled>Attribuer un badge à un studio…</option>
                {studios.map((studio) => <option key={studio.id} value={studio.id}>{studio.name}</option>)}
              </select>
              <span className="text-[9px] text-ink-muted">Récompenses spéciales, événements et choix du Super Admin.</span>
            </div>
          </Panel>
          <Panel className="p-4">
            <SectionHeading title="Classement actuel" description="Le score combine téléchargements, joueurs, notes, mises à jour et activité." icon={<Star className="h-4 w-4" strokeWidth={1.8} />} />
            <div className="space-y-1">
              {[...studios]
                .filter((studio) => studio.status === 'active')
                .sort((a, b) => studioScore(b, games.filter((game) => game.studioId === b.id)) - studioScore(a, games.filter((game) => game.studioId === a.id)))
                .slice(0, 5)
                .map((studio, index) => (
                  <div key={studio.id} className="flex items-center gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5 text-[10px]">
                    <span className="w-4 text-center font-semibold text-ink-muted">{index + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-ink-primary">{studio.name}</span>
                    <span className="text-ink-muted">{formatNumber(studioScore(studio, games.filter((game) => game.studioId === studio.id)))}</span>
                  </div>
                ))}
            </div>
          </Panel>
        </div>
      ) : null}

      {tab === 'reports' ? <AdminReports /> : null}
      {tab === 'history' ? <HistoryTab /> : null}

      {selectedSubmission ? (
        <AdminSubmissionDialog
          key={selectedSubmission.id}
          submission={selectedSubmission}
          actorPseudo={actor.pseudo}
          onClose={() => setSelectedSubmissionId(null)}
        />
      ) : null}
      {editTarget ? <AdminEditStudioDialog studio={editTarget} actorPseudo={actor.pseudo} onClose={() => setEditTarget(null)} /> : null}
      {suspendTarget ? <SuspendDialog studio={suspendTarget} actorPseudo={actor.pseudo} onClose={() => setSuspendTarget(null)} /> : null}
      {membersTarget ? <MembersDialog studio={membersTarget} onClose={() => setMembersTarget(null)} /> : null}
      {badgeTarget ? <GrantBadgeDialog studio={badgeTarget} actorPseudo={actor.pseudo} onClose={() => setBadgeTarget(null)} /> : null}
      <ConfirmDialog
        open={reactivateTarget !== null}
        onClose={() => setReactivateTarget(null)}
        onConfirm={() => {
          if (reactivateTarget) {
            run(() => {
              reactivateStudio(actor.pseudo, reactivateTarget.id);
              setReactivateTarget(null);
            }, 'Studio réactivé');
          }
        }}
        title={`Réactiver ${reactivateTarget?.name ?? 'ce studio'} ?`}
        description="Les jeux publiés redeviennent visibles et le studio peut de nouveau soumettre des versions."
        confirmLabel="Réactiver"
      />

      <p className="flex items-center gap-1.5 text-[10px] text-ink-muted">
        <Lock className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
        Les décisions et les actions du Super Admin sont enregistrées dans l’historique local. Le serveur central
        ajoutera l’authentification forte et l’exécution isolée des builds.
      </p>
    </div>
  );
}
