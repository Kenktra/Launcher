import { useMemo, useState, type FormEvent } from 'react';
import {
  BriefcaseBusiness,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { ConfirmDialog, ModalDialog } from '@/components/ui/ModalDialog';
import { EmptyState } from '@/launcher/components';
import { useStudiosStore } from '@/launcher/studios/store';
import { can, STUDIO_ROLES } from '@/launcher/studios/permissions';
import {
  COLLABORATION_LABELS,
  formatDate,
  relativeTime,
  roleLabel,
} from '@/launcher/studios/model';
import type {
  Application,
  OfferCollaboration,
  RecruitmentOffer,
  Studio,
  StudioRoleId,
} from '@/launcher/studios/types';
import {
  Field,
  GhostButton,
  Panel,
  Pill,
  PrimaryButton,
  SectionHeading,
  inputClass,
  selectClass,
  useRunStudioAction,
} from './components';

interface Props {
  studio: Studio;
  actorPseudo: string;
}

const COLLABORATIONS = Object.entries(COLLABORATION_LABELS) as [OfferCollaboration, string][];

function OfferDialog({
  studio,
  actorPseudo,
  offer,
  onClose,
}: {
  studio: Studio;
  actorPseudo: string;
  offer: RecruitmentOffer | null;
  onClose: () => void;
}) {
  const publishOffer = useStudiosStore((state) => state.publishOffer);
  const updateOffer = useStudiosStore((state) => state.updateOffer);
  const run = useRunStudioAction();
  const [title, setTitle] = useState(offer?.title ?? '');
  const [role, setRole] = useState<StudioRoleId>(offer?.role ?? 'developer');
  const [places, setPlaces] = useState(offer?.places ?? 1);
  const [description, setDescription] = useState(offer?.description ?? '');
  const [skills, setSkills] = useState(offer?.skills.join(', ') ?? '');
  const [responsibilities, setResponsibilities] = useState(offer?.responsibilities.join('\n') ?? '');
  const [collaboration, setCollaboration] = useState<OfferCollaboration>(offer?.collaboration ?? 'remote');
  const [conditions, setConditions] = useState(offer?.conditions ?? '');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(() => {
      const payload = {
        title,
        role,
        places: Math.max(1, Math.min(20, places)),
        description,
        skills: skills.split(',').map((item) => item.trim()),
        responsibilities: responsibilities.split('\n').map((item) => item.trim()),
        collaboration,
        conditions,
      };
      if (offer) updateOffer(actorPseudo, offer.id, payload);
      else publishOffer(actorPseudo, studio.id, payload);
      onClose();
    }, offer ? 'Offre mise à jour' : 'Offre publiée');
  };

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={offer ? `Modifier « ${offer.title} »` : 'Publier une offre'}
      description="L’offre apparaît dans la page publique de recrutement et sur la fiche du studio."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Poste recherché" className="sm:col-span-2">
          <input value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} required maxLength={100} />
        </Field>
        <Field label="Rôle proposé">
          <select value={role} onChange={(event) => setRole(event.target.value as StudioRoleId)} className={`${selectClass} w-full`}>
            {STUDIO_ROLES.filter((item) => item.id !== 'founder').map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Places disponibles">
          <input
            type="number"
            min={1}
            max={20}
            value={places}
            onChange={(event) => setPlaces(Number(event.target.value))}
            className={inputClass}
          />
        </Field>
        <Field label="Description du poste" className="sm:col-span-2">
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={`${inputClass} min-h-20`}
            required
            maxLength={800}
          />
        </Field>
        <Field label="Compétences" hint="Séparées par des virgules.">
          <input value={skills} onChange={(event) => setSkills(event.target.value)} className={inputClass} placeholder="Unity, C#, gameplay" />
        </Field>
        <Field label="Type de collaboration">
          <select
            value={collaboration}
            onChange={(event) => setCollaboration(event.target.value as OfferCollaboration)}
            className={`${selectClass} w-full`}
          >
            {COLLABORATIONS.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="Responsabilités" hint="Une responsabilité par ligne." className="sm:col-span-2">
          <textarea
            value={responsibilities}
            onChange={(event) => setResponsibilities(event.target.value)}
            className={`${inputClass} min-h-20`}
          />
        </Field>
        <Field label="Conditions" className="sm:col-span-2">
          <textarea
            value={conditions}
            onChange={(event) => setConditions(event.target.value)}
            className={`${inputClass} min-h-16`}
            placeholder="Rémunération, durée, crédits…"
          />
        </Field>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <GhostButton onClick={onClose}>Annuler</GhostButton>
          <PrimaryButton type="submit">{offer ? 'Enregistrer' : 'Publier l’offre'}</PrimaryButton>
        </div>
      </form>
    </ModalDialog>
  );
}

