import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Check,
  ClipboardCheck,
  Gamepad2,
  Lock,
  Share2,
  Sparkles,
  Star,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { EmptyState, PageHeader, StatCard, formatDuration, formatRelativeDate } from '@/launcher/components';
import { useAccountPreferences } from '@/launcher/accountPreferences';
import {
  XP_PER_GAME,
  XP_PER_LEVEL,
  XP_PER_PLAYED_MINUTE,
  computeLocalAchievements,
  computeLocalProgress,
  type LocalAchievement,
  type LocalProgress,
} from '@/launcher/localProgress';
import { useLauncherStore } from '@/launcher/store';
import { ProfileBadgeGrid } from '@/launcher/profileBadges';
import {
  FLAME_LABELS,
  FLAME_THRESHOLDS,
  computeStreak,
  flameLevel,
  lastSevenDays,
  nextFlameThreshold,
  usePreferences,
} from '@/launcher/preferences';
import { FLAME_LEVELS, FlameBadge } from '@/launcher/FlameBadge';
import { useToastStore } from '@/stores/toastStore';

export function ProgressionCard({ progress }: { progress: LocalProgress }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/15 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-accent/35 bg-accent/15 text-lg font-semibold text-accent">
            {progress.level}
          </span>
          <div>
            <p className="text-sm font-semibold text-ink-primary">
              Niveau {progress.level} · {progress.levelTitle}
            </p>
            <p className="text-xs text-ink-secondary">{progress.xp} XP au total</p>
          </div>
        </div>
        <span className="text-xs font-medium text-ink-muted">
          {progress.xpIntoLevel} / {XP_PER_LEVEL} XP
        </span>
      </div>

      <div
        className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-label={`Progression vers le niveau ${progress.level + 1}`}
        aria-valuemin={0}
        aria-valuemax={XP_PER_LEVEL}
        aria-valuenow={progress.xpIntoLevel}
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-500"
          style={{ width: `${progress.progressPercent}%` }}
        />
      </div>

      <p className="mt-2 text-[11px] text-ink-muted">
        {XP_PER_LEVEL - progress.xpIntoLevel} XP avant le niveau {progress.level + 1}. Calcul :{' '}
        {XP_PER_PLAYED_MINUTE} XP par minute jouée + {XP_PER_GAME} XP par jeu ajouté.
      </p>
    </div>
  );
}

function achievementProgress(achievement: LocalAchievement): string {
  if (achievement.target >= 3600) {
    return `${formatDuration(achievement.progress)} / ${formatDuration(achievement.target)}`;
  }
  return `${achievement.progress} / ${achievement.target}`;
}

