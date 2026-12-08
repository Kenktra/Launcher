import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Gamepad2,
  Globe2,
  Layers,
  LockKeyhole,
  Monitor,
  Palette,
  Play,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  UploadCloud,
} from 'lucide-react';
import type { GameSummaryDto } from '@shared/contracts';
import { platformApi, type LandingPayload } from '@/api/platformApi';
import { CoverImage } from '@/components/ui/CoverImage';
import { LiquidGlassBackground } from '@/components/ui/LiquidGlassBackground';
import { detectDevice } from '@/lib/device';
import { useAuthStore } from '@/stores/authStore';

const FEATURES = [
  {
    icon: LockKeyhole,
    title: 'Accès maîtrisé',
    body: 'Un compte, une session sécurisée, des permissions vérifiées côté serveur à chaque requête.',
  },
  {
    icon: Layers,
    title: 'Studio intégré',
    body: 'Créez votre équipe, définissez les rôles internes et pilotez vos projets au même endroit.',
  },
  {
    icon: UploadCloud,
    title: 'Publication guidée',
    body: 'Un assistant en sept étapes, sauvegarde automatique, contrôle des fichiers et empreintes SHA-256.',
  },
  {
    icon: ShieldCheck,
    title: 'Validation humaine',
    body: 'Aucun jeu ne devient public sans la décision explicite du propriétaire de la plateforme.',
  },
];

