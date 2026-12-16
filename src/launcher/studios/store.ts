import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  Application,
  BannerStyle,
  BugReport,
  BugSeverity,
  BugStatus,
  DecisionKind,
  DecisionRecord,
  GameFile,
  LevelConfig,
  NotificationTone,
  OfferCollaboration,
  RecruitmentOffer,
  ReleaseChannel,
  SecurityReport,
  Studio,
  StudioActivity,
  StudioChannel,
  StudioGame,
  StudioInvite,
  StudioMember,
  StudioMessage,
  StudioNotification,
  StudioPermission,
  StudioProject,
  StudioPublicationMeta,
  StudioRoleId,
  StudioTask,
  Submission,
  SubmissionFile,
  SubmissionKind,
  TaskPriority,
  TaskStatus,
} from './types';
import {
  can,
  defaultRolePermissions,
  requirePermission,
  STUDIO_ROLE_BY_ID,
} from './permissions';
import {
  allPermissions,
  BADGE_BY_ID,
  DEFAULT_LEVELS,
  buildSecurityReport,
  changelogFromSubmission,
  fileFormat,
  hashPreview,
  levelProgress,
  newBadgesFor,
  slugify,
} from './model';
import { createStudiosSeed, type StudiosSeed } from './seed';

function compareVersions(a: string, b: string) {
  const parse = (value: string) => value.split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);
  const left = parse(a);
  const right = parse(b);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export interface CreateStudioInput {
  name: string;
  tagline: string;
  description: string;
  logoInitial: string;
  color: string;
  accent: string;
  bannerStyle: BannerStyle;
}

export interface CreateGameInput {
  name: string;
  tagline: string;
  description: string;
  category: string;
  version: string;
  minSpec: string;
  recSpec: string;
  notes: string;
  logoInitial: string;
  color: string;
  accent: string;
  bannerStyle: BannerStyle;
  /** Métadonnées de l’assistant de publication (facultatives). */
  publication?: StudioPublicationMeta;
  /** Captures d’écran personnalisées (facultatives). */
  screenshots?: { label: string; url?: string }[];
}

export interface SubmitGameInput {
  studioId: string;
  gameId: string;
  actor: string;
  version: string;
  notes: string;
  features: string[];
  fixes: string[];
  technical: string[];
  files: GameFile[];
  channel?: ReleaseChannel;
  prerequisites?: string;
  platforms?: string[];
  releaseNotes?: string;
}

interface StudiosData extends StudiosSeed {
  activeStudioId: string | null;
  levels: LevelConfig;
}

export interface StudiosState extends StudiosData {
  activateDeveloper: (pseudo: string) => void;
  createStudio: (actor: string, input: CreateStudioInput) => Studio;
  setActiveStudio: (studioId: string | null) => void;
  updateStudio: (
    actor: string,
    studioId: string,
    patch: Partial<
      Pick<
        Studio,
        'name' | 'tagline' | 'description' | 'logoInitial' | 'color' | 'accent' | 'bannerStyle' | 'socials'
      >
    >,
  ) => void;
  updateRolePermissions: (
    actor: string,
    studioId: string,
    role: StudioRoleId,
    permissions: StudioPermission[],
  ) => void;
  inviteMember: (actor: string, studioId: string, pseudo: string, role: StudioRoleId) => void;
  respondInvite: (actor: string, inviteId: string, accept: boolean) => void;
  cancelInvite: (actor: string, studioId: string, inviteId: string) => void;
  removeMember: (actor: string, studioId: string, pseudo: string) => void;
  changeMemberRole: (
    actor: string,
    studioId: string,
    pseudo: string,
    role: StudioRoleId,
  ) => void;
  updateMemberProfile: (
    actor: string,
    studioId: string,
    pseudo: string,
    patch: Partial<Pick<StudioMember, 'title' | 'skills' | 'contributions'>>,
  ) => void;
  publishOffer: (
    actor: string,
    studioId: string,
    input: Omit<RecruitmentOffer, 'id' | 'studioId' | 'createdAt' | 'status'>,
  ) => void;
  updateOffer: (
    actor: string,
    offerId: string,
    patch: Partial<
      Pick<
        RecruitmentOffer,
        | 'title'
        | 'role'
        | 'places'
        | 'description'
        | 'skills'
        | 'responsibilities'
        | 'collaboration'
        | 'conditions'
      >
    >,
  ) => void;
  closeOffer: (actor: string, offerId: string) => void;
  deleteOffer: (actor: string, offerId: string) => void;
  applyToOffer: (
    pseudo: string,
    displayName: string,
    offerId: string,
    skills: string[],
    motivation: string,
  ) => void;
  decideApplication: (
    actor: string,
    applicationId: string,
    decision: 'accepted' | 'rejected',
    note: string,
  ) => void;
  contactCandidate: (actor: string, applicationId: string, body: string) => void;
  createProject: (
    actor: string,
    studioId: string,
    input: { name: string; description: string; color: string },
  ) => void;
  updateProject: (
    actor: string,
    projectId: string,
    patch: Partial<Pick<StudioProject, 'name' | 'description' | 'color'>>,
  ) => void;
  createTask: (
    actor: string,
    studioId: string,
    input: {
      projectId: string;
      title: string;
      description: string;
      priority: TaskPriority;
      dueDate: string;
      assignees: string[];
    },
  ) => void;
  updateTask: (
    actor: string,
    taskId: string,
    patch: Partial<Pick<StudioTask, 'title' | 'description' | 'priority' | 'dueDate' | 'assignees' | 'status'>>,
  ) => void;
  addTaskComment: (actor: string, taskId: string, body: string) => void;
  createChannel: (
    actor: string,
    studioId: string,
    input: { name: string; kind: StudioChannel['kind']; memberPseudos: string[]; projectId?: string },
  ) => void;
  sendMessage: (actor: string, channelId: string, body: string) => void;
  createGame: (actor: string, studioId: string, input: CreateGameInput) => StudioGame;
  updateGame: (
    actor: string,
    gameId: string,
    patch: Partial<
      Pick<
        StudioGame,
        | 'name'
        | 'tagline'
        | 'description'
        | 'category'
        | 'minSpec'
        | 'recSpec'
        | 'notes'
        | 'logoInitial'
        | 'color'
        | 'accent'
        | 'bannerStyle'
      >
    >,
  ) => void;
  submitGame: (input: SubmitGameInput) => Submission;
  startReview: (actor: string, submissionId: string) => void;
  saveSubmissionNotes: (
    actor: string,
    submissionId: string,
    patch: { internalNotes?: string; feedback?: string },
  ) => void;
  decideSubmission: (
    actor: string,
    submissionId: string,
    decision: DecisionKind,
    reason: string,
  ) => void;
  adminUpdateStudio: (
    actor: string,
    studioId: string,
    patch: Partial<Pick<Studio, 'name' | 'tagline' | 'description' | 'color' | 'accent'>>,
  ) => void;
  suspendStudio: (actor: string, studioId: string, reason: string) => void;
  reactivateStudio: (actor: string, studioId: string) => void;
  grantBadge: (actor: string, studioId: string, badgeId: string, note: string) => void;
  setLevels: (actor: string, levels: LevelConfig) => void;
  createBeta: (
    actor: string,
    gameId: string,
    input: { version: string; file: GameFile; testers: string[] },
  ) => void;
  inviteBetaTester: (actor: string, gameId: string, pseudo: string) => void;
  addBetaFeedback: (
    actor: string,
    gameId: string,
    input: { kind: 'feedback' | 'bug'; body: string; rating: number },
  ) => void;
  addBugReport: (
    actor: string,
    gameId: string,
    input: { title: string; body: string; severity: BugSeverity },
  ) => void;
  updateBug: (
    actor: string,
    bugId: string,
    patch: Partial<Pick<BugReport, 'status' | 'assignedTo' | 'severity'>>,
  ) => void;
  addBugComment: (actor: string, bugId: string, body: string) => void;
  markNotificationsRead: (actor: string, scope: { studioId?: string; admin?: boolean }) => void;
  runLocalSecurityScan: (actor: string, submissionId: string) => void;
}