export function AchievementsGrid({ achievements }: { achievements: LocalAchievement[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {achievements.map((achievement) => (
        <div
          key={achievement.id}
          className={`rounded-xl border p-3 ${
            achievement.unlocked
              ? 'border-emerald-300/25 bg-emerald-300/[0.06]'
              : 'border-white/10 bg-black/15'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                achievement.unlocked
                  ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-100'
                  : 'border-white/12 bg-white/[0.05] text-ink-muted'
              }`}
            >
              {achievement.unlocked ? (
                <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink-primary">{achievement.title}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                {achievement.description}
              </p>
              <p className="mt-1 text-[10px] text-ink-muted">
                {achievement.unlocked ? 'Débloqué' : achievementProgress(achievement)}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function startOfWeek(now = new Date()): Date {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = date.getDay();
  const offset = day === 0 ? 6 : day - 1;
  date.setDate(date.getDate() - offset);
  return date;
}

function sessionDateLabel(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return '—';
  return new Date(year, month - 1, day).toLocaleDateString('fr-FR', { weekday: 'short' });
}

function WeeklyActivity({ days }: { days: string[] }) {
  const week = lastSevenDays(days);
  return (
    <div className="rounded-2xl border border-white/10 bg-black/15 p-4">
      <h2 className="text-sm font-semibold text-ink-primary">Cette semaine</h2>
      <p className="mt-1 text-[11px] text-ink-muted">
        Jours où un jeu a été lancé depuis cet appareil.
      </p>
      <div className="mt-3 flex items-end justify-between gap-1.5" aria-hidden="true">
        {week.map((day) => (
          <div key={day.key} className="flex flex-1 flex-col items-center gap-1">
            <span
              className={`w-full rounded-t-md border transition-colors ${
                day.active
                  ? 'border-accent/50 bg-accent/70'
                  : 'border-white/10 bg-white/[0.06]'
              }`}
              style={{ height: day.active ? 44 : 18 }}
            />
            <span className="text-[9px] uppercase tracking-wide text-ink-muted">
              {sessionDateLabel(day.key)}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10px] text-ink-muted">
        {week.filter((day) => day.active).length} jour(s) actif(s) sur 7.
      </p>
    </div>
  );
}

function StreakCard({
  streak,
  flames,
}: {
  streak: number;
  flames: boolean;
}) {
  const level = flameLevel(streak);
  const label = FLAME_LABELS[level];
  const next = nextFlameThreshold(streak);
  return (
    <div className="relative overflow-hidden rounded-2xl border border-orange-300/20 bg-gradient-to-br from-orange-500/[0.12] via-amber-400/[0.05] to-transparent p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">Série de jours</h2>
          <p className="mt-1 text-[11px] text-ink-muted">
            Sept flammes : {FLAME_THRESHOLDS.slice(1, -1).join(', ')} puis {FLAME_THRESHOLDS.at(-1)}{' '}
            jours.
          </p>
        </div>
        <span
          className={`inline-flex h-16 w-16 items-center justify-center rounded-2xl border ${
            streak > 0
              ? 'border-orange-300/35 bg-orange-400/10'
              : 'border-white/12 bg-white/[0.05] text-ink-muted'
          }`}
        >
          {flames ? (
            <FlameBadge streak={streak} size="lg" showDays={false} />
          ) : (
            <Timer className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          )}
        </span>
      </div>
      <p className="mt-3 flex items-baseline gap-2">
        <span className="text-3xl font-semibold tabular-nums text-ink-primary">{streak}</span>
        <span className="text-xs text-ink-secondary">
          {streak === 1 ? 'jour de suite' : 'jours de suite'} · {label}
        </span>
      </p>
      <p className="mt-1 text-[11px] text-ink-muted">
        {next ? `Prochain palier à ${next} jours.` : 'Palier maximum atteint.'}
      </p>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {Array.from({ length: FLAME_LEVELS }).map((_, index) => (
          <span
            key={index}
            className={`h-1.5 flex-1 rounded-full ${
              index < level ? 'bg-orange-300/80' : 'bg-white/10'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

interface Challenge {
  id: string;
  title: string;
  target: number;
  value: number;
  unit: string;
}

function ChallengesPanel({ challenges }: { challenges: Challenge[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {challenges.map((challenge) => {
        const done = challenge.value >= challenge.target;
        const percent = Math.min(100, Math.round((challenge.value / challenge.target) * 100));
        return (
          <div
            key={challenge.id}
            className={`rounded-xl border p-3 ${
              done ? 'border-emerald-300/25 bg-emerald-300/[0.06]' : 'border-white/10 bg-black/15'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-ink-primary">{challenge.title}</p>
              {done ? (
                <Trophy className="h-3.5 w-3.5 shrink-0 text-emerald-200" strokeWidth={1.9} aria-hidden="true" />
              ) : (
                <Target className="h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.9} aria-hidden="true" />
              )}
            </div>
            <div
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"
              role="progressbar"
              aria-label={challenge.title}
              aria-valuemin={0}
              aria-valuemax={challenge.target}
              aria-valuenow={Math.min(challenge.value, challenge.target)}
            >
              <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-1.5 text-[10px] text-ink-muted">
              {Math.min(challenge.value, challenge.target)} / {challenge.target} {challenge.unit}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function ProgressPage() {
  const games = useLauncherStore((state) => state.games);
  const profile = useLauncherStore((state) => state.profile);
  const preferences = useAccountPreferences(profile?.pseudo);
  const launcherPreferences = usePreferences();
  const pushToast = useToastStore((state) => state.pushToast);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareText, setShareText] = useState('');

  const progress = computeLocalProgress(games);
  const achievements = computeLocalAchievements(games, profile);
  const unlocked = achievements.filter((achievement) => achievement.unlocked).length;
  const sortedGames = [...games].sort((a, b) => b.playtimeSeconds - a.playtimeSeconds);

  const weekStart = useMemo(() => startOfWeek().getTime(), []);
  const weekSessions = useMemo(
    () =>
      launcherPreferences.data.sessions.filter(
        (session) => new Date(session.at).getTime() >= weekStart,
      ),
    [launcherPreferences.data.sessions, weekStart],
  );
  const weekGames = useMemo(
    () => new Set(weekSessions.map((session) => session.gameId)).size,
    [weekSessions],
  );
  const weekDays = useMemo(
    () =>
      lastSevenDays(launcherPreferences.data.activityDays).filter((day) => day.active).length,
    [launcherPreferences.data.activityDays],
  );
  const streak = useMemo(
    () => computeStreak(launcherPreferences.data.activityDays),
    [launcherPreferences.data.activityDays],
  );
  const goalSessions = Math.max(
    1,
    Math.round(launcherPreferences.progress.weeklyGoalMinutes / 45),
  );

  const challenges: Challenge[] = [
    {
      id: 'week-games',
      title: 'Jouer à 3 jeux différents cette semaine',
      target: 3,
      value: weekGames,
      unit: 'jeu(x)',
    },
    {
      id: 'week-days',
      title: 'Lancer un jeu sur 3 jours différents',
      target: 3,
      value: weekDays,
      unit: 'jour(s)',
    },
    {
      id: 'week-sessions',
      title: 'Atteindre l’objectif de sessions',
      target: goalSessions,
      value: weekSessions.length,
      unit: 'session(s)',
    },
    {
      id: 'first-achievement',
      title: 'Débloquer un succès local',
      target: 1,
      value: unlocked > 0 ? 1 : 0,
      unit: 'succès',
    },
  ];

  const orderedAchievements = launcherPreferences.progress.highlightAchievements
    ? [...achievements].sort((a, b) => Number(b.unlocked) - Number(a.unlocked))
    : achievements;
  const recentUnlocked = achievements.filter((achievement) => achievement.unlocked).slice(0, 4);

  const share = async () => {
    const text = [
      'Game Launcher — ma progression',
      `Niveau ${progress.level} (${progress.levelTitle}) · ${progress.xp} XP`,
      `Série : ${streak} jour(s) de suite`,
      `Jeux : ${progress.games} · Temps cumulé : ${formatDuration(progress.totalPlaytimeSeconds)}`,
      `Cette semaine : ${weekSessions.length} session(s), ${weekGames} jeu(x) différent(s)`,
      `Succès : ${unlocked} / ${achievements.length}`,
    ].join('\n');
    setShareText(text);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard indisponible');
      await navigator.clipboard.writeText(text);
      setShareOpen(false);
      pushToast({
        tone: 'success',
        title: 'Progression copiée',
        description: 'Le résumé est dans le presse-papiers, prêt à être partagé.',
      });
    } catch {
      setShareOpen(true);
      pushToast({
        tone: 'info',
        title: 'Copie manuelle',
        description: 'Le presse-papiers n’est pas disponible. Sélectionne le texte affiché.',
      });
    }
  };

  return (
    <div>
      <PageHeader
        title="Ma progression"
        description="XP, niveau, série et succès calculés uniquement avec les données de cet appareil. Aucun serveur n’est nécessaire."
        actions={
          <div className="flex flex-wrap gap-2">
            {launcherPreferences.progress.shareCaptures ? (
              <button
                type="button"
                onClick={() => void share()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary hover:bg-white/[0.08]"
              >
                <Share2 className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Partager
              </button>
            ) : null}
            <Link
              to="/control-center/modules/xp-levels"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary hover:bg-white/[0.08]"
            >
              <TrendingUp className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Détail du module
            </Link>
          </div>
        }
      />

      {shareOpen ? (
        <div className="mb-4 rounded-xl border border-white/12 bg-black/20 p-3">
          <label className="block text-[11px] font-medium text-ink-secondary" htmlFor="share-text">
            Résumé à copier
          </label>
          <textarea
            id="share-text"
            readOnly
            value={shareText}
            rows={6}
            className="mt-1.5 w-full rounded-lg border border-white/12 bg-black/30 px-2.5 py-2 font-mono text-[11px] text-ink-primary outline-none focus:border-accent/60"
            onFocus={(event) => event.currentTarget.select()}
          />
          <button
            type="button"
            onClick={() => setShareOpen(false)}
            className="mt-2 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.06]"
          >
            Fermer
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Temps de jeu"
          value={formatDuration(progress.totalPlaytimeSeconds)}
          detail="Cumulé sur cet appareil"
          icon={<Timer className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <StatCard
          label="Jeux"
          value={String(progress.games)}
          detail={`${progress.launched} déjà lancé(s)`}
          icon={<Gamepad2 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <StatCard
          label="Sessions cette semaine"
          value={String(weekSessions.length)}
          detail={`Objectif : ${goalSessions} session(s)`}
          icon={<ClipboardCheck className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <StatCard
          label="Succès"
          value={`${unlocked} / ${achievements.length}`}
          detail="Débloqués sur cet appareil"
          icon={<Award className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
      </div>

      <div className="mt-6 grid gap-3 lg:grid-cols-2">
        {launcherPreferences.progress.streak ? (
          <StreakCard streak={streak} flames={launcherPreferences.progress.flames} />
        ) : null}
        <WeeklyActivity days={launcherPreferences.data.activityDays} />
      </div>

      <section data-guide="progress-xp" className="mt-6">
        <div className="mb-2 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
          <h2 className="text-base font-semibold tracking-tight text-ink-primary">Barre d’XP</h2>
        </div>
        <ProgressionCard progress={progress} />
      </section>

      {launcherPreferences.progress.highlightAchievements && recentUnlocked.length > 0 ? (
        <section className="mt-6">
          <h2 className="text-base font-semibold tracking-tight text-ink-primary">
            Succès récents
          </h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {recentUnlocked.map((achievement) => (
              <span
                key={achievement.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/25 bg-emerald-300/[0.08] px-2.5 py-1 text-[11px] font-medium text-emerald-100"
              >
                <Check className="h-3 w-3" strokeWidth={2.4} aria-hidden="true" />
                {achievement.title}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {launcherPreferences.progress.challenges ? (
        <section className="mt-6">
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-ink-primary">
            <Target className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Défis de la semaine
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Calculés avec les lancements enregistrés cette semaine sur cet appareil.
          </p>
          <div className="mt-3">
            <ChallengesPanel challenges={challenges} />
          </div>
        </section>
      ) : null}

      {launcherPreferences.progress.friendsActivity ? (
        <section className="mt-6">
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-ink-primary">
            <Users className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Activité des amis
          </h2>
          <div className="mt-2 rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4">
            <p className="text-xs leading-relaxed text-ink-secondary">
              L’activité des amis arrive avec le serveur central. Aucun nom d’ami n’est inventé
              ici : cette section restera vide tant que le serveur et les comptes en ligne ne
              seront pas disponibles.
            </p>
            <Link
              to="/control-center/modules/friends"
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-accent underline decoration-accent/40 underline-offset-4"
            >
              Voir le module Amis
              <TrendingUp className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
            </Link>
          </div>
        </section>
      ) : null}

      <section className="mt-6">
        <ProfileBadgeGrid games={games} profile={profile} />
      </section>

      <section className="mt-6">
        <h2 className="text-base font-semibold tracking-tight text-ink-primary">Temps par jeu</h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Les jeux sont triés par temps de jeu réellement enregistré.
        </p>
        {sortedGames.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="Aucune donnée de jeu"
              description="Ajoute un jeu ou lance un scan pour voir ta progression locale."
              action={
                <Link
                  to="/add"
                  className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast"
                >
                  Ajouter un jeu
                </Link>
              }
            />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-black/20">
                  {['Jeu', 'Plateforme', 'Temps de jeu', 'Dernière activité'].map((column, index) => (
                    <th
                      key={column}
                      className={`px-3 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted ${
                        index === 1 || index === 3 ? 'hidden sm:table-cell' : ''
                      }`}
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedGames.map((game) => (
                  <tr key={game.id} className="border-b border-white/5 last:border-0">
                    <td className="px-3 py-2.5 font-medium text-ink-primary">
                      <span className="flex items-center gap-1.5">
                        {game.title}
                        {game.favorite ? (
                          <Star
                            className="h-3 w-3 text-amber-200"
                            strokeWidth={1.8}
                            aria-label="Favori"
                          />
                        ) : null}
                      </span>
                    </td>
                    <td className="hidden px-3 py-2.5 text-ink-secondary sm:table-cell">{game.platform}</td>
                    <td className="px-3 py-2.5 text-ink-secondary">
                      {formatDuration(game.playtimeSeconds)}
                    </td>
                    <td className="hidden px-3 py-2.5 text-ink-secondary sm:table-cell">
                      {formatRelativeDate(game.lastLaunchedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-base font-semibold tracking-tight text-ink-primary">Succès locaux</h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Chaque succès dépend d’un fait vérifiable sur cet appareil.
          {launcherPreferences.progress.weeklyGoalMinutes > 0
            ? ` Objectif hebdomadaire : ${formatDuration(launcherPreferences.progress.weeklyGoalMinutes * 60)}.`
            : ''}
        </p>
        <div className="mt-3">
          <AchievementsGrid achievements={orderedAchievements} />
        </div>
      </section>

      <p className="mt-5 rounded-xl border border-white/10 bg-white/[0.025] px-3.5 py-3 text-[11px] leading-relaxed text-ink-muted">
        Ces données restent sur cet appareil. La comparaison avec d’autres joueurs et les classements en
        ligne demanderont le serveur central et ne sont pas simulés ici.
        {preferences.compactNavigation ? ' Navigation compacte active.' : ''}
      </p>
    </div>
  );
}
