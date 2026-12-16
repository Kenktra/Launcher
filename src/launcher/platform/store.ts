import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useLauncherStore } from '../store';
import { useStudiosStore } from '../studios/store';
import { can } from '../studios/permissions';
import { isLocalSuperAdmin } from '../localAdmin';
import type { DlcModerationDecision, DlcContent, DlcInput, DlcInstallation, DlcStatus } from './dlc';
import {
  DLC_STATUS_LABELS,
  canEditDlc,
  canSubmitDlc,
  checkDlcCompatibility,
  normalizeDlcInput,
  validateDlcInput,
} from './dlc';
import type {
  GameEvent,
  GameEventInput,
  GameEventType,
} from './analytics';
import { MAX_EVENT_LOG, normalizeGameEvent } from './analytics';
import type { PublishDraft } from './types';
import { anonymousRef, compareSemver } from './utils';

const STORAGE_KEY = 'gl.launcher.platform.v1';

let counter = 0;
function uid(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

function currentActorRef(): string {
  try {
    const launcher = useLauncherStore.getState();
    return anonymousRef(launcher.profile?.pseudo || launcher.deviceId || 'local-device');
  } catch {
    return anonymousRef('local-device');
  }
}

/** Un modérateur est soit un Super Admin local, soit un pseudo admin des studios. */
export function isPlatformModerator(actor: string): boolean {
  const clean = actor.trim();
  if (!clean) return false;
  try {
    const admins = useStudiosStore.getState().adminPseudos ?? [];
    if (admins.some((pseudo) => pseudo.trim().toLowerCase() === clean.toLowerCase())) return true;
    const profile = useLauncherStore.getState().profile;
    if (profile && profile.pseudo.trim().toLowerCase() === clean.toLowerCase() && isLocalSuperAdmin(profile)) {
      return true;
    }
  } catch {
    // Stores indisponibles : pas de droit de modération.
  }
  return false;
}

export interface PublishDraftMap {
  [actor: string]: PublishDraft;
}

export interface RecordResult {
  recorded: boolean;
  id?: string;
  reason?: string;
}

interface PlatformData {
  events: GameEvent[];
  dlcs: DlcContent[];
  installations: DlcInstallation[];
  publishDrafts: PublishDraftMap;
}

export interface PlatformState extends PlatformData {
  /* Statistiques */
  recordEvent: (input: GameEventInput) => RecordResult;
  recordDownloadStarted: (
    gameId: string,
    options?: { actorRef?: string; at?: number; downloadId?: string },
  ) => string;
  recordDownloadCompleted: (
    gameId: string,
    downloadId: string,
    options?: { actorRef?: string; at?: number },
  ) => boolean;
  recordInstall: (
    gameId: string,
    options?: { version?: string; actorRef?: string; at?: number },
  ) => boolean;
  recordLaunch: (
    gameId: string,
    options?: { version?: string; actorRef?: string; at?: number; eventId?: string },
  ) => boolean;
  heartbeatGameSession: (gameId: string, sessionId: string, at?: number) => boolean;
  endGameSession: (gameId: string, sessionId: string, at?: number) => boolean;

  /* DLC */
  saveDlc: (actor: string, input: DlcInput, dlcId?: string) => DlcContent;
  submitDlc: (actor: string, dlcId: string) => DlcContent;
  moderateDlc: (
    actor: string,
    dlcId: string,
    decision: DlcModerationDecision,
    reason?: string,
  ) => DlcContent;
  installDlc: (actor: string, dlcId: string, gameVersion?: string) => DlcInstallation;
  updateDlcInstallation: (actor: string, dlcId: string, gameVersion?: string) => DlcInstallation;
  uninstallDlc: (actor: string, dlcId: string) => void;

  /* Brouillons de publication */
  savePublishDraft: (draft: PublishDraft) => void;
  removePublishDraft: (actor: string) => void;
}

export const emptyPlatformData: PlatformData = {
  events: [],
  dlcs: [],
  installations: [],
  publishDrafts: {},
};

function appendEvent(set: (partial: Partial<PlatformState>) => void, state: PlatformState, event: GameEvent): boolean {
  if (state.events.some((existing) => existing.id === event.id)) return false;
  set({ events: [...state.events, event].slice(-MAX_EVENT_LOG) });
  return true;
}

function makeEventId(type: GameEventType, gameId: string, suffix: string): string {
  return `${type}:${gameId}:${suffix}`;
}

export const usePlatformStore = create<PlatformState>()(
  persist(
    (set, get) => ({
      ...emptyPlatformData,

      recordEvent: (input) => {
        const event = normalizeGameEvent({ ...input, id: input.id ?? uid('evt') });
        if (!event) return { recorded: false, reason: 'invalid' };
        const state = get();
        if (state.events.some((existing) => existing.id === event.id)) {
          return { recorded: false, id: event.id, reason: 'duplicate' };
        }
        const recorded = appendEvent(set, state, event);
        return { recorded, id: event.id, ...(recorded ? {} : { reason: 'duplicate' }) };
      },

      recordDownloadStarted: (gameId, options = {}) => {
        const at = options.at ?? Date.now();
        const downloadId = options.downloadId ?? `${gameId}:${uid('dl')}`;
        const actorRef = options.actorRef ?? currentActorRef();
        get().recordEvent({
          id: makeEventId('download_started', gameId, downloadId),
          gameId,
          type: 'download_started',
          at,
          actorRef,
          downloadId,
        });
        return downloadId;
      },

      recordDownloadCompleted: (gameId, downloadId, options = {}) => {
        const at = options.at ?? Date.now();
        const actorRef = options.actorRef ?? currentActorRef();
        return get().recordEvent({
          id: makeEventId('download_completed', gameId, downloadId),
          gameId,
          type: 'download_completed',
          at,
          actorRef,
          downloadId,
        }).recorded;
      },

      recordInstall: (gameId, options = {}) => {
        const at = options.at ?? Date.now();
        const actorRef = options.actorRef ?? currentActorRef();
        const version = options.version?.trim() || 'latest';
        return get().recordEvent({
          id: makeEventId('install', gameId, `${actorRef}:${version}`),
          gameId,
          type: 'install',
          at,
          actorRef,
          version,
        }).recorded;
      },

      recordLaunch: (gameId, options = {}) => {
        const at = options.at ?? Date.now();
        const actorRef = options.actorRef ?? currentActorRef();
        const eventId = options.eventId?.trim() || uid('launch');
        return get().recordEvent({
          id: makeEventId('launch', gameId, eventId),
          gameId,
          type: 'launch',
          at,
          actorRef,
          ...(options.version ? { version: options.version } : {}),
        }).recorded;
      },

      heartbeatGameSession: (gameId, sessionId, at = Date.now()) => {
        if (!sessionId.trim()) return false;
        const timestamp = new Date(at).toISOString();
        return get().recordEvent({
          id: makeEventId('session_heartbeat', gameId, `${sessionId}:${timestamp}`),
          gameId,
          type: 'session_heartbeat',
          at,
          actorRef: currentActorRef(),
          sessionId,
        }).recorded;
      },

      endGameSession: (gameId, sessionId, at = Date.now()) => {
        if (!sessionId.trim()) return false;
        const timestamp = new Date(at).toISOString();
        return get().recordEvent({
          id: makeEventId('session_end', gameId, `${sessionId}:${timestamp}`),
          gameId,
          type: 'session_end',
          at,
          actorRef: currentActorRef(),
          sessionId,
        }).recorded;
      },

      saveDlc: (actor, rawInput, dlcId) => {
        const cleanActor = actor.trim();
        if (!cleanActor) throw new Error('Connexion requise pour gérer un contenu additionnel.');
        const input = normalizeDlcInput(rawInput);
        const studios = useStudiosStore.getState();
        const game = studios.games.find((item) => item.id === input.gameId);
        if (!game) throw new Error('Jeu parent introuvable.');
        const studio = studios.studios.find((item) => item.id === game.studioId);
        if (!studio || !can(studio, cleanActor, 'games.edit')) {
          throw new Error('Ton rôle ne permet pas de gérer les DLC de ce jeu.');
        }
        const state = get();
        const existing = dlcId ? state.dlcs.find((item) => item.id === dlcId) : undefined;
        if (dlcId && !existing) throw new Error('DLC introuvable.');
        if (existing && existing.gameId !== input.gameId) {
          throw new Error('Le jeu parent d’un DLC ne peut pas changer.');
        }
        if (existing && !canEditDlc(existing)) {
          throw new Error('Ce DLC est en cours de validation ou suspendu : modifications impossibles.');
        }
        const errors = validateDlcInput(input, state.dlcs, {
          requireFiles: false,
          currentId: existing?.id,
        });
        if (errors.length > 0) throw new Error(errors.join(' '));
        const timestamp = new Date().toISOString();
        let saved: DlcContent;
        if (existing) {
          const needsReview = existing.status === 'approved';
          const status: DlcStatus = needsReview ? 'pending' : existing.status;
          saved = {
            ...existing,
            ...input,
            status,
            updatedAt: timestamp,
            ...(needsReview
              ? { submittedAt: timestamp, submittedBy: cleanActor, decisionReason: '' }
              : {}),
          };
          set({ dlcs: state.dlcs.map((item) => (item.id === saved.id ? saved : item)) });
        } else {
          saved = {
            ...input,
            id: uid('dlc'),
            studioId: game.studioId,
            status: 'draft',
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          set({ dlcs: [...state.dlcs, saved] });
        }
        return saved;
      },

      submitDlc: (actor, dlcId) => {
        const cleanActor = actor.trim();
        if (!cleanActor) throw new Error('Connexion requise pour soumettre un contenu additionnel.');
        const state = get();
        const dlc = state.dlcs.find((item) => item.id === dlcId);
        if (!dlc) throw new Error('DLC introuvable.');
        const studios = useStudiosStore.getState();
        const game = studios.games.find((item) => item.id === dlc.gameId);
        if (!game) throw new Error('Jeu parent introuvable.');
        const studio = studios.studios.find((item) => item.id === game.studioId);
        if (!studio || !can(studio, cleanActor, 'games.edit')) {
          throw new Error('Ton rôle ne permet pas de soumettre ce DLC.');
        }
        if (game.status !== 'published') {
          throw new Error('Le jeu parent doit être publié avant de soumettre un DLC.');
        }
        if (!canSubmitDlc(dlc)) {
          throw new Error(`Impossible de soumettre un DLC au statut « ${DLC_STATUS_LABELS[dlc.status]} ».`);
        }
        const errors = validateDlcInput(dlc, state.dlcs, { requireFiles: true, currentId: dlc.id });
        if (errors.length > 0) throw new Error(errors.join(' '));
        const timestamp = new Date().toISOString();
        const updated: DlcContent = {
          ...dlc,
          status: 'pending',
          submittedAt: timestamp,
          submittedBy: cleanActor,
          updatedAt: timestamp,
          decisionReason: '',
        };
        set({ dlcs: state.dlcs.map((item) => (item.id === dlcId ? updated : item)) });
        return updated;
      },

      moderateDlc: (actor, dlcId, decision, reason = '') => {
        if (!isPlatformModerator(actor)) throw new Error('Action réservée aux administrateurs autorisés.');
        const state = get();
        const dlc = state.dlcs.find((item) => item.id === dlcId);
        if (!dlc) throw new Error('DLC introuvable.');
        const cleanReason = reason.trim();
        if (['rejected', 'changes-requested', 'suspend'].includes(decision) && !cleanReason) {
          throw new Error('Indique un motif pour cette décision.');
        }
        let nextStatus: DlcStatus;
        switch (decision) {
          case 'approved':
            if (dlc.status !== 'pending') {
              throw new Error(`Impossible d’approuver un DLC au statut « ${DLC_STATUS_LABELS[dlc.status]} ».`);
            }
            nextStatus = 'approved';
            break;
          case 'rejected':
            if (dlc.status !== 'pending') {
              throw new Error(`Impossible de refuser un DLC au statut « ${DLC_STATUS_LABELS[dlc.status]} ».`);
            }
            nextStatus = 'rejected';
            break;
          case 'changes-requested':
            if (dlc.status !== 'pending') {
              throw new Error(
                `Impossible de demander des corrections pour un DLC au statut « ${DLC_STATUS_LABELS[dlc.status]} ».`,
              );
            }
            nextStatus = 'changes-requested';
            break;
          case 'suspend':
            if (dlc.status !== 'approved') {
              throw new Error('Seul un DLC approuvé peut être suspendu.');
            }
            nextStatus = 'suspended';
            break;
          case 'reactivate':
            if (dlc.status !== 'suspended') {
              throw new Error('Seul un DLC suspendu peut être réactivé.');
            }
            nextStatus = 'approved';
            break;
          default:
            throw new Error('Décision de modération inconnue.');
        }
        if (nextStatus === 'approved') {
          const errors = validateDlcInput(dlc, state.dlcs, { requireFiles: true, currentId: dlc.id });
          if (errors.length > 0) throw new Error(errors.join(' '));
        }
        const timestamp = new Date().toISOString();
        const updated: DlcContent = {
          ...dlc,
          status: nextStatus,
          decidedAt: timestamp,
          decidedBy: actor.trim(),
          decisionReason: cleanReason,
          updatedAt: timestamp,
        };
        set({ dlcs: state.dlcs.map((item) => (item.id === dlcId ? updated : item)) });
        return updated;
      },

      installDlc: (actor, dlcId, gameVersion) => {
        const cleanActor = actor.trim();
        if (!cleanActor) throw new Error('Connecte-toi pour installer un contenu additionnel.');
        const ownerRef = anonymousRef(cleanActor);
        const state = get();
        const dlc = state.dlcs.find((item) => item.id === dlcId);
        if (!dlc) throw new Error('DLC introuvable.');
        const game = useStudiosStore.getState().games.find((item) => item.id === dlc.gameId);
        if (!game) throw new Error('Jeu parent introuvable.');
        const installedIds = state.installations
          .filter((installation) => installation.ownerRef === ownerRef)
          .map((installation) => installation.dlcId);
        if (installedIds.includes(dlcId)) {
          throw new Error('Ce contenu est déjà installé. Utilise la mise à jour pour changer de version.');
        }
        const compatibility = checkDlcCompatibility({
          game,
          dlc,
          allDlcs: state.dlcs,
          installedDlcIds: installedIds,
          gameVersion,
          mode: 'install',
        });
        if (!compatibility.ok) {
          throw new Error(
            compatibility.issues
              .filter((issue) => issue.blocking)
              .map((issue) => issue.message)
              .join(' '),
          );
        }
        const timestamp = new Date().toISOString();
        const installation: DlcInstallation = {
          id: `${dlcId}:${ownerRef}`,
          dlcId,
          gameId: dlc.gameId,
          version: dlc.version,
          installedAt: timestamp,
          updatedAt: timestamp,
          ownerRef,
        };
        set({ installations: [...state.installations, installation] });
        return installation;
      },

      updateDlcInstallation: (actor, dlcId, gameVersion) => {
        const cleanActor = actor.trim();
        if (!cleanActor) throw new Error('Connecte-toi pour mettre à jour un contenu additionnel.');
        const ownerRef = anonymousRef(cleanActor);
        const state = get();
        const installation = state.installations.find(
          (item) => item.ownerRef === ownerRef && item.dlcId === dlcId,
        );
        if (!installation) throw new Error('Ce contenu n’est pas installé.');
        const dlc = state.dlcs.find((item) => item.id === dlcId);
        if (!dlc) throw new Error('DLC introuvable.');
        const game = useStudiosStore.getState().games.find((item) => item.id === dlc.gameId);
        if (!game) throw new Error('Jeu parent introuvable.');
        if (compareSemver(dlc.version, installation.version) <= 0) {
          throw new Error('Ce contenu est déjà à jour.');
        }
        const installedIds = state.installations
          .filter((item) => item.ownerRef === ownerRef)
          .map((item) => item.dlcId);
        const compatibility = checkDlcCompatibility({
          game,
          dlc,
          allDlcs: state.dlcs,
          installedDlcIds: installedIds,
          gameVersion,
          mode: 'install',
        });
        if (!compatibility.ok) {
          throw new Error(
            compatibility.issues
              .filter((issue) => issue.blocking)
              .map((issue) => issue.message)
              .join(' '),
          );
        }
        const timestamp = new Date().toISOString();
        const updated: DlcInstallation = {
          ...installation,
          version: dlc.version,
          updatedAt: timestamp,
        };
        set({
          installations: state.installations.map((item) => (item.id === installation.id ? updated : item)),
        });
        return updated;
      },

      uninstallDlc: (actor, dlcId) => {
        const cleanActor = actor.trim();
        if (!cleanActor) throw new Error('Connecte-toi pour désinstaller un contenu additionnel.');
        const ownerRef = anonymousRef(cleanActor);
        set((state) => ({
          installations: state.installations.filter(
            (item) => !(item.ownerRef === ownerRef && item.dlcId === dlcId),
          ),
        }));
      },

      savePublishDraft: (draft) => {
        const key = draft.actor.trim() || 'invite';
        set((state) => ({
          publishDrafts: {
            ...state.publishDrafts,
            [key]: { ...draft, savedAt: new Date().toISOString() },
          },
        }));
      },

      removePublishDraft: (actor) => {
        const key = actor.trim() || 'invite';
        set((state) => {
          const next = { ...state.publishDrafts };
          delete next[key];
          return { publishDrafts: next };
        });
      },
    }),
    {
      name: STORAGE_KEY,
      partialize: (state) => ({
        events: state.events,
        dlcs: state.dlcs,
        installations: state.installations,
        publishDrafts: state.publishDrafts,
      }),
      merge: (persisted, current) => {
        const raw = persisted as Partial<PlatformData> | undefined;
        if (!raw || typeof raw !== 'object') return current;
        return {
          ...current,
          events: Array.isArray(raw.events) ? raw.events : [],
          dlcs: Array.isArray(raw.dlcs) ? raw.dlcs : [],
          installations: Array.isArray(raw.installations) ? raw.installations : [],
          publishDrafts:
            raw.publishDrafts && typeof raw.publishDrafts === 'object' ? raw.publishDrafts : {},
        };
      },
    },
  ),
);

/** Remet le magasin plateforme dans son état initial (tests et réinitialisation locale). */
export function resetPlatformStore(): void {
  usePlatformStore.setState({ ...emptyPlatformData });
}