export function LandingPage() {
  const user = useAuthStore((s) => s.user);
  const [landing, setLanding] = useState<LandingPayload | null>(null);

  useEffect(() => {
    let cancelled = false;
    platformApi
      .landing()
      .then((data) => {
        if (!cancelled) setLanding(data);
      })
      .catch(() => {
        /* le contenu local reste affiché */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const device = useMemo(
    () =>
      detectDevice(
        typeof navigator === 'undefined' ? '' : navigator.userAgent,
        { maxTouchPoints: typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints },
      ),
    [],
  );
  const DeviceIcon = device.isMobile || device.isTablet ? Smartphone : device.isDesktop ? Monitor : Globe2;

  const featured = landing?.featuredGames?.slice(0, 3) ?? [];
  const isMobileDevice = device.isMobile || device.isTablet;

  return (
    <div className="relative min-h-screen overflow-hidden bg-canvas text-ink-primary">
      <LiquidGlassBackground />

      <div className="relative z-10 mx-auto w-full max-w-[1480px] px-4 pb-16 pt-4 sm:px-6 lg:px-10">
        {/* Navigation flottante */}
        <header className="glass-pill sticky top-4 z-30 mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full border border-white/20 px-3 py-2.5 sm:px-4">
          <Link to="/welcome" className="flex items-center gap-2.5 pl-1">
            <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/30 bg-white/[0.08]">
              <CoverImage
                src="/assets/covers/logo-mark.png"
                alt="GameLauncher"
                fallbackTitle="GL"
                className="h-full w-full object-cover"
              />
            </span>
            <span className="hidden text-sm font-semibold tracking-tight sm:block">GameLauncher</span>
          </Link>

          <nav aria-label="Navigation publique" className="hidden items-center gap-1 md:flex">
            {[
              ['Découvrir', '/discover'],
              ['Studios', '/studios'],
              ['Fonctionnalités', '#fonctionnalites'],
              ['Accès', '#acces'],
            ].map(([label, href]) =>
              href.startsWith('/') ? (
                <Link
                  key={label}
                  to={href}
                  className="rounded-full px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
                >
                  {label}
                </Link>
              ) : (
                <a
                  key={label}
                  href={href}
                  className="rounded-full px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
                >
                  {label}
                </a>
              ),
            )}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to={user ? '/profile' : '/login'}
              className="hidden rounded-full px-3.5 py-2 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary sm:inline-flex"
            >
              {user ? 'Mon compte' : 'Se connecter'}
            </Link>
            <Link
              to={user ? '/home' : '/launcher'}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition-transform hover:-translate-y-px"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={2.2} />
              {user ? 'Ouvrir le launcher' : 'Télécharger / ouvrir'}
            </Link>
          </div>
        </header>

          {/* Navigation mobile : liens essentiels toujours accessibles */}
          <nav aria-label="Navigation publique mobile" className="mt-2 flex items-center gap-1 overflow-x-auto pb-1 md:hidden">
            {[
              ['Découvrir', '/discover'],
              ['Studios', '/studios'],
              ['Launcher', '/launcher'],
              ['Fonctionnalités', '#fonctionnalites'],
              ['Accès', '#acces'],
              ['Connexion', '/login'],
            ].map(([label, href]) =>
              href.startsWith('/') ? (
                <Link
                  key={label}
                  to={href}
                  className="shrink-0 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] text-ink-secondary backdrop-blur-md transition-colors hover:bg-white/[0.1] hover:text-ink-primary"
                >
                  {label}
                </Link>
              ) : (
                <a
                  key={label}
                  href={href}
                  className="shrink-0 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] text-ink-secondary backdrop-blur-md transition-colors hover:bg-white/[0.1] hover:text-ink-primary"
                >
                  {label}
                </a>
              ),
            )}
          </nav>

        {/* Hero */}
        <section className="mt-12 grid items-center gap-10 lg:mt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          <div className="space-y-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-3.5 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink-secondary backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-accent" strokeWidth={1.9} />
              {landing?.platform.version ?? 'Liquid Glass Edition'}
            </span>

            <h1 className="max-w-2xl text-balance text-4xl font-semibold leading-[1.04] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
              Vos jeux, votre studio,
              <span className="block text-ink-secondary">dans un seul launcher.</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-ink-secondary sm:text-base">
              Découvrez des jeux indépendants, suivez votre progression et publiez vos créations.
              Chaque mise en ligne est vérifiée avant d’apparaître dans le catalogue public.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to={user ? '/home' : '/launcher'}
                className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-contrast shadow-lg transition-transform hover:-translate-y-0.5"
              >
                <Gamepad2 className="h-4 w-4" strokeWidth={2} />
                {user ? 'Continuer dans le launcher' : 'Télécharger ou ouvrir le launcher'}
              </Link>
              <Link
                to="/discover"
                className="inline-flex items-center gap-2 rounded-full border border-white/22 bg-white/[0.06] px-5 py-3 text-sm font-medium text-ink-primary backdrop-blur-md transition-colors hover:bg-white/[0.12]"
              >
                <Globe2 className="h-4 w-4 text-ink-secondary" strokeWidth={1.9} />
                Parcourir les jeux
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} />
                Compte unique, sessions contrôlées
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} />
                Aucune publication automatique
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} />
                Web, Windows, Linux, macOS
              </span>
            </div>
          </div>

          {/* Aperçu vitrine */}
          <div className="relative">
            <div className="pointer-events-none absolute -inset-10 -z-10 rounded-[3rem] bg-[radial-gradient(60%_60%_at_50%_40%,var(--accent-soft),transparent_70%)] blur-2xl" />
            <div className="glass-frame rounded-[28px] p-3 sm:p-4">
              <div className="glass-panel relative overflow-hidden rounded-[22px] p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-white/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                  </div>
                  <span className="rounded-full border border-white/16 bg-black/20 px-2.5 py-1 font-mono text-[10px] text-ink-secondary">
                    LANCER · {device.label.toUpperCase()}
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold tracking-tight">Reprendre une session</h2>
                    <span className="shrink-0 rounded-full bg-white/90 px-3 py-1 text-[10px] font-semibold text-black">
                      Recommandé
                    </span>
                  </div>

                  {featured.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/16 px-4 py-8 text-center">
                      <Gamepad2 className="mx-auto h-5 w-5 text-ink-muted" strokeWidth={1.6} />
                      <p className="mt-2 text-xs font-medium">Le catalogue ouvre bientôt</p>
                      <p className="mt-1 text-[10px] text-ink-muted">
                        Les jeux apparaissent après validation du Super Admin.
                      </p>
                    </div>
                  ) : featured.length === 1 ? (
                    <div className="relative overflow-hidden rounded-2xl border border-white/14">
                      <CoverImage
                        src={featured[0].coverImageUrl}
                        alt={featured[0].title}
                        fallbackTitle={featured[0].title}
                        className="h-44 w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2.5">
                      {featured.map((game, index) => (
                        <div
                          key={game.slug}
                          className={`relative overflow-hidden rounded-2xl border border-white/14 ${
                            index === 0 ? 'col-span-2 row-span-2' : ''
                          }`}
                        >
                          <CoverImage
                            src={game.coverImageUrl}
                            alt={game.title}
                            fallbackTitle={game.title}
                            className={`w-full object-cover ${index === 0 ? 'h-40' : 'h-[76px]'}`}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                          {index !== 0 ? (
                            <div className="absolute inset-x-0 bottom-0 p-2">
                              <p className="truncate text-[10px] font-semibold text-white">{game.title}</p>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}

                  {featured.length > 0 ? (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">{featured[0].title}</p>
                        <p className="truncate text-[10px] text-ink-muted">{featured[0].developerName}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[10px] font-semibold text-black">
                        <Play className="h-3 w-3" strokeWidth={2.4} />
                        Jouer
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Chiffres */}
        <section className="mt-10 grid grid-cols-3 gap-2 sm:mt-12 sm:gap-3">
          {[
            { label: 'Jeux publiés', value: landing?.counts.publishedGames ?? 0 },
            { label: 'Studios actifs', value: landing?.counts.studios ?? 0 },
            { label: 'Membres', value: landing?.counts.players ?? 0 },
          ].map((stat) => (
            <div key={stat.label} className="glass-card rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4">
              <p className="font-mono text-xl font-semibold tabular-nums sm:text-2xl">{stat.value}</p>
              <p className="mt-0.5 text-[10px] leading-tight text-ink-secondary sm:text-xs">{stat.label}</p>
            </div>
          ))}
        </section>

        {/* Fonctionnalités */}
        <section id="fonctionnalites" className="mt-16 scroll-mt-24">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">La plateforme</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Une expérience pensée de bout en bout
              </h2>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-ink-secondary">
              Du premier lancement à la mise en ligne d’un jeu, chaque étape est cadrée par des règles serveur.
            </p>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article key={feature.title} className="glass-card group rounded-2xl p-5">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/16 bg-white/[0.07]">
                    <Icon className="h-4.5 w-4.5 text-accent" strokeWidth={1.8} />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold">{feature.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{feature.body}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Jeux */}
        <section className="mt-16">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">Catalogue public</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Jeux à découvrir</h2>
            </div>
            <Link
              to="/discover"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
            >
              Tout voir <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {featured.length === 0 ? (
            <div className="glass-card mt-6 rounded-2xl px-5 py-10 text-center">
              <Gamepad2 className="mx-auto h-5 w-5 text-ink-muted" strokeWidth={1.6} />
              <p className="mt-2 text-xs font-medium">Aucun jeu publié pour l’instant</p>
              <p className="mt-1 text-[11px] text-ink-muted">
                Les créateurs soumettent leurs jeux ; ils apparaissent ici après validation.
              </p>
            </div>
          ) : (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((game) => (
              <Link
                key={game.slug}
                to={`/games/${game.slug}`}
                className="glass-card group min-w-0 overflow-hidden rounded-2xl"
              >
                <div className="relative h-40 overflow-hidden">
                  <CoverImage
                    src={game.coverImageUrl}
                    alt={game.title}
                    fallbackTitle={game.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  <span className="absolute left-3 top-3 rounded-full border border-white/25 bg-black/40 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-md">
                    {game.primaryCategory}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold">{game.title}</h3>
                    <p className="mt-0.5 truncate text-[11px] text-ink-secondary">{game.developerName}</p>
                  </div>
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black transition-transform group-hover:scale-105">
                    <Play className="h-3.5 w-3.5" strokeWidth={2.3} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
          )}
        </section>

        {/* Studios */}
        <section className="mt-16">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">Créateurs</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Studios de la plateforme</h2>
            </div>
            <Link to="/studios" className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline">
              Annuaire <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {(landing?.studios?.length ?? 0) === 0 ? (
            <div className="glass-card mt-6 rounded-2xl px-5 py-10 text-center">
              <Store className="mx-auto h-5 w-5 text-ink-muted" strokeWidth={1.6} />
              <p className="mt-2 text-xs font-medium">Aucun studio public</p>
              <p className="mt-1 text-[11px] text-ink-muted">Créez le vôtre depuis l’espace studio.</p>
            </div>
          ) : (
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {landing!.studios.map((studio) => (
              <Link
                key={studio.slug}
                to={`/studios/${studio.slug}`}
                className="glass-card flex min-w-0 items-center gap-3 rounded-2xl p-4 sm:gap-4"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/16 bg-white/[0.06]">
                  <CoverImage
                    src={studio.logoUrl}
                    alt={studio.name}
                    fallbackTitle={studio.name}
                    className="h-full w-full object-cover"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold">{studio.name}</h3>
                  <p className="truncate text-[11px] text-ink-secondary">{studio.description}</p>
                </div>
                <span className="shrink-0 rounded-full border border-white/14 px-2.5 py-1 font-mono text-[10px] text-ink-secondary">
                  {studio.gamesCount} jeu{studio.gamesCount > 1 ? 'x' : ''}
                </span>
              </Link>
            ))}
          </div>
          )}
        </section>

        {/* Accès / appareil */}
        <section id="acces" className="mt-16 scroll-mt-24">
          <div className="glass-frame rounded-[28px] p-2">
            <div className="glass-panel relative overflow-hidden rounded-[22px] px-6 py-9 sm:px-10 sm:py-12">
              <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,var(--accent-soft),transparent_65%)] blur-2xl" />
              <div className="relative grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
                <div className="space-y-4">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-3 py-1.5 text-[11px] text-ink-secondary">
                    <DeviceIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    Détecté : {device.label} · {device.browser}
                  </span>
                  <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                    Entrez dans le launcher
                  </h2>
                  <p className="max-w-lg text-sm leading-relaxed text-ink-secondary">
                    {isMobileDevice
                      ? 'La version mobile s’ouvre dans votre navigateur : aucune installation n’est requise. Ajoutez-la à votre écran d’accueil pour la retrouver en un geste.'
                      : 'Le launcher s’ouvre dans votre navigateur en un clic. Si un installateur signé est publié pour votre système, la page d’accès vous le propose avec sa taille et son empreinte SHA-256.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      to={user ? '/home' : '/launcher'}
                      className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-transform hover:-translate-y-0.5"
                    >
                      {isMobileDevice ? (
                        <Smartphone className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                      )}
                      {isMobileDevice ? 'Ouvrir la version mobile' : 'Choisir mon accès'}
                    </Link>
                    <Link
                      to="/launcher#installateurs"
                      className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-5 py-3 text-sm font-medium text-ink-primary transition-colors hover:bg-white/[0.12]"
                    >
                      <Download className="h-4 w-4 text-ink-secondary" strokeWidth={1.9} aria-hidden="true" />
                      {isMobileDevice ? 'Voir les installateurs de bureau' : 'Télécharger le client de bureau'}
                    </Link>
                  </div>
                </div>

                <div className="grid gap-2.5">
                  {[
                    { icon: Store, label: 'Créer mon studio', hint: 'Rôles internes et projets' },
                    { icon: UploadCloud, label: 'Publier un jeu', hint: 'Assistant en 7 étapes' },
                    { icon: Palette, label: '8 thèmes Liquid Glass', hint: 'Silver, Cyan, Crimson…' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className="flex items-center gap-3 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-3"
                      >
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/14 bg-white/[0.07]">
                          <Icon className="h-4 w-4 text-accent" strokeWidth={1.8} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium">{item.label}</p>
                          <p className="truncate text-[10px] text-ink-muted">{item.hint}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        <footer className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-[11px] text-ink-muted sm:flex-row">
          <p>© {new Date().getFullYear()} GameLauncher — plateforme gaming indépendante.</p>
          <div className="flex items-center gap-4">
            <Link to="/discover" className="hover:text-ink-primary">Catalogue</Link>
            <Link to="/studios" className="hover:text-ink-primary">Studios</Link>
            <Link to="/login" className="hover:text-ink-primary">Connexion</Link>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" /> Permissions serveur
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