let sequence = 0;
function uid(prefix: string): string {
  sequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${sequence.toString(36)}`;
}

function now(): string {
  return new Date().toISOString();
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function seedData(): StudiosData {
  return { ...createStudiosSeed(), activeStudioId: null, levels: structuredClone(DEFAULT_LEVELS) };
}

function findStudio(state: StudiosData, studioId: string): Studio {
  const studio = state.studios.find((item) => item.id === studioId);
  if (!studio) throw new Error('Studio introuvable.');
  return studio;
}

function findGame(state: StudiosData, gameId: string): StudioGame {
  const game = state.games.find((item) => item.id === gameId);
  if (!game) throw new Error('Jeu introuvable.');
  return game;
}

function findSubmission(state: StudiosData, submissionId: string): Submission {
  const submission = state.submissions.find((item) => item.id === submissionId);
  if (!submission) throw new Error('Demande introuvable.');
  return submission;
}

function isAdmin(state: StudiosData, actor: string): boolean {
  return state.adminPseudos.some((pseudo) => normalize(pseudo) === normalize(actor));
}

function requireAdmin(state: StudiosData, actor: string): void {
  if (!isAdmin(state, actor)) throw new Error('Action réservée au Super Admin.');
}

function activityEntry(
  studioId: string,
  actor: string,
  kind: string,
  label: string,
  detail?: string,
): StudioActivity {
  return { id: uid('act'), studioId, actor, kind, label, detail, at: now() };
}

function notification(
  input: Omit<StudioNotification, 'id' | 'at' | 'readBy'>,
): StudioNotification {
  return { ...input, id: uid('notif'), at: now(), readBy: [] };
}

function notifyStudio(
  state: StudiosData,
  studioId: string,
  title: string,
  body: string,
  tone: NotificationTone = 'info',
): StudioNotification {
  const studio = state.studios.find((item) => item.id === studioId);
  return notification({
    studioId,
    title,
    body: studio ? `${studio.name} · ${body}` : body,
    tone,
  });
}

function notifyAdmin(title: string, body: string, tone: NotificationTone = 'info'): StudioNotification {
  return notification({ admin: true, title, body, tone });
}

function notifyPseudo(pseudo: string, title: string, body: string, tone: NotificationTone = 'info'): StudioNotification {
  return notification({ pseudo, title, body, tone });
}

function addMemberToChannels(state: StudiosData, studioId: string, pseudo: string): StudioChannel[] {
  return state.channels.map((channel) =>
    channel.studioId === studioId && !channel.memberPseudos.some((item) => normalize(item) === normalize(pseudo))
      ? { ...channel, memberPseudos: [...channel.memberPseudos, pseudo] }
      : channel,
  );
}

function cleanList(value: string[]): string[] {
  return value.map((item) => item.trim()).filter(Boolean);
}

function uniqueByName(studios: Studio[], name: string, exceptId?: string): boolean {
  return !studios.some(
    (studio) => studio.id !== exceptId && studio.name.toLowerCase() === name.trim().toLowerCase(),
  );
}

function evaluateStudioAwards(
  state: StudiosData,
  studio: Studio,
  games: StudioGame[],
): { studio: Studio; notices: StudioNotification[] } {
  const candidates = newBadgesFor(studio, games);
  if (candidates.length === 0) return { studio, notices: [] };
  const awardedAt = now();
  const next: Studio = {
    ...studio,
    badges: [
      ...studio.badges,
      ...candidates.map((badge) => ({ badgeId: badge.id, awardedAt })),
    ],
  };
  return {
    studio: next,
    notices: candidates.map((badge) =>
      notifyStudio(state, studio.id, 'Nouveau badge', `Le studio obtient « ${badge.name} ».`, 'success'),
    ),
  };
}

const initialData = seedData();

export const useStudiosStore = create<StudiosState>()(
  persist(
    (set, get) => ({
      ...initialData,

      activateDeveloper: (pseudo) => {
        const clean = pseudo.trim();
        if (!clean) return;
        if (get().developerAccounts.some((item) => normalize(item) === normalize(clean))) return;
        set((state) => ({ developerAccounts: [...state.developerAccounts, clean] }));
      },

      createStudio: (actor, input) => {
        const state = get();
        const cleanName = input.name.trim();
        if (!state.developerAccounts.some((item) => normalize(item) === normalize(actor))) {
          throw new Error('Active d’abord ton compte développeur.');
        }
        if (cleanName.length < 2) throw new Error('Choisis un nom de studio de 2 caractères minimum.');
        if (!uniqueByName(state.studios, cleanName)) throw new Error('Ce nom de studio est déjà pris.');
        const baseSlug = slugify(cleanName) || 'studio';
        let slug = baseSlug;
        let suffix = 2;
        while (state.studios.some((studio) => studio.slug === slug)) {
          slug = `${baseSlug}-${suffix}`;
          suffix += 1;
        }
        const createdAt = now();
        const displayName = actor;
        const id = uid('studio');
        const studio: Studio = {
          id,
          slug,
          name: cleanName,
          tagline: input.tagline.trim(),
          description: input.description.trim(),
          founderPseudo: actor,
          createdAt,
          status: 'active',
          logoInitial: input.logoInitial.trim().slice(0, 3).toUpperCase() || cleanName.slice(0, 2).toUpperCase(),
          color: input.color,
          accent: input.accent,
          bannerStyle: input.bannerStyle,
          socials: { website: '', discord: '', x: '', youtube: '' },
          members: [
            {
              pseudo: actor,
              displayName,
              role: 'founder',
              title: 'Fondateur',
              skills: [],
              joinedAt: createdAt,
              contributions: 'A fondé le studio.',
            },
          ],
          rolePermissions: defaultRolePermissions(),
          xp: 0,
          badges: [],
          metrics: { monthlyScore: 0, yearlyScore: 0, growthPercent: 0, followers: 0 },
        };
        const general: StudioChannel = {
          id: uid('channel'),
          studioId: id,
          name: 'général',
          kind: 'general',
          memberPseudos: [actor],
          createdAt,
        };
        const announcements: StudioChannel = {
          ...general,
          id: uid('channel'),
          name: 'annonces',
          kind: 'announcement',
        };
        const entry = activityEntry(id, actor, 'studio', 'A créé le studio', cleanName);
        set({
          studios: [...state.studios, studio],
          channels: [...state.channels, general, announcements],
          activity: [entry, ...state.activity].slice(0, 600),
          notifications: [
            notifyAdmin('Nouveau studio', `${cleanName} a été créé par ${actor}.`, 'info'),
            ...state.notifications,
          ],
          activeStudioId: id,
        });
        return studio;
      },

      setActiveStudio: (studioId) => set({ activeStudioId: studioId }),

      updateStudio: (actor, studioId, patch) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'studio.identity');
        const name = patch.name?.trim() ?? studio.name;
        if (name.length < 2) throw new Error('Le nom du studio est trop court.');
        if (!uniqueByName(state.studios, name, studioId)) throw new Error('Ce nom de studio est déjà pris.');
        const updated: Studio = {
          ...studio,
          ...patch,
          name,
          socials: patch.socials ? { ...studio.socials, ...patch.socials } : studio.socials,
        };
        set({
          studios: state.studios.map((item) => (item.id === studioId ? updated : item)),
          activity: [
            activityEntry(studioId, actor, 'studio', 'A modifié l’identité du studio'),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      updateRolePermissions: (actor, studioId, role, permissions) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'studio.settings');
        if (role === 'founder') throw new Error('Le rôle fondateur garde toutes les permissions.');
        const allowed = new Set(allPermissions());
        const next = permissions.filter((permission) => allowed.has(permission));
        const updated: Studio = {
          ...studio,
          rolePermissions: { ...studio.rolePermissions, [role]: next },
        };
        set({
          studios: state.studios.map((item) => (item.id === studioId ? updated : item)),
          activity: [
            activityEntry(
              studioId,
              actor,
              'permissions',
              `A modifié les permissions du rôle ${STUDIO_ROLE_BY_ID[role].label}`,
            ),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      inviteMember: (actor, studioId, pseudo, role) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'members.invite');
        const clean = pseudo.trim();
        if (clean.length < 2) throw new Error('Indique un pseudo valide.');
        if (studio.members.some((member) => normalize(member.pseudo) === normalize(clean))) {
          throw new Error('Cette personne est déjà membre.');
        }
        if (
          state.invites.some(
            (invite) =>
              invite.studioId === studioId &&
              normalize(invite.pseudo) === normalize(clean) &&
              invite.status === 'pending',
          )
        ) {
          throw new Error('Une invitation est déjà en attente pour ce pseudo.');
        }
        const invite: StudioInvite = {
          id: uid('invite'),
          studioId,
          pseudo: clean,
          displayName: clean,
          role,
          invitedBy: actor,
          at: now(),
          status: 'pending',
        };
        set({
          invites: [invite, ...state.invites],
          notifications: [
            notifyPseudo(clean, 'Invitation à rejoindre un studio', `${studio.name} t’invite comme ${STUDIO_ROLE_BY_ID[role].label}.`, 'info'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studioId, actor, 'member', 'A invité un nouveau membre', clean),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      respondInvite: (actor, inviteId, accept) => {
        const state = get();
        const invite = state.invites.find((item) => item.id === inviteId);
        if (!invite) throw new Error('Invitation introuvable.');
        if (normalize(invite.pseudo) !== normalize(actor)) throw new Error('Cette invitation ne t’est pas destinée.');
        if (invite.status !== 'pending') throw new Error('Cette invitation est déjà traitée.');
        const studio = findStudio(state, invite.studioId);
        if (studio.status !== 'active') throw new Error('Ce studio est suspendu.');
        if (!accept) {
          set({
            invites: state.invites.map((item) =>
              item.id === inviteId ? { ...item, status: 'declined' } : item,
            ),
          });
          return;
        }
        if (studio.members.some((member) => normalize(member.pseudo) === normalize(actor))) {
          throw new Error('Tu es déjà membre de ce studio.');
        }
        const member: StudioMember = {
          pseudo: invite.pseudo,
          displayName: invite.displayName,
          role: invite.role,
          title: 'Nouveau membre',
          skills: [],
          joinedAt: now(),
          contributions: 'A rejoint le studio.',
        };
        const updated: Studio = { ...studio, members: [...studio.members, member] };
        set({
          studios: state.studios.map((item) => (item.id === studio.id ? updated : item)),
          invites: state.invites.map((item) =>
            item.id === inviteId ? { ...item, status: 'accepted' } : item,
          ),
          channels: addMemberToChannels(state, studio.id, member.pseudo),
          notifications: [
            notifyStudio(state, studio.id, 'Invitation acceptée', `${member.displayName} a rejoint le studio.`, 'success'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studio.id, member.pseudo, 'member', 'A rejoint le studio', STUDIO_ROLE_BY_ID[member.role].label),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      cancelInvite: (actor, studioId, inviteId) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'members.invite');
        set({
          invites: state.invites.map((invite) =>
            invite.id === inviteId && invite.studioId === studioId
              ? { ...invite, status: 'declined' }
              : invite,
          ),
        });
      },

      removeMember: (actor, studioId, pseudo) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'members.remove');
        const member = studio.members.find((item) => normalize(item.pseudo) === normalize(pseudo));
        if (!member) throw new Error('Membre introuvable.');
        if (member.role === 'founder') throw new Error('Le fondateur ne peut pas être retiré.');
        const updated: Studio = {
          ...studio,
          members: studio.members.filter((item) => item !== member),
        };
        set({
          studios: state.studios.map((item) => (item.id === studioId ? updated : item)),
          channels: state.channels.map((channel) =>
            channel.studioId === studioId
              ? { ...channel, memberPseudos: channel.memberPseudos.filter((item) => normalize(item) !== normalize(pseudo)) }
              : channel,
          ),
          notifications: [
            notifyPseudo(pseudo, 'Fin de collaboration', `Tu n’es plus membre de ${studio.name}.`, 'warning'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studioId, actor, 'member', 'A retiré un membre', member.displayName),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      changeMemberRole: (actor, studioId, pseudo, role) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'members.roles');
        const member = studio.members.find((item) => normalize(item.pseudo) === normalize(pseudo));
        if (!member) throw new Error('Membre introuvable.');
        if (member.role === 'founder') throw new Error('Le rôle du fondateur ne peut pas changer.');
        if (role === 'founder') throw new Error('Il ne peut y avoir qu’un fondateur.');
        const updated: Studio = {
          ...studio,
          members: studio.members.map((item) => (item === member ? { ...item, role } : item)),
        };
        set({
          studios: state.studios.map((item) => (item.id === studioId ? updated : item)),
          notifications: [
            notifyPseudo(pseudo, 'Ton rôle a changé', `Nouveau rôle chez ${studio.name} : ${STUDIO_ROLE_BY_ID[role].label}.`, 'info'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studioId, actor, 'role', 'A changé le rôle d’un membre', `${member.displayName} · ${STUDIO_ROLE_BY_ID[role].label}`),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      updateMemberProfile: (actor, studioId, pseudo, patch) => {
        const state = get();
        const studio = findStudio(state, studioId);
        const self = normalize(actor) === normalize(pseudo);
        if (!self) requirePermission(studio, actor, 'members.roles');
        const member = studio.members.find((item) => normalize(item.pseudo) === normalize(pseudo));
        if (!member) throw new Error('Membre introuvable.');
        const updated: Studio = {
          ...studio,
          members: studio.members.map((item) =>
            item === member
              ? {
                  ...item,
                  title: patch.title?.trim() ?? item.title,
                  skills: patch.skills ? cleanList(patch.skills) : item.skills,
                  contributions: patch.contributions?.trim() ?? item.contributions,
                }
              : item,
          ),
        };
        set({
          studios: state.studios.map((item) => (item.id === studioId ? updated : item)),
          activity: [
            activityEntry(studioId, actor, 'member', 'A mis à jour un profil membre', member.displayName),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      publishOffer: (actor, studioId, input) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'recruitment.manage');
        if (!input.title.trim()) throw new Error('Le titre de l’offre est obligatoire.');
        if (input.role === 'founder') throw new Error('Le rôle fondateur ne peut pas être proposé au recrutement.');
        if (!Number.isInteger(input.places) || input.places < 1) throw new Error('Indique au moins une place disponible.');
        const offer: RecruitmentOffer = {
          ...input,
          skills: cleanList(input.skills),
          responsibilities: cleanList(input.responsibilities),
          title: input.title.trim(),
          id: uid('offer'),
          studioId,
          status: 'open',
          createdAt: now(),
        };
        set({
          offers: [offer, ...state.offers],
          activity: [
            activityEntry(studioId, actor, 'recruitment', 'A publié une offre de recrutement', offer.title),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      updateOffer: (actor, offerId, patch) => {
        const state = get();
        const offer = state.offers.find((item) => item.id === offerId);
        if (!offer) throw new Error('Offre introuvable.');
        const studio = findStudio(state, offer.studioId);
        requirePermission(studio, actor, 'recruitment.manage');
        if (patch.role === 'founder') throw new Error('Le rôle fondateur ne peut pas être proposé au recrutement.');
        const places = patch.places ?? offer.places;
        if (!Number.isInteger(places) || places < 0) throw new Error('Le nombre de places doit être positif ou nul.');
        const updated: RecruitmentOffer = {
          ...offer,
          title: patch.title?.trim() ?? offer.title,
          role: patch.role ?? offer.role,
          places,
          description: patch.description?.trim() ?? offer.description,
          skills: patch.skills ? cleanList(patch.skills) : offer.skills,
          responsibilities: patch.responsibilities
            ? cleanList(patch.responsibilities)
            : offer.responsibilities,
          collaboration: patch.collaboration ?? offer.collaboration,
          conditions: patch.conditions?.trim() ?? offer.conditions,
          status: places === 0 ? 'closed' : offer.status,
        };
        set({
          offers: state.offers.map((item) => (item.id === offerId ? updated : item)),
          activity: [
            activityEntry(studio.id, actor, 'recruitment', 'A modifié une offre', updated.title),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      closeOffer: (actor, offerId) => {
        const state = get();
        const offer = state.offers.find((item) => item.id === offerId);
        if (!offer) throw new Error('Offre introuvable.');
        const studio = findStudio(state, offer.studioId);
        requirePermission(studio, actor, 'recruitment.manage');
        const status = offer.status === 'open' ? 'closed' : 'open';
        set({
          offers: state.offers.map((item) => (item.id === offerId ? { ...item, status } : item)),
          activity: [
            activityEntry(studio.id, actor, 'recruitment', status === 'open' ? 'A rouvert une offre' : 'A fermé une offre', offer.title),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      deleteOffer: (actor, offerId) => {
        const state = get();
        const offer = state.offers.find((item) => item.id === offerId);
        if (!offer) throw new Error('Offre introuvable.');
        const studio = findStudio(state, offer.studioId);
        requirePermission(studio, actor, 'recruitment.manage');
        set({
          offers: state.offers.filter((item) => item.id !== offerId),
          applications: state.applications.filter((item) => item.offerId !== offerId),
          activity: [
            activityEntry(studio.id, actor, 'recruitment', 'A supprimé une offre', offer.title),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      applyToOffer: (pseudo, displayName, offerId, skills, motivation) => {
        const state = get();
        const offer = state.offers.find((item) => item.id === offerId);
        if (!offer) throw new Error('Offre introuvable.');
        if (offer.status !== 'open') throw new Error('Cette offre est fermée.');
        const studio = findStudio(state, offer.studioId);
        if (studio.status !== 'active') throw new Error('Ce studio est suspendu.');
        if (studio.members.some((member) => normalize(member.pseudo) === normalize(pseudo))) {
          throw new Error('Tu es déjà membre de ce studio.');
        }
        if (
          state.applications.some(
            (application) =>
              application.offerId === offerId && normalize(application.pseudo) === normalize(pseudo),
          )
        ) {
          throw new Error('Tu as déjà envoyé une candidature pour cette offre.');
        }
        if (!motivation.trim()) throw new Error('Écris quelques lignes de motivation.');
        const application: Application = {
          id: uid('app'),
          offerId,
          studioId: studio.id,
          pseudo,
          displayName,
          skills: cleanList(skills),
          motivation: motivation.trim(),
          status: 'new',
          at: now(),
          note: '',
        };
        set({
          applications: [application, ...state.applications],
          notifications: [
            notifyStudio(state, studio.id, 'Nouvelle candidature', `${displayName} a candidaté à « ${offer.title} ».`, 'info'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studio.id, pseudo, 'recruitment', 'A envoyé une candidature', offer.title),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      decideApplication: (actor, applicationId, decision, note) => {
        const state = get();
        const application = state.applications.find((item) => item.id === applicationId);
        if (!application) throw new Error('Candidature introuvable.');
        const studio = findStudio(state, application.studioId);
        requirePermission(studio, actor, 'recruitment.decide');
        const offer = state.offers.find((item) => item.id === application.offerId);
        if (!offer) throw new Error('Offre introuvable.');
        if (application.status === 'accepted' || application.status === 'rejected') {
          throw new Error('Cette candidature a déjà une décision finale.');
        }
        if (studio.status !== 'active') throw new Error('Ce studio est suspendu.');
        if (decision === 'accepted') {
          if (offer.role === 'founder') throw new Error('Le rôle fondateur ne peut pas être attribué par recrutement.');
          if (offer.status !== 'open' || offer.places < 1) {
            throw new Error('Cette offre n’a plus de place disponible.');
          }
        }
        if (decision === 'rejected') {
          set({
            applications: state.applications.map((item) =>
              item.id === applicationId ? { ...item, status: 'rejected', note } : item,
            ),
            notifications: [
              notifyPseudo(application.pseudo, 'Candidature refusée', `${studio.name} a répondu à ta candidature.`, 'warning'),
              ...state.notifications,
            ],
            activity: [
              activityEntry(studio.id, actor, 'recruitment', 'A refusé une candidature', application.displayName),
              ...state.activity,
            ].slice(0, 600),
          });
          return;
        }
        if (studio.members.some((member) => normalize(member.pseudo) === normalize(application.pseudo))) {
          throw new Error('Cette personne est déjà membre.');
        }
        const member: StudioMember = {
          pseudo: application.pseudo,
          displayName: application.displayName,
          role: offer.role,
          title: offer.title,
          skills: application.skills,
          joinedAt: now(),
          contributions: `Recruté via l’offre « ${offer.title} ».`,
        };
        const updated: Studio = { ...studio, members: [...studio.members, member] };
        const places = Math.max(0, offer.places - 1);
        set({
          studios: state.studios.map((item) => (item.id === studio.id ? updated : item)),
          applications: state.applications.map((item) =>
            item.id === applicationId ? { ...item, status: 'accepted', note } : item,
          ),
          offers: state.offers.map((item) =>
            item.id === offer.id ? { ...item, places, status: places === 0 ? 'closed' : item.status } : item,
          ),
          channels: addMemberToChannels(state, studio.id, member.pseudo),
          notifications: [
            notifyPseudo(application.pseudo, 'Candidature acceptée', `Bienvenue dans ${studio.name} comme ${STUDIO_ROLE_BY_ID[offer.role].label}.`, 'success'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studio.id, actor, 'member', 'A recruté un membre', `${application.displayName} · ${offer.title}`),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      contactCandidate: (actor, applicationId, body) => {
        const state = get();
        const application = state.applications.find((item) => item.id === applicationId);
        if (!application) throw new Error('Candidature introuvable.');
        const studio = findStudio(state, application.studioId);
        requirePermission(studio, actor, 'recruitment.decide');
        if (!body.trim()) throw new Error('Écris un message.');
        let channel = state.channels.find(
          (item) =>
            item.studioId === studio.id &&
            item.kind === 'direct' &&
            item.memberPseudos.some((pseudo) => normalize(pseudo) === normalize(application.pseudo)) &&
            item.memberPseudos.some((pseudo) => normalize(pseudo) === normalize(actor)),
        );
        let channels = state.channels;
        if (!channel) {
          channel = {
            id: uid('channel'),
            studioId: studio.id,
            name: application.displayName,
            kind: 'direct',
            memberPseudos: [actor, application.pseudo],
            createdAt: now(),
          };
          channels = [...channels, channel];
        }
        const message: StudioMessage = {
          id: uid('msg'),
          studioId: studio.id,
          channelId: channel.id,
          author: actor,
          body: body.trim(),
          at: now(),
        };
        set({
          channels,
          messages: [...state.messages, message],
          applications: state.applications.map((item) =>
            item.id === applicationId && item.status === 'new' ? { ...item, status: 'contacted' } : item,
          ),
          notifications: [
            notifyPseudo(application.pseudo, 'Message d’un studio', `${studio.name} t’a envoyé un message au sujet de ta candidature.`, 'info'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studio.id, actor, 'recruitment', 'A contacté un candidat', application.displayName),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      createProject: (actor, studioId, input) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'projects.manage');
        if (!input.name.trim()) throw new Error('Donne un nom au projet.');
        const project: StudioProject = {
          id: uid('project'),
          studioId,
          name: input.name.trim(),
          description: input.description.trim(),
          color: input.color,
          createdAt: now(),
        };
        const channel: StudioChannel = {
          id: uid('channel'),
          studioId,
          name: slugify(project.name) || 'projet',
          kind: 'project',
          projectId: project.id,
          memberPseudos: studio.members.map((member) => member.pseudo),
          createdAt: now(),
        };
        set({
          projects: [project, ...state.projects],
          channels: [...state.channels, channel],
          activity: [
            activityEntry(studioId, actor, 'project', 'A créé un projet', project.name),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      updateProject: (actor, projectId, patch) => {
        const state = get();
        const project = state.projects.find((item) => item.id === projectId);
        if (!project) throw new Error('Projet introuvable.');
        const studio = findStudio(state, project.studioId);
        requirePermission(studio, actor, 'projects.manage');
        set({
          projects: state.projects.map((item) =>
            item.id === projectId
              ? {
                  ...item,
                  ...patch,
                  name: patch.name?.trim() || item.name,
                  description: patch.description?.trim() ?? item.description,
                }
              : item,
          ),
          activity: [
            activityEntry(studio.id, actor, 'project', 'A modifié un projet', project.name),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      createTask: (actor, studioId, input) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'tasks.manage');
        const project = state.projects.find((item) => item.id === input.projectId && item.studioId === studioId);
        if (!project) throw new Error('Projet introuvable.');
        if (!input.title.trim()) throw new Error('Donne un titre à la tâche.');
        const assignees = input.assignees.filter((pseudo) =>
          studio.members.some((member) => normalize(member.pseudo) === normalize(pseudo)),
        );
        const task: StudioTask = {
          id: uid('task'),
          studioId,
          projectId: project.id,
          title: input.title.trim(),
          description: input.description.trim(),
          priority: input.priority,
          dueDate: input.dueDate,
          assignees,
          status: 'todo',
          comments: [],
          history: [{ id: uid('th'), author: actor, label: 'A créé la tâche', at: now() }],
          createdAt: now(),
          updatedAt: now(),
        };
        set({
          tasks: [task, ...state.tasks],
          notifications: [
            notifyStudio(state, studioId, 'Nouvelle tâche', `${task.title} · ${project.name}`, 'info'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studioId, actor, 'task', 'A créé une tâche', task.title),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      updateTask: (actor, taskId, patch) => {
        const state = get();
        const task = state.tasks.find((item) => item.id === taskId);
        if (!task) throw new Error('Tâche introuvable.');
        const studio = findStudio(state, task.studioId);
        requirePermission(studio, actor, 'tasks.manage');
        const assignees = patch.assignees
          ? patch.assignees.filter((pseudo) =>
              studio.members.some((member) => normalize(member.pseudo) === normalize(pseudo)),
            )
          : task.assignees;
        const history = [...task.history];
        if (patch.status && patch.status !== task.status) {
          history.unshift({
            id: uid('th'),
            author: actor,
            label: `Statut changé : ${patch.status}`,
            at: now(),
          });
        }
        if (patch.assignees) {
          history.unshift({
            id: uid('th'),
            author: actor,
            label: assignees.length > 0 ? `Assignée à ${assignees.join(', ')}` : 'Plus personne assigné',
            at: now(),
          });
        }
        const updated: StudioTask = {
          ...task,
          ...patch,
          title: patch.title?.trim() || task.title,
          description: patch.description?.trim() ?? task.description,
          assignees,
          history: history.slice(0, 40),
          updatedAt: now(),
        };
        set({
          tasks: state.tasks.map((item) => (item.id === taskId ? updated : item)),
          activity: [
            activityEntry(studio.id, actor, 'task', 'A modifié une tâche', updated.title),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      addTaskComment: (actor, taskId, body) => {
        const state = get();
        const task = state.tasks.find((item) => item.id === taskId);
        if (!task) throw new Error('Tâche introuvable.');
        const studio = findStudio(state, task.studioId);
        requirePermission(studio, actor, 'tasks.manage');
        if (!body.trim()) throw new Error('Écris un commentaire.');
        set({
          tasks: state.tasks.map((item) =>
            item.id === taskId
              ? {
                  ...item,
                  comments: [...item.comments, { id: uid('tc'), author: actor, body: body.trim(), at: now() }],
                  updatedAt: now(),
                }
              : item,
          ),
        });
      },

      createChannel: (actor, studioId, input) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'messages.manage');
        const name = input.name.trim();
        if (!name) throw new Error('Donne un nom au salon.');
        const members = input.memberPseudos.filter((pseudo) =>
          studio.members.some((member) => normalize(member.pseudo) === normalize(pseudo)),
        );
        const channel: StudioChannel = {
          id: uid('channel'),
          studioId,
          name,
          kind: input.kind,
          projectId: input.projectId,
          memberPseudos: members.length > 0 ? members : [actor],
          createdAt: now(),
        };
        set({
          channels: [...state.channels, channel],
          activity: [
            activityEntry(studioId, actor, 'message', 'A créé un salon', name),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      sendMessage: (actor, channelId, body) => {
        const state = get();
        const channel = state.channels.find((item) => item.id === channelId);
        if (!channel) throw new Error('Salon introuvable.');
        const studio = findStudio(state, channel.studioId);
        if (!channel.memberPseudos.some((pseudo) => normalize(pseudo) === normalize(actor))) {
          throw new Error('Tu n’as pas accès à ce salon.');
        }
        if (channel.kind === 'announcement') requirePermission(studio, actor, 'messages.manage');
        else requirePermission(studio, actor, 'messages.post');
        if (!body.trim()) return;
        set({
          messages: [
            ...state.messages,
            {
              id: uid('msg'),
              studioId: studio.id,
              channelId,
              author: actor,
              body: body.trim(),
              at: now(),
            },
          ].slice(-500),
        });
      },

      createGame: (actor, studioId, input) => {
        const state = get();
        const studio = findStudio(state, studioId);
        requirePermission(studio, actor, 'games.create');
        if (!input.name.trim()) throw new Error('Donne un nom au jeu.');
        const baseSlug = slugify(input.name) || 'jeu';
        let slug = baseSlug;
        let suffix = 2;
        while (state.games.some((game) => game.slug === slug)) {
          slug = `${baseSlug}-${suffix}`;
          suffix += 1;
        }
        const game: StudioGame = {
          id: uid('game'),
          studioId,
          name: input.name.trim(),
          slug,
          tagline: input.tagline.trim(),
          description: input.description.trim(),
          category: input.category,
          logoInitial: input.logoInitial.trim().slice(0, 3).toUpperCase() || input.name.slice(0, 2).toUpperCase(),
          color: input.color,
          accent: input.accent,
          bannerStyle: input.bannerStyle,
          screenshots:
            input.screenshots && input.screenshots.length > 0
              ? input.screenshots.slice(0, 8).map((shot, index) => ({
                  id: uid('ss'),
                  label: shot.label.trim() || `Aperçu ${index + 1}`,
                  from: input.color,
                  to: input.accent,
                  ...(shot.url ? { url: shot.url } : {}),
                }))
              : [
                  { id: uid('ss'), label: 'Aperçu 1', from: input.color, to: input.accent },
                  { id: uid('ss'), label: 'Aperçu 2', from: input.accent, to: input.color },
                ],
          version: input.version.trim() || '0.1.0',
          minSpec: input.minSpec.trim(),
          recSpec: input.recSpec.trim(),
          notes: input.notes.trim(),
          status: 'draft',
          createdAt: now(),
          updatedAt: now(),
          downloads: 0,
          players: 0,
          activePlayers: 0,
          launches: 0,
          playtimeHours: 0,
          rating: 0,
          ratingCount: 0,
          daily: [],
          versions: [],
          changelogs: [],
          beta: null,
          ...(input.publication ? { publication: { ...input.publication } } : {}),
        };
        set({
          games: [game, ...state.games],
          activity: [
            activityEntry(studioId, actor, 'game', 'A créé une fiche de jeu', game.name),
            ...state.activity,
          ].slice(0, 600),
        });
        return game;
      },

      updateGame: (actor, gameId, patch) => {
        const state = get();
        const game = findGame(state, gameId);
        const studio = findStudio(state, game.studioId);
        requirePermission(studio, actor, 'games.edit');
        const updated: StudioGame = {
          ...game,
          name: patch.name?.trim() || game.name,
          tagline: patch.tagline?.trim() ?? game.tagline,
          description: patch.description?.trim() ?? game.description,
          category: patch.category ?? game.category,
          minSpec: patch.minSpec?.trim() ?? game.minSpec,
          recSpec: patch.recSpec?.trim() ?? game.recSpec,
          notes: patch.notes?.trim() ?? game.notes,
          logoInitial: patch.logoInitial?.trim().slice(0, 3).toUpperCase() || game.logoInitial,
          color: patch.color ?? game.color,
          accent: patch.accent ?? game.accent,
          bannerStyle: patch.bannerStyle ?? game.bannerStyle,
          updatedAt: now(),
        };
        set({
          games: state.games.map((item) => (item.id === gameId ? updated : item)),
          activity: [
            activityEntry(studio.id, actor, 'game', 'A modifié une fiche de jeu', updated.name),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      submitGame: (input) => {
        const state = get();
        const studio = findStudio(state, input.studioId);
        requirePermission(studio, input.actor, 'games.submit');
        const game = findGame(state, input.gameId);
        if (game.studioId !== studio.id) throw new Error('Ce jeu n’appartient pas à ce studio.');
        if (studio.status !== 'active') throw new Error('Ce studio est suspendu.');
        const isPublished = game.status === 'published';
        const kind: SubmissionKind = isPublished ? 'update' : 'first-release';
        if (
          state.submissions.some(
            (submission) =>
              submission.gameId === game.id &&
              (submission.status === 'pending' || submission.status === 'reviewing'),
          )
        ) {
          throw new Error('Une demande est déjà en attente pour ce jeu.');
        }
        const version = input.version.trim();
        if (!version) throw new Error('Indique le numéro de version.');
        if (!/^\d+(\.\d+){0,3}([-+][0-9A-Za-z.-]+)?$/.test(version)) {
          throw new Error('Numéro de version invalide. Utilise par exemple 1.4.0.');
        }
        if (kind === 'update' && compareVersions(version, game.version) <= 0) {
          throw new Error('La nouvelle version doit être supérieure à la version publiée.');
        }
        if (input.files.length === 0) throw new Error('Joins au moins un fichier de build.');
        const files: SubmissionFile[] = input.files.map((file) => ({
          ...file,
          format: file.format || fileFormat(file.name),
          sha256: file.sha256 || hashPreview(file.name + file.sizeBytes),
          integrity: 'ok',
        }));
        const submission: Submission = {
          id: uid('sub'),
          studioId: studio.id,
          gameId: game.id,
          kind,
          version,
          title: `${game.name} ${version}`,
          submittedBy: input.actor,
          submittedAt: now(),
          status: 'pending',
          notes: input.notes.trim(),
          features: cleanList(input.features),
          fixes: cleanList(input.fixes),
          technical: cleanList(input.technical),
          channel: input.channel ?? 'stable',
          prerequisites: input.prerequisites?.trim() ?? '',
          platforms: cleanList(input.platforms ?? []),
          releaseNotes: input.releaseNotes?.trim() ?? '',
          files,
          security: buildSecurityReport(files),
          internalNotes: '',
          feedback: '',
        };
        const games = state.games.map((item) =>
          item.id === game.id && kind === 'first-release'
            ? { ...item, status: 'in-review' as const, updatedAt: now() }
            : item,
        );
        set({
          submissions: [submission, ...state.submissions],
          games,
          notifications: [
            notifyAdmin(
              'Nouvelle demande de publication',
              `${studio.name} a soumis ${submission.title} (${kind === 'update' ? 'mise à jour' : 'première publication'}).`,
              'warning',
            ),
            notifyStudio(
              state,
              studio.id,
              'Demande envoyée',
              `${submission.title} attend la validation du Super Admin. La version publiée reste disponible.`,
              'info',
            ),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studio.id, input.actor, 'submission', kind === 'update' ? 'A soumis une mise à jour' : 'A soumis un jeu', submission.title),
            ...state.activity,
          ].slice(0, 600),
        });
        return submission;
      },

      startReview: (actor, submissionId) => {
        const state = get();
        requireAdmin(state, actor);
        const submission = findSubmission(state, submissionId);
        if (submission.status !== 'pending' && submission.status !== 'reviewing') {
          throw new Error('Cette demande est déjà traitée.');
        }
        set({
          submissions: state.submissions.map((item) =>
            item.id === submissionId ? { ...item, status: 'reviewing' } : item,
          ),
          notifications: [
            notifyStudio(state, submission.studioId, 'Demande en cours d’examen', `${submission.title} est en cours d’examen.`, 'info'),
            ...state.notifications,
          ],
        });
      },

      saveSubmissionNotes: (actor, submissionId, patch) => {
        const state = get();
        requireAdmin(state, actor);
        findSubmission(state, submissionId);
        set({
          submissions: state.submissions.map((item) =>
            item.id === submissionId
              ? {
                  ...item,
                  internalNotes: patch.internalNotes?.trim() ?? item.internalNotes,
                  feedback: patch.feedback?.trim() ?? item.feedback,
                }
              : item,
          ),
        });
      },

      runLocalSecurityScan: (actor, submissionId) => {
        const state = get();
        requireAdmin(state, actor);
        const submission = findSubmission(state, submissionId);
        const report: SecurityReport = buildSecurityReport(submission.files);
        set({
          submissions: state.submissions.map((item) =>
            item.id === submissionId ? { ...item, security: report } : item,
          ),
        });
      },

      decideSubmission: (actor, submissionId, decision, reason) => {
        const state = get();
        requireAdmin(state, actor);
        const submission = findSubmission(state, submissionId);
        if (submission.status === 'accepted' || submission.status === 'rejected') {
          throw new Error('Cette demande a déjà une décision finale.');
        }
        if (decision !== 'accepted' && !reason.trim()) {
          throw new Error('Indique un motif pour le refus ou les modifications demandées.');
        }
        const game = findGame(state, submission.gameId);
        const studio = findStudio(state, submission.studioId);
        if (decision === 'accepted') {
          if (studio.status !== 'active') throw new Error('Le studio est suspendu. Réactive-le avant de publier.');
          if (submission.kind === 'update' && compareVersions(submission.version, game.version) <= 0) {
            throw new Error('La version soumise n’est plus supérieure à la version publiée.');
          }
          if (submission.kind === 'first-release' && game.status === 'published') {
            throw new Error('Ce jeu est déjà publié. Soumets une mise à jour.');
          }
        }
        const decidedAt = now();
        const nextSubmission: Submission = {
          ...submission,
          status: decision === 'accepted' ? 'accepted' : decision === 'rejected' ? 'rejected' : 'changes-requested',
          decidedAt,
          decidedBy: actor,
          decisionReason: reason.trim(),
          feedback: submission.feedback || reason.trim(),
        };
        const record: DecisionRecord = {
          id: uid('decision'),
          submissionId,
          studioId: studio.id,
          studioName: studio.name,
          gameId: game.id,
          gameName: game.name,
          version: submission.version,
          kind: submission.kind,
          admin: actor,
          decision,
          reason: reason.trim(),
          at: decidedAt,
          securityVerdict: submission.security.verdict,
          comments: submission.internalNotes,
        };

        if (decision !== 'accepted') {
          const gameStatus =
            submission.kind === 'first-release'
              ? decision === 'rejected'
                ? ('rejected' as const)
                : ('changes-requested' as const)
              : ('published' as const);
          const games = state.games.map((item) =>
            item.id === game.id ? { ...item, status: gameStatus, updatedAt: decidedAt } : item,
          );
          set({
            submissions: state.submissions.map((item) => (item.id === submissionId ? nextSubmission : item)),
            decisions: [record, ...state.decisions],
            games,
            notifications: [
              notifyStudio(
                state,
                studio.id,
                decision === 'rejected' ? 'Demande refusée' : 'Modifications demandées',
                `${submission.title} · ${reason.trim()}`,
                decision === 'rejected' ? 'error' : 'warning',
              ),
              ...state.notifications,
            ],
            activity: [
              activityEntry(studio.id, actor, 'decision', decision === 'rejected' ? 'Demande refusée' : 'Modifications demandées', submission.title),
              ...state.activity,
            ].slice(0, 600),
          });
          return;
        }

        const andDate = decidedAt;
        const files: GameFile[] = submission.files.map(({ name, sizeBytes, format, sha256 }) => ({
          name,
          sizeBytes,
          format,
          sha256,
        }));
        const previousVersions = game.versions.map((version) =>
          version.status === 'published' ? { ...version, status: 'superseded' as const } : version,
        );
        const versionEntry = {
          version: submission.version,
          notes: submission.notes || submission.releaseNotes || '',
          createdAt: andDate,
          submittedBy: submission.submittedBy,
          status: 'published' as const,
          files,
          channel: submission.channel ?? ('stable' as const),
          prerequisites: submission.prerequisites ?? '',
          platforms: submission.platforms ?? [],
        };
        const changelog = changelogFromSubmission(
          submission.version,
          submission.features,
          submission.fixes,
          submission.technical,
        );
        const publishedGame: StudioGame = {
          ...game,
          status: 'published',
          version: submission.version,
          updatedAt: andDate,
          versions: [...previousVersions, versionEntry],
          changelogs: [changelog, ...game.changelogs],
        };
        const games = state.games.map((item) => (item.id === game.id ? publishedGame : item));
        const xpGain = submission.kind === 'first-release' ? 320 : 140;
        const beforeLevel = levelProgress(studio.xp, state.levels);
        const earnedStudio: Studio = {
          ...studio,
          xp: studio.xp + xpGain,
          metrics: {
            ...studio.metrics,
            monthlyScore: studio.metrics.monthlyScore + xpGain,
            yearlyScore: studio.metrics.yearlyScore + xpGain,
          },
        };
        const evaluated = evaluateStudioAwards(state, earnedStudio, games);
        const finalStudio = evaluated.studio;
        const afterLevel = levelProgress(finalStudio.xp, state.levels);
        const extraNotifications: StudioNotification[] = [...evaluated.notices];
        if (afterLevel.level > beforeLevel.level) {
          extraNotifications.push(
            notifyStudio(
              state,
              studio.id,
              'Nouveau niveau de studio',
              `Le studio passe au niveau ${afterLevel.level} · ${afterLevel.name}.`,
              'success',
            ),
          );
        }
        set({
          submissions: state.submissions.map((item) => (item.id === submissionId ? nextSubmission : item)),
          decisions: [record, ...state.decisions],
          games,
          studios: state.studios.map((item) => (item.id === studio.id ? finalStudio : item)),
          notifications: [
            ...extraNotifications,
            notifyStudio(
              state,
              studio.id,
              submission.kind === 'update' ? 'Mise à jour publiée' : 'Jeu publié',
              `${submission.title} est validé et disponible. +${xpGain} XP.`,
              'success',
            ),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studio.id, actor, 'decision', 'Publication acceptée', submission.title),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      adminUpdateStudio: (actor, studioId, patch) => {
        const state = get();
        requireAdmin(state, actor);
        const studio = findStudio(state, studioId);
        if (patch.name !== undefined) {
          if (patch.name.trim().length < 2) throw new Error('Le nom est trop court.');
          if (!uniqueByName(state.studios, patch.name, studioId)) throw new Error('Ce nom est déjà pris.');
        }
        const updated: Studio = {
          ...studio,
          ...patch,
          name: patch.name?.trim() ?? studio.name,
          tagline: patch.tagline?.trim() ?? studio.tagline,
          description: patch.description?.trim() ?? studio.description,
        };
        set({
          studios: state.studios.map((item) => (item.id === studioId ? updated : item)),
          activity: [
            activityEntry(studioId, actor, 'admin', 'Le Super Admin a modifié la fiche du studio'),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      suspendStudio: (actor, studioId, reason) => {
        const state = get();
        requireAdmin(state, actor);
        const studio = findStudio(state, studioId);
        if (!reason.trim()) throw new Error('Indique un motif de suspension.');
        const updated: Studio = { ...studio, status: 'suspended', suspensionReason: reason.trim() };
        set({
          studios: state.studios.map((item) => (item.id === studioId ? updated : item)),
          games: state.games.map((game) =>
            game.studioId === studioId && game.status === 'published'
              ? { ...game, status: 'suspended' }
              : game,
          ),
          notifications: [
            notifyStudio(state, studioId, 'Studio suspendu', reason.trim(), 'error'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studioId, actor, 'admin', 'Le Super Admin a suspendu le studio', reason.trim()),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      reactivateStudio: (actor, studioId) => {
        const state = get();
        requireAdmin(state, actor);
        const studio = findStudio(state, studioId);
        const updated: Studio = { ...studio, status: 'active', suspensionReason: undefined };
        set({
          studios: state.studios.map((item) => (item.id === studioId ? updated : item)),
          games: state.games.map((game) =>
            game.studioId === studioId && game.status === 'suspended'
              ? { ...game, status: 'published' }
              : game,
          ),
          notifications: [
            notifyStudio(state, studioId, 'Studio réactivé', 'Le studio peut de nouveau publier et recruter.', 'success'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studioId, actor, 'admin', 'Le Super Admin a réactivé le studio'),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      grantBadge: (actor, studioId, badgeId, note) => {
        const state = get();
        requireAdmin(state, actor);
        const studio = findStudio(state, studioId);
        const badge = BADGE_BY_ID[badgeId];
        if (!badge) throw new Error('Badge introuvable.');
        if (studio.badges.some((item) => item.badgeId === badgeId)) {
          throw new Error('Ce studio possède déjà ce badge.');
        }
        const updated: Studio = {
          ...studio,
          badges: [...studio.badges, { badgeId, awardedAt: now(), note: note.trim() || undefined }],
        };
        set({
          studios: state.studios.map((item) => (item.id === studioId ? updated : item)),
          notifications: [
            notifyStudio(state, studioId, 'Récompense obtenue', `Le Super Admin attribue « ${badge.name} ».`, 'success'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studioId, actor, 'admin', 'A attribué une récompense', badge.name),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      setLevels: (actor, levels) => {
        const state = get();
        requireAdmin(state, actor);
        if (levels.names.length !== 6 || levels.thresholds.length !== 6) {
          throw new Error('Il faut exactement six niveaux.');
        }
        if (levels.thresholds[0] !== 0) throw new Error('Le premier seuil doit être 0.');
        for (let i = 1; i < levels.thresholds.length; i += 1) {
          if (levels.thresholds[i] <= levels.thresholds[i - 1]) {
            throw new Error('Les seuils doivent être croissants.');
          }
        }
        if (levels.names.some((name) => !name.trim())) throw new Error('Chaque niveau doit avoir un nom.');
        set({ levels: { names: levels.names.map((name) => name.trim()), thresholds: levels.thresholds } });
      },

      createBeta: (actor, gameId, input) => {
        const state = get();
        const game = findGame(state, gameId);
        const studio = findStudio(state, game.studioId);
        requirePermission(studio, actor, 'beta.manage');
        if (!input.version.trim()) throw new Error('Indique la version de la bêta.');
        if (!input.file.name.trim()) throw new Error('Indique le fichier du build de test.');
        const testers = input.testers
          .map((pseudo) => pseudo.trim())
          .filter(Boolean)
          .filter((pseudo, index, list) => list.findIndex((item) => normalize(item) === normalize(pseudo)) === index)
          .map((pseudo) => ({ pseudo, invitedAt: now(), invitedBy: actor }));
        const beta = {
          version: input.version.trim(),
          createdAt: now(),
          inviteOnly: true,
          build: {
            ...input.file,
            format: input.file.format || fileFormat(input.file.name),
            sha256: input.file.sha256 || hashPreview(input.file.name + input.file.sizeBytes),
          },
          testers,
          feedback: [],
          stats: { sessions: 0, averageMinutes: 0, crashRate: 0, bugsReported: 0 },
        };
        set({
          games: state.games.map((item) => (item.id === gameId ? { ...item, beta } : item)),
          notifications: [
            ...testers.map((tester) =>
              notifyPseudo(tester.pseudo, 'Invitation à une bêta privée', `${studio.name} t’invite à tester ${game.name} ${beta.version}.`, 'info'),
            ),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studio.id, actor, 'beta', 'A créé une version bêta', `${game.name} ${beta.version}`),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      inviteBetaTester: (actor, gameId, pseudo) => {
        const state = get();
        const game = findGame(state, gameId);
        const studio = findStudio(state, game.studioId);
        requirePermission(studio, actor, 'beta.manage');
        if (!game.beta) throw new Error('Ce jeu n’a pas de programme bêta.');
        const clean = pseudo.trim();
        if (clean.length < 2) throw new Error('Indique un pseudo.');
        if (game.beta.testers.some((tester) => normalize(tester.pseudo) === normalize(clean))) {
          throw new Error('Ce testeur est déjà invité.');
        }
        const beta = {
          ...game.beta,
          testers: [...game.beta.testers, { pseudo: clean, invitedAt: now(), invitedBy: actor }],
        };
        set({
          games: state.games.map((item) => (item.id === gameId ? { ...item, beta } : item)),
          notifications: [
            notifyPseudo(clean, 'Invitation à une bêta privée', `${studio.name} t’invite à tester ${game.name} ${beta.version}.`, 'info'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studio.id, actor, 'beta', 'A invité un testeur', `${clean} · ${game.name}`),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      addBetaFeedback: (actor, gameId, input) => {
        const state = get();
        const game = findGame(state, gameId);
        const studio = findStudio(state, game.studioId);
        if (!game.beta) throw new Error('Ce jeu n’a pas de programme bêta.');
        const tester = game.beta.testers.some((item) => normalize(item.pseudo) === normalize(actor));
        if (!tester) requirePermission(studio, actor, 'beta.manage');
        const body = input.body.trim();
        if (!body) throw new Error('Écris ton retour.');
        const feedback = {
          id: uid('beta-fb'),
          pseudo: actor,
          kind: input.kind,
          body,
          rating: Math.max(1, Math.min(5, Math.round(input.rating))),
          at: now(),
        };
        const beta = {
          ...game.beta,
          feedback: [feedback, ...game.beta.feedback],
          stats: {
            ...game.beta.stats,
            sessions: game.beta.stats.sessions + 1,
            bugsReported: game.beta.stats.bugsReported + (input.kind === 'bug' ? 1 : 0),
          },
        };
        const bug: BugReport | null =
          input.kind === 'bug'
            ? {
                id: uid('bug'),
                gameId,
                studioId: studio.id,
                title: body.slice(0, 80),
                body,
                severity: 'medium',
                status: 'open',
                reporter: actor,
                assignedTo: null,
                createdAt: now(),
                updatedAt: now(),
                comments: [],
              }
            : null;
        set({
          games: state.games.map((item) => (item.id === gameId ? { ...item, beta } : item)),
          bugReports: bug ? [bug, ...state.bugReports] : state.bugReports,
          notifications: [
            notifyStudio(state, studio.id, 'Retour de test bêta', `${actor} · ${game.name} ${game.beta.version}`, 'info'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studio.id, actor, 'beta', 'A envoyé un retour de bêta', game.name),
            ...state.activity,
          ].slice(0, 600),
        });
        return bug;
      },

      addBugReport: (actor, gameId, input) => {
        const state = get();
        const game = findGame(state, gameId);
        const studio = findStudio(state, game.studioId);
        if (game.status !== 'published') throw new Error('Les signalements sont ouverts sur les jeux publiés.');
        if (!input.title.trim() || !input.body.trim()) throw new Error('Décris le problème.');
        const bug: BugReport = {
          id: uid('bug'),
          gameId,
          studioId: studio.id,
          title: input.title.trim(),
          body: input.body.trim(),
          severity: input.severity,
          status: 'open',
          reporter: actor,
          assignedTo: null,
          createdAt: now(),
          updatedAt: now(),
          comments: [],
        };
        set({
          bugReports: [bug, ...state.bugReports],
          notifications: [
            notifyStudio(state, studio.id, 'Nouveau rapport de bug', `${game.name} · ${bug.title}`, 'warning'),
            ...state.notifications,
          ],
          activity: [
            activityEntry(studio.id, actor, 'bug', 'A signalé un bug', `${game.name} · ${bug.title}`),
            ...state.activity,
          ].slice(0, 600),
        });
        return bug;
      },

      updateBug: (actor, bugId, patch) => {
        const state = get();
        const bug = state.bugReports.find((item) => item.id === bugId);
        if (!bug) throw new Error('Signalement introuvable.');
        const studio = findStudio(state, bug.studioId);
        requirePermission(studio, actor, 'bugs.manage');
        if (
          patch.assignedTo &&
          !studio.members.some((member) => normalize(member.pseudo) === normalize(patch.assignedTo ?? ''))
        ) {
          throw new Error('Ce membre n’appartient pas au studio.');
        }
        const updated: BugReport = {
          ...bug,
          ...patch,
          assignedTo: patch.assignedTo === undefined ? bug.assignedTo : patch.assignedTo,
          updatedAt: now(),
        };
        set({
          bugReports: state.bugReports.map((item) => (item.id === bugId ? updated : item)),
          activity: [
            activityEntry(studio.id, actor, 'bug', 'A mis à jour un signalement', `${bug.title} · ${patch.status ?? 'modifié'}`),
            ...state.activity,
          ].slice(0, 600),
        });
      },

      addBugComment: (actor, bugId, body) => {
        const state = get();
        const bug = state.bugReports.find((item) => item.id === bugId);
        if (!bug) throw new Error('Signalement introuvable.');
        const studio = findStudio(state, bug.studioId);
        const allowed =
          normalize(bug.reporter) === normalize(actor) || can(studio, actor, 'bugs.manage');
        if (!allowed) throw new Error('Tu ne peux pas commenter ce signalement.');
        if (!body.trim()) throw new Error('Écris un commentaire.');
        set({
          bugReports: state.bugReports.map((item) =>
            item.id === bugId
              ? {
                  ...item,
                  comments: [...item.comments, { id: uid('bugc'), author: actor, body: body.trim(), at: now() }],
                  updatedAt: now(),
                }
              : item,
          ),
        });
      },

      markNotificationsRead: (actor, scope) => {
        set((state) => ({
          notifications: state.notifications.map((item) => {
            const inScope =
              (scope.studioId !== undefined && item.studioId === scope.studioId) ||
              (scope.admin === true && item.admin === true) ||
              (scope.studioId === undefined && scope.admin === undefined && item.pseudo === actor);
            if (!inScope) return item;
            if (item.readBy.some((pseudo) => normalize(pseudo) === normalize(actor))) return item;
            return { ...item, readBy: [...item.readBy, actor] };
          }),
        }));
      },
    }),
    {
      name: 'gl.launcher.studios.v1',
      version: 1,
      partialize: (state) => ({
        studios: state.studios,
        games: state.games,
        submissions: state.submissions,
        decisions: state.decisions,
        offers: state.offers,
        applications: state.applications,
        projects: state.projects,
        tasks: state.tasks,
        channels: state.channels,
        messages: state.messages,
        activity: state.activity,
        bugReports: state.bugReports,
        notifications: state.notifications,
        invites: state.invites,
        developerAccounts: state.developerAccounts,
        adminPseudos: state.adminPseudos,
        activeStudioId: state.activeStudioId,
        levels: state.levels,
      }),
      migrate: (persisted) => persisted as StudiosData,
      merge: (persisted, current) => {
        const raw = persisted as Partial<StudiosData> | undefined;
        if (!raw || typeof raw !== 'object') return current;
        const merged: StudiosState = { ...current };
        const arrayKeys = [
          'studios',
          'games',
          'submissions',
          'decisions',
          'offers',
          'applications',
          'projects',
          'tasks',
          'channels',
          'messages',
          'activity',
          'bugReports',
          'notifications',
          'invites',
          'developerAccounts',
          'adminPseudos',
        ] as const;
        for (const key of arrayKeys) {
          const value = (raw as Record<string, unknown>)[key];
          if (Array.isArray(value)) {
            (merged as unknown as Record<string, unknown>)[key] = value;
          }
        }
        if (raw.levels && typeof raw.levels === 'object') merged.levels = raw.levels;
        merged.activeStudioId =
          typeof raw.activeStudioId === 'string' ? raw.activeStudioId : null;
        return merged;
      },
    },
  ),
);

/* ------------------------------------------------------------------ */
/* Sélecteurs partagés par les pages                                   */
/* ------------------------------------------------------------------ */

export function gamesForStudio(state: StudiosData, studioId: string): StudioGame[] {
  return state.games.filter((game) => game.studioId === studioId);
}

export function submissionsForStudio(state: StudiosData, studioId: string): Submission[] {
  return state.submissions.filter((submission) => submission.studioId === studioId);
}

export function studioForActor(state: StudiosData, actor: string): Studio | undefined {
  return state.studios.find((studio) =>
    studio.members.some((member) => member.pseudo.toLowerCase() === actor.trim().toLowerCase()),
  );
}

export function studiosForActor(state: StudiosData, actor: string): Studio[] {
  return state.studios.filter((studio) =>
    studio.members.some((member) => member.pseudo.toLowerCase() === actor.trim().toLowerCase()),
  );
}

export function unreadCount(
  state: StudiosData,
  actor: string,
  scope: { studioId?: string; admin?: boolean },
): number {
  return state.notifications.filter((item) => {
    if (scope.studioId !== undefined && item.studioId !== scope.studioId) return false;
    if (scope.admin === true && item.admin !== true) return false;
    return !item.readBy.some((pseudo) => pseudo.toLowerCase() === actor.trim().toLowerCase());
  }).length;
}

export function isSuperAdmin(state: StudiosData, actor: string): boolean {
  return state.adminPseudos.some((pseudo) => pseudo.toLowerCase() === actor.trim().toLowerCase());
}

export function offersForStudio(state: StudiosData, studioId: string): RecruitmentOffer[] {
  return state.offers.filter((offer) => offer.studioId === studioId);
}

export function tasksForProject(state: StudiosData, projectId: string): StudioTask[] {
  return state.tasks.filter((task) => task.projectId === projectId);
}

export function messagesForChannel(state: StudiosData, channelId: string): StudioMessage[] {
  return state.messages
    .filter((message) => message.channelId === channelId)
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}
