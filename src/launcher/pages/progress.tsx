import { Link } from 'react-router-dom';
import {
  Award,
  Check,
  Gamepad2,
  Lock,
  Sparkles,
  Star,
  Timer,
  TrendingUp,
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

export function ProgressPage() {
  const games = useLauncherStore((state) => state.games);
  const profile = useLauncherStore((state) => state.profile);
  const preferences = useAccountPreferences(profile?.pseudo);
  const progress = computeLocalProgress(games);
  const achievements = computeLocalAchievements(games, profile);
  const unlocked = achievements.filter((achievement) => achievement.unlocked).length;
  const sortedGames = [...games].sort((a, b) => b.playtimeSeconds - a.playtimeSeconds);

  return (
    <div>
      <PageHeader
        title="Ma progression"
        description="XP, niveau et succès calculés uniquement avec les données de cet appareil. Aucun serveur n’est nécessaire."
        actions={
          <Link
            to="/control-center/modules/xp-levels"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary hover:bg-white/[0.08]"
          >
            <TrendingUp className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Détail du module
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
          label="Favoris"
          value={String(progress.favorites)}
          detail="Jeux marqués comme favoris"
          icon={<Star className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
        <StatCard
          label="Succès"
          value={`${unlocked} / ${achievements.length}`}
          detail="Débloqués sur cet appareil"
          icon={<Award className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
      </div>

      <section data-guide="progress-xp" className="mt-6">
        <div className="mb-2 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
          <h2 className="text-base font-semibold tracking-tight text-ink-primary">Barre d’XP</h2>
        </div>
        <ProgressionCard progress={progress} />
      </section>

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
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-black/20">
                  {['Jeu', 'Plateforme', 'Temps de jeu', 'Dernière activité'].map((column) => (
                    <th
                      key={column}
                      className="px-3 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted"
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
                    <td className="px-3 py-2.5 text-ink-secondary">{game.platform}</td>
                    <td className="px-3 py-2.5 text-ink-secondary">
                      {formatDuration(game.playtimeSeconds)}
                    </td>
                    <td className="px-3 py-2.5 text-ink-secondary">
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
        </p>
        <div className="mt-3">
          <AchievementsGrid achievements={achievements} />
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
