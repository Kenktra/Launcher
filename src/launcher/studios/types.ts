/**
 * Studios de jeux vidéo.
 *
 * Le launcher n'a pas encore de serveur central. Ce module porte donc un
 * aperçu local complet du système : studios, équipes, projets, jeux, versions,
 * soumissions et décisions. La boutique et les permissions sont appliquées
 * dans le magasin, pas seulement dans l'interface. L'isolation et
 * l'authentification côté serveur restent à brancher (voir docs/STUDIOS.md).
 */

export type StudioStatus = 'active' | 'suspended';

export type StudioRoleId =
  | 'founder'
  | 'director'
  | 'developer'
  | 'designer'
  | 'tester'
  | 'community';

export type StudioPermission =
  | 'studio.identity'
  | 'studio.settings'
  | 'members.invite'
  | 'members.remove'
  | 'members.roles'
  | 'members.view'
  | 'recruitment.manage'
  | 'recruitment.decide'
  | 'projects.manage'
  | 'tasks.manage'
  | 'messages.post'
  | 'messages.manage'
  | 'games.create'
  | 'games.edit'
  | 'games.submit'
  | 'beta.manage'
  | 'bugs.manage'
  | 'analytics.view';

export type BannerStyle = 'aurora' | 'grid' | 'orbit' | 'pulse' | 'minimal';

export interface StudioMember {
  pseudo: string;
  displayName: string;
  role: StudioRoleId;
  title: string;
  skills: string[];
  joinedAt: string;
  contributions: string;
}

export interface StudioAward {
  badgeId: string;
  awardedAt: string;
  note?: string;
}

export interface StudioSocials {
  website: string;
  discord: string;
  x: string;
  youtube: string;
}

export interface StudioMetrics {
  monthlyScore: number;
  yearlyScore: number;
  growthPercent: number;
  followers: number;
}

export interface Studio {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  founderPseudo: string;
  createdAt: string;
  status: StudioStatus;
  suspensionReason?: string;
  logoInitial: string;
  color: string;
  accent: string;
  bannerStyle: BannerStyle;
  socials: StudioSocials;
  members: StudioMember[];
  rolePermissions: Record<StudioRoleId, StudioPermission[]>;
  xp: number;
  badges: StudioAward[];
  metrics: StudioMetrics;
}

export type GameStatus =
  | 'draft'
  | 'in-review'
  | 'published'
  | 'changes-requested'
  | 'rejected'
  | 'suspended';

export interface GameScreenshot {
  id: string;
  label: string;
  from: string;
  to: string;
  /** Image réelle fournie par l’assistant de publication (facultative). */
  url?: string;
}

/** Type de version choisie lors de la publication. */
export type ReleaseChannel = 'stable' | 'alpha' | 'beta' | 'early-access';

/** Métadonnées publiques saisies dans l’assistant de publication. */
export interface StudioPublicationMeta {
  developer: string;
  tags: string[];
  languages: string[];
  platforms: string[];
  logoUrl?: string;
  coverUrl?: string;
  iconUrl?: string;
  videoUrl?: string;
  launchArgs?: string;
  launchWorkdir?: string;
  dependencies?: string[];
}

export interface GameFile {
  name: string;
  sizeBytes: number;
  format: string;
  sha256: string;
}

export interface GameVersion {
  version: string;
  notes: string;
  createdAt: string;
  submittedBy: string;
  status: 'published' | 'superseded';
  files: GameFile[];
  /** Canal de publication (stable par défaut pour les données existantes). */
  channel?: ReleaseChannel;
  /** Prérequis techniques annoncés pour cette version. */
  prerequisites?: string;
  /** Plateformes prises en charge par cette version. */
  platforms?: string[];
}

export interface Changelog {
  version: string;
  date: string;
  features: string[];
  improvements: string[];
  fixes: string[];
  misc: string[];
}

export interface DailyStat {
  date: string;
  downloads: number;
  players: number;
  launches: number;
}

export type BugSeverity = 'low' | 'medium' | 'high' | 'critical';
export type BugStatus = 'open' | 'triaged' | 'in-progress' | 'fixed' | 'closed';

export interface BugComment {
  id: string;
  author: string;
  body: string;
  at: string;
}

export interface BugReport {
  id: string;
  gameId: string;
  studioId: string;
  title: string;
  body: string;
  severity: BugSeverity;
  status: BugStatus;
  reporter: string;
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
  comments: BugComment[];
}

export interface BetaTester {
  pseudo: string;
  invitedAt: string;
  invitedBy: string;
}

export interface BetaFeedback {
  id: string;
  pseudo: string;
  kind: 'feedback' | 'bug';
  body: string;
  rating: number;
  at: string;
}

export interface BetaProgram {
  version: string;
  createdAt: string;
  inviteOnly: boolean;
  build: GameFile;
  testers: BetaTester[];
  feedback: BetaFeedback[];
  stats: {
    sessions: number;
    averageMinutes: number;
    crashRate: number;
    bugsReported: number;
  };
}

