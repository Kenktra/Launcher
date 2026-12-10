import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  Github,
  HardDrive,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '@/launcher/components';
import { STUDIO_APPS, STUDIO_RELEASES_URL, useStudioStore } from './store';
import { STUDIO_ICONS } from './icons';

export function StudioPage() {
  const installed = useStudioStore((state) => state.installed);
  const uninstall = useStudioStore((state) => state.uninstall);
  const reinstall = useStudioStore((state) => state.reinstall);
  const open = useStudioStore((state) => state.open);
  const installedCount = STUDIO_APPS.filter((app) => installed[app.id]).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Studio"
        description="Quatre outils de création sont inclus dans l'installateur. Ils fonctionnent hors ligne. Les projets 3D, photo et code restent sur cet appareil."
        actions={
          <a
            href={STUDIO_RELEASES_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
          >
            <Github className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            GitHub
            <ArrowUpRight className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
          </a>
        }
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            <Sparkles className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Applications
          </p>
          <p className="mt-1 text-lg font-semibold text-ink-primary">
            {installedCount} / {STUDIO_APPS.length} installées
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">Les quatre outils sont fournis avec l'app.</p>
        </div>
        <div className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            <HardDrive className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Hors ligne
          </p>
          <p className="mt-1 text-lg font-semibold text-ink-primary">Aucun téléchargement</p>
          <p className="mt-0.5 text-[11px] text-ink-muted">Les moteurs sont dans l'installateur.</p>
        </div>
        <div className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            <Download className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Réinstallation
          </p>
          <p className="mt-1 text-lg font-semibold text-ink-primary">Version embarquée</p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Utilise la version GameLauncher publiée sur GitHub.
          </p>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {STUDIO_APPS.map((app) => {
          const Icon = STUDIO_ICONS[app.id];
          const isInstalled = installed[app.id];
          return (
            <article
              key={app.id}
              className={`liquid-glass-panel relative overflow-hidden rounded-2xl border p-4 ${
                isInstalled ? 'border-white/12 bg-white/[0.04]' : 'border-dashed border-white/15 bg-white/[0.015]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-accent/10 text-accent">
                    <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">{app.tagline}</p>
                    <h2 className="mt-0.5 text-base font-semibold text-ink-primary">{app.name}</h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">v{app.version} · inclus dans l'installateur</p>
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                    isInstalled
                      ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200'
                      : 'border-white/12 bg-white/[0.04] text-ink-muted'
                  }`}
                >
                  {isInstalled ? (
                    <CheckCircle2 className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <RotateCcw className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  )}
                  {isInstalled ? 'Installée' : 'Désinstallée'}
                </span>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-ink-secondary">{app.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {app.capabilities.map((capability) => (
                  <span
                    key={capability}
                    className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-ink-muted"
                  >
                    {capability}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {isInstalled ? (
                  <>
                    <Link
                      to={app.route}
                      onClick={() => open(app.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                    >
                      Ouvrir {app.shortName}
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Désinstaller ${app.name} ? Les projets et réglages de cet outil sur cet appareil seront effacés.`,
                          )
                        ) {
                          uninstall(app.id);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:border-red-300/30 hover:bg-red-400/10 hover:text-red-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      Désinstaller
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => reinstall(app.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                    Réinstaller
                  </button>
                )}
                <a
                  href={STUDIO_RELEASES_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto inline-flex items-center gap-1 text-[10px] text-ink-muted transition-colors hover:text-ink-primary"
                >
                  Notes de version
                  <ArrowUpRight className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                </a>
              </div>
            </article>
          );
        })}
      </div>

      <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
          <RotateCcw className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
          Désinstallation et réinstallation
        </h2>
        <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-secondary">
          <p>
            « Désinstaller » masque l'outil et efface ses projets locaux. « Réinstaller » restaure
            immédiatement la version incluse dans l'application.
          </p>
          <p>
            Une nouvelle version de chaque atelier arrive avec la release GameLauncher publiée sur
            GitHub. Le bouton GitHub ouvre les releases ; le code source et les installateurs
            Windows y sont disponibles.
          </p>
        </div>
      </section>
    </div>
  );
}