function ApplicationDialog({
  application,
  studio,
  actorPseudo,
  onClose,
}: {
  application: Application;
  studio: Studio;
  actorPseudo: string;
  onClose: () => void;
}) {
  const decideApplication = useStudiosStore((state) => state.decideApplication);
  const contactCandidate = useStudiosStore((state) => state.contactCandidate);
  const run = useRunStudioAction();
  const [note, setNote] = useState(application.note);
  const canDecide = can(studio, actorPseudo, 'recruitment.decide');

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={`Candidature de ${application.displayName}`}
      description={`Candidature reçue ${relativeTime(application.at)} pour le poste.`}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-3">
        <div className="rounded-xl border border-white/10 bg-black/15 p-3">
          <p className="text-[10px] text-ink-muted">@ {application.pseudo}</p>
          {application.skills.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {application.skills.map((skill) => (
                <span key={skill} className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-ink-secondary">
                  {skill}
                </span>
              ))}
            </div>
          ) : null}
          <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-ink-secondary">{application.motivation}</p>
        </div>
        <Field label="Note interne / message au candidat">
          <textarea value={note} onChange={(event) => setNote(event.target.value)} className={`${inputClass} min-h-20`} />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <GhostButton onClick={onClose}>Fermer</GhostButton>
          {canDecide ? (
            <>
              <GhostButton
                disabled={application.status === 'accepted' || application.status === 'rejected'}
                onClick={() =>
                  run(() => {
                    contactCandidate(actorPseudo, application.id, note || 'Bonjour, ton profil nous intéresse. Peux-tu nous en dire plus ?');
                    onClose();
                  }, 'Message envoyé au candidat')
                }
              >
                <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Contacter
              </GhostButton>
              <button
                type="button"
                disabled={application.status === 'rejected'}
                onClick={() =>
                  run(() => {
                    decideApplication(actorPseudo, application.id, 'rejected', note);
                    onClose();
                  }, 'Candidature refusée')
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300/25 bg-red-300/10 px-3 py-2 text-xs font-medium text-red-100 disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Refuser
              </button>
              <PrimaryButton
                disabled={application.status === 'accepted'}
                onClick={() =>
                  run(() => {
                    decideApplication(actorPseudo, application.id, 'accepted', note);
                    onClose();
                  }, 'Candidature acceptée')
                }
              >
                <UserPlus className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Accepter et recruter
              </PrimaryButton>
            </>
          ) : null}
        </div>
      </div>
    </ModalDialog>
  );
}

