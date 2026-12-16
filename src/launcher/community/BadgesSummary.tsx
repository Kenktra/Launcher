import { Link } from 'react-router-dom';
import { ArrowRight, Award } from 'lucide-react';
import { BADGE_BY_ID } from './badges';
import { useCommunityStore } from './store';
import { BadgeCard, SectionCard } from './ui';

/**
 * Résumé des badges réels du profil communautaire actif (badges automatiques
 * et distinctions manuelles), réutilisé dans la progression et les comptes.
 */
export function BadgesSummaryCard({
  title = 'Badges communautaires',
  description = 'Badges réels attribués par le moteur selon tes statistiques, ton ancienneté et tes distinctions. Gère ta vitrine dans ton profil.',
  limit = 6,
}: {
  title?: string;
  description?: string;
  limit?: number;
}) {
  const snapshot = useCommunityStore((state) => state.snapshot);
  const badges = snapshot?.me.badges ?? [];
  const visible = badges.slice(0, limit);
  return (
    <SectionCard
      title={title}
      description={description}
      actions={
        <Link
          to="/profile?tab=badges"
          className="inline-flex items-center gap-1 text-[0.6875rem] font-medium text-accent hover:underline"
        >
          <Award className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          Gérer mes badges
          <ArrowRight className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
        </Link>
      }
    >
      {!snapshot ? (
        <p className="text-xs text-ink-muted">Chargement des badges du profil…</p>
      ) : badges.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-3 py-6 text-center text-xs text-ink-muted">
          Aucun badge pour le moment. Consulte les conditions dans ton profil pour débloquer les
          premiers badges automatiques.
        </p>
      ) : (
        <>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((award) => {
              const definition = BADGE_BY_ID[award.badgeId];
              if (!definition) return null;
              return <BadgeCard key={award.badgeId} definition={definition} award={award} />;
            })}
          </div>
          {badges.length > visible.length ? (
            <Link
              to="/profile?tab=badges"
              className="mt-3 inline-flex text-[0.6875rem] font-medium text-accent hover:underline"
            >
              Voir les {badges.length} badges
            </Link>
          ) : null}
        </>
      )}
    </SectionCard>
  );
}