export interface StudioGame {
  id: string;
  studioId: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  category: string;
  logoInitial: string;
  color: string;
  accent: string;
  bannerStyle: BannerStyle;
  screenshots: GameScreenshot[];
  version: string;
  minSpec: string;
  recSpec: string;
  notes: string;
  status: GameStatus;
  createdAt: string;
  updatedAt: string;
  downloads: number;
  players: number;
  activePlayers: number;
  launches: number;
  playtimeHours: number;
  rating: number;
  ratingCount: number;
  daily: DailyStat[];
  versions: GameVersion[];
  changelogs: Changelog[];
  beta: BetaProgram | null;
  /** Métadonnées publiques de l’assistant de publication (facultatives). */
  publication?: StudioPublicationMeta;
}

export type SubmissionKind = 'first-release' | 'update';

export type SubmissionStatus =
  | 'pending'
  | 'reviewing'
  | 'changes-requested'
  | 'accepted'
  | 'rejected';

export type FileIntegrity = 'ok' | 'missing' | 'corrupt';

export interface SubmissionFile extends GameFile {
  integrity: FileIntegrity;
}

export type SecurityCheckStatus = 'pass' | 'warn' | 'fail' | 'pending';

export interface SecurityCheck {
  id: string;
  label: string;
  status: SecurityCheckStatus;
  detail: string;
}

export interface SecurityReport {
  scannedAt: string;
  verdict: 'clean' | 'review' | 'danger';
  checks: SecurityCheck[];
  note: string;
}

export interface Submission {
  id: string;
  studioId: string;
  gameId: string;
  kind: SubmissionKind;
  version: string;
  title: string;
  submittedBy: string;
  submittedAt: string;
  status: SubmissionStatus;
  notes: string;
  features: string[];
  fixes: string[];
  technical: string[];
  /** Canal demandé pour la version soumise (stable par défaut). */
  channel?: ReleaseChannel;
  prerequisites?: string;
  platforms?: string[];
  releaseNotes?: string;
  files: SubmissionFile[];
  security: SecurityReport;
  internalNotes: string;
  feedback: string;
  decidedAt?: string;
  decidedBy?: string;
  decisionReason?: string;
}

export type DecisionKind = 'accepted' | 'rejected' | 'changes-requested';

export interface DecisionRecord {
  id: string;
  submissionId: string;
  studioId: string;
  studioName: string;
  gameId: string;
  gameName: string;
  version: string;
  kind: SubmissionKind;
  admin: string;
  decision: DecisionKind;
  reason: string;
  at: string;
  securityVerdict: SecurityReport['verdict'];
  comments: string;
}

export type OfferCollaboration =
  | 'remote'
  | 'hybrid'
  | 'on-site'
  | 'volunteer'
  | 'revenue-share';

export interface RecruitmentOffer {
  id: string;
  studioId: string;
  title: string;
  role: StudioRoleId;
  places: number;
  description: string;
  skills: string[];
  responsibilities: string[];
  collaboration: OfferCollaboration;
  conditions: string;
  status: 'open' | 'closed';
  createdAt: string;
}

export type ApplicationStatus = 'new' | 'contacted' | 'accepted' | 'rejected';

export interface Application {
  id: string;
  offerId: string;
  studioId: string;
  pseudo: string;
  displayName: string;
  skills: string[];
  motivation: string;
  status: ApplicationStatus;
  at: string;
  note: string;
}

export type TaskStatus = 'todo' | 'doing' | 'waiting' | 'testing' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface TaskComment {
  id: string;
  author: string;
  body: string;
  at: string;
}

export interface TaskHistory {
  id: string;
  author: string;
  label: string;
  at: string;
}

export interface StudioTask {
  id: string;
  studioId: string;
  projectId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  dueDate: string;
  assignees: string[];
  status: TaskStatus;
  comments: TaskComment[];
  history: TaskHistory[];
  createdAt: string;
  updatedAt: string;
}

export interface StudioProject {
  id: string;
  studioId: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
}

export type ChannelKind = 'general' | 'announcement' | 'project' | 'direct';

export interface StudioChannel {
  id: string;
  studioId: string;
  name: string;
  kind: ChannelKind;
  projectId?: string;
  memberPseudos: string[];
  createdAt: string;
}

export interface StudioMessage {
  id: string;
  studioId: string;
  channelId: string;
  author: string;
  body: string;
  at: string;
  pinned?: boolean;
}

export interface StudioActivity {
  id: string;
  studioId: string;
  actor: string;
  kind: string;
  label: string;
  detail?: string;
  at: string;
}

export type NotificationTone = 'info' | 'success' | 'warning' | 'error';

export interface StudioNotification {
  id: string;
  at: string;
  title: string;
  body: string;
  studioId?: string;
  admin?: boolean;
  pseudo?: string;
  tone: NotificationTone;
  readBy: string[];
}

export interface StudioInvite {
  id: string;
  studioId: string;
  pseudo: string;
  displayName: string;
  role: StudioRoleId;
  invitedBy: string;
  at: string;
  status: 'pending' | 'accepted' | 'declined';
}

export interface LevelConfig {
  names: string[];
  thresholds: number[];
}

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  condition: string;
  manualOnly?: boolean;
}