export function RecruitmentTab({ studio, actorPseudo }: Props) {
  const offers = useStudiosStore((state) => state.offers);
  const applications = useStudiosStore((state) => state.applications);
  const closeOffer = useStudiosStore((state) => state.closeOffer);
  const deleteOffer = useStudiosStore((state) => state.deleteOffer);
  const run = useRunStudioAction();
  const [editing, setEditing] = useState<RecruitmentOffer | null | 'new'>(null);
  const [selectedApplication, setSelectedApplication] = useState<Application | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecruitmentOffer | null>(null);

  const studioOffers = useMemo(
    () => offers.filter((offer) => offer.studioId === studio.id),
    [offers, studio.id],
  );
  const studioApplications = useMemo(
    () => applications.filter((application) => application.studioId === studio.id),
    [applications, studio.id],
  );
  const canManage = can(studio, actorPseudo, 'recruitment.manage');
  const canDecide = can(studio, actorPseudo, 'recruitment.decide');
  const newCount = studioApplications.filter((application) => application.status === 'new').length;

  return (
    <div className="space-y-5">
      <Panel className="p-4">
        <SectionHeading
          title="Offres de recrutement"
          description="Publie, modifie, ferme ou supprime les offres visibles dans le launcher."
          icon={<BriefcaseBusiness className="h-4 w-4" strokeWidth={1.8} />}
          actions={
            canManage ? (
              <PrimaryButton onClick={() => setEditing('new')}>
                <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> Nouvelle offre
              </PrimaryButton>
            ) : null
          }
        />
        {studioOffers.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-black/15 p-4 text-xs text-ink-muted">
            Aucune offre. Publie une offre pour faire connaître ton studio.
          </p>
        ) : (
          <div className="grid gap-2.5 lg:grid-cols-2">
            {studioOffers.map((offer) => (
              <div key={offer.id} className="rounded-xl border border-white/10 bg-black/15 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink-primary">{offer.title}</p>
                    <p className="mt-0.5 text-[10px] text-ink-muted">
                      {roleLabel(offer.role)} · {COLLABORATION_LABELS[offer.collaboration]} · {offer.places} place(s)
                    </p>
                  </div>
                  <Pill tone={offer.status === 'open' ? 'success' : 'neutral'}>
                    {offer.status === 'open' ? 'Ouverte' : 'Fermée'}
                  </Pill>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[11px] text-ink-secondary">{offer.description}</p>
                <p className="mt-1 text-[9px] text-ink-muted">Publiée {relativeTime(offer.createdAt)}</p>
                {canManage ? (
                  <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/8 pt-2">
                    <GhostButton onClick={() => setEditing(offer)} className="px-2 py-1 text-[10px]">
                      <Pencil className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" /> Modifier
                    </GhostButton>
                    <GhostButton
                      onClick={() => run(() => closeOffer(actorPseudo, offer.id), offer.status === 'open' ? 'Offre fermée' : 'Offre rouverte')}
                      className="px-2 py-1 text-[10px]"
                    >
                      {offer.status === 'open' ? 'Fermer' : 'Rouvrir'}
                    </GhostButton>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(offer)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2 py-1 text-[10px] text-ink-muted hover:bg-white/[0.06] hover:text-red-200"
                    >
                      <Trash2 className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" /> Supprimer
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="p-4">
        <SectionHeading
          title="Candidatures"
          description="Consulte les profils, contacte les candidats et décide des recrutements."
          icon={<UserPlus className="h-4 w-4" strokeWidth={1.8} />}
          actions={<Pill tone={newCount > 0 ? 'warning' : 'neutral'}>{studioApplications.length} candidature(s)</Pill>}
        />
        {studioApplications.length === 0 ? (
          <EmptyState
            icon={<UserPlus className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />}
            title="Aucune candidature"
            description="Les candidatures apparaîtront ici dès qu’un utilisateur postulera à une offre."
          />
        ) : (
          <div className="space-y-2">
            {studioApplications.map((application) => {
              const offer = offers.find((item) => item.id === application.offerId);
              const statusTone =
                application.status === 'accepted'
                  ? 'success'
                  : application.status === 'rejected'
                    ? 'danger'
                    : application.status === 'contacted'
                      ? 'info'
                      : 'warning';
              return (
                <div key={application.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/15 p-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-[10px] font-semibold text-ink-primary">
                    {application.displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ink-primary">
                      {application.displayName} <span className="text-ink-muted">· @{application.pseudo}</span>
                    </p>
                    <p className="truncate text-[10px] text-ink-muted">
                      {offer?.title ?? 'Offre supprimée'} · reçue {relativeTime(application.at)}
                    </p>
                  </div>
                  <Pill tone={statusTone}>
                    {application.status === 'new'
                      ? 'Nouvelle'
                      : application.status === 'contacted'
                        ? 'Contacté'
                        : application.status === 'accepted'
                          ? 'Acceptée'
                          : 'Refusée'}
                  </Pill>
                  <GhostButton onClick={() => setSelectedApplication(application)} className="px-2 py-1 text-[10px]">
                    {canDecide ? 'Examiner' : 'Voir'}
                  </GhostButton>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {editing ? (
        <OfferDialog
          studio={studio}
          actorPseudo={actorPseudo}
          offer={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}

      {selectedApplication ? (
        <ApplicationDialog
          application={selectedApplication}
          studio={studio}
          actorPseudo={actorPseudo}
          onClose={() => setSelectedApplication(null)}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            run(() => {
              deleteOffer(actorPseudo, deleteTarget.id);
              setDeleteTarget(null);
            }, 'Offre supprimée');
          }
        }}
        title="Supprimer cette offre ?"
        description="L’offre et ses candidatures seront retirées de l’aperçu local. Cette action est journalisée."
        confirmLabel="Supprimer"
        destructive
      />

      {!canManage && !canDecide ? (
        <p className="text-[10px] text-ink-muted">
          Ton rôle ne permet pas de gérer le recrutement. Demande au fondateur une permission supplémentaire.
        </p>
      ) : null}

      {studioApplications.length > 0 ? (
        <p className="text-[10px] text-ink-muted">
          Dernière candidature : {formatDate(studioApplications[0].at, true)}.
        </p>
      ) : null}
    </div>
  );
}
