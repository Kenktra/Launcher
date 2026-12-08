import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  ExternalLink,
  Gamepad2,
  Globe2,
  Play,
  Store,
  Users,
} from 'lucide-react';
import type { GameSummaryDto } from '@shared/contracts';
import { platformApi, type StudioPublicDto } from '@/api/platformApi';
import { CoverImage } from '@/components/ui/CoverImage';
import { formatDate } from '@/config/env';

function StudioGameGrid({ games }: { games: GameSummaryDto[] }) {
  if (games.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/12 px-4 py-10 text-center">
        <Gamepad2 className="mx-auto h-5 w-5 text-ink-muted" strokeWidth={1.6} />
        <p className="mt-2 text-xs text-ink-secondary">Aucun jeu publié pour ce studio.</p>
        <p className="mt-1 text-[11px] text-ink-muted">Les projets en vérification restent privés.</p>
      </div>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {games.map((game) => (
        <Link key={game.id} to={`/games/${game.slug}`} className="glass-card group overflow-hidden rounded-2xl">
          <div className="relative h-36 overflow-hidden">
            <CoverImage
              src={game.coverImageUrl}
              alt={game.title}
              fallbackTitle={game.title}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
            <span className="absolute left-3 top-3 rounded-full border border-white/20 bg-black/40 px-2 py-0.5 text-[10px] text-white backdrop-blur">
              {game.primaryCategory}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 p-3.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{game.title}</p>
              <p className="truncate text-[10px] text-ink-muted">{game.currentVersion}</p>
            </div>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-black">
              <Play className="h-3 w-3" strokeWidth={2.4} />
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function StudiosPage() {
  const [studios, setStudios] = useState<StudioPublicDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    platformApi
      .studios()
      .then(setStudios)
      .catch((err) => setError(err instanceof Error ? err.message : 'Annuaire indisponible'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">Annuaire</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Studios</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Les équipes qui conçoivent et publient les jeux de la plateforme. Chaque studio gère ses
            membres et ses projets dans son espace privé.
          </p>
        </div>
        <Link
          to="/studio"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast"
        >
          <Store className="h-4 w-4" /> Créer / gérer mon studio
        </Link>
      </header>

      {error ? (
        <div className="rounded-xl border border-red-400/25 bg-red-500/10 px-4 py-3 text-xs text-red-100">{error}</div>
      ) : null}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
          ))}
        </div>
      ) : studios.length === 0 ? (
        <div className="glass-card rounded-2xl px-5 py-12 text-center">
          <Store className="mx-auto h-6 w-6 text-ink-muted" strokeWidth={1.6} />
          <p className="mt-3 text-sm font-medium">Aucun studio public pour le moment</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-ink-muted">
            Les studios sont créés par les membres de la plateforme, puis visibles ici dès qu’ils
            publient un jeu validé.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {studios.map((studio) => (
            <Link
              key={studio.id}
              to={`/studios/${studio.slug}`}
              className="glass-card group overflow-hidden rounded-2xl"
            >
              <div className="relative h-28 overflow-hidden">
                <CoverImage
                  src={studio.bannerUrl || studio.logoUrl || ''}
                  alt=""
                  fallbackTitle={studio.name}
                  className="h-full w-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-black/10" />
                <div className="absolute bottom-3 left-4 flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-white/25 bg-black/40">
                    <CoverImage src={studio.logoUrl} alt={studio.name} fallbackTitle={studio.name} className="h-full w-full object-cover" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{studio.name}</p>
                    <p className="truncate font-mono text-[10px] text-white/60">@{studio.slug}</p>
                  </div>
                </div>
              </div>
              <div className="p-4">
                <p className="line-clamp-2 min-h-[32px] text-xs leading-relaxed text-ink-secondary">{studio.description}</p>
                <div className="mt-3 flex items-center justify-between text-[10px] text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Gamepad2 className="h-3 w-3" /> {studio.projects.length} jeu(x) publié(s)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3 w-3" /> {studio.membersCount} membre(s)
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function StudioDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [studio, setStudio] = useState<StudioPublicDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    platformApi
      .studio(slug)
      .then((data) => {
        if (!cancelled) setStudio(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Studio introuvable');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return <div className="h-72 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />;
  }

  if (error || !studio) {
    return (
      <div className="glass-card rounded-2xl px-6 py-12 text-center">
        <Store className="mx-auto h-6 w-6 text-ink-muted" strokeWidth={1.6} />
        <p className="mt-3 text-sm font-medium">Studio introuvable</p>
        <p className="mt-1 text-xs text-ink-muted">{error}</p>
        <Link to="/studios" className="mt-4 inline-flex items-center gap-1.5 text-xs text-accent hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Retour à l’annuaire
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="glass-frame overflow-hidden rounded-[26px] p-1.5">
        <div className="relative overflow-hidden rounded-[20px]">
          <div className="relative h-48 sm:h-60">
            <CoverImage
              src={studio.bannerUrl || studio.logoUrl || ''}
              alt=""
              fallbackTitle={studio.name}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-canvas)] via-black/40 to-black/10" />
            <Link
              to="/studios"
              className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/35 px-3 py-1.5 text-[11px] text-white backdrop-blur-md hover:bg-black/55"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Studios
            </Link>
          </div>
          <div className="relative -mt-14 flex flex-col gap-4 px-5 pb-6 sm:flex-row sm:items-end sm:justify-between sm:px-7">
            <div className="flex items-end gap-4">
              <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/25 bg-elevated shadow-2xl">
                <CoverImage src={studio.logoUrl} alt={studio.name} fallbackTitle={studio.name} className="h-full w-full object-cover" />
              </span>
              <div className="min-w-0 pb-1">
                <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{studio.name}</h1>
                <p className="font-mono text-xs text-ink-muted">@{studio.slug} · créé le {formatDate(studio.createdAt)}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {studio.websiteUrl ? (
                <a
                  href={studio.websiteUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/16 bg-white/[0.06] px-3 text-xs hover:bg-white/[0.12]"
                >
                  <Globe2 className="h-3.5 w-3.5" /> Site
                </a>
              ) : null}
              {studio.links.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/16 bg-white/[0.06] px-3 text-xs hover:bg-white/[0.12]"
                >
                  {link.label} <ArrowUpRight className="h-3 w-3" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="glass-card rounded-2xl p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold">Présentation</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
            {studio.presentation || studio.description}
          </p>
        </section>

        <section className="glass-card rounded-2xl p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Users className="h-4 w-4 text-accent" strokeWidth={1.9} /> Équipe
          </h2>
          {studio.isPublicMembers ? (
            <ul className="mt-3 space-y-2">
              {studio.members.map((member) => (
                <li key={member.userId} className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-white/[0.06] text-[10px] font-semibold">
                    {member.avatarUrl ? (
                      <CoverImage src={member.avatarUrl} alt="" fallbackTitle={member.displayName} className="h-full w-full object-cover" />
                    ) : (
                      member.displayName.slice(0, 2).toUpperCase()
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{member.displayName}</p>
                    <p className="truncate font-mono text-[10px] text-ink-muted">{member.role}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-ink-muted">
              Ce studio a choisi de ne pas afficher publiquement la composition de son équipe
              ({studio.membersCount} membre(s)).
            </p>
          )}
        </section>
      </div>

      {studio.news.length > 0 ? (
        <section className="glass-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold">Actualités</h2>
          <ul className="mt-3 space-y-3">
            {studio.news.map((news) => (
              <li key={news.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold">{news.title}</p>
                  <span className="font-mono text-[10px] text-ink-muted">{formatDate(news.createdAt)}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">{news.body}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Gamepad2 className="h-4 w-4 text-accent" strokeWidth={1.9} /> Jeux publiés
          </h2>
          <span className="font-mono text-[10px] text-ink-muted">{studio.projects.length}</span>
        </div>
        <div className="mt-4">
          <StudioGameGrid games={studio.projects} />
        </div>
      </section>

      {studio.links.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {studio.links.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/12 px-3 py-1.5 text-[11px] text-ink-secondary hover:text-ink-primary"
            >
              {link.label} <ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}
