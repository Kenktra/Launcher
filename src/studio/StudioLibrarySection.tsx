import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { STUDIO_APPS, useStudioStore, type StudioAppId } from './store';
import { STUDIO_ICONS } from './icons';
import { STUDIO_COVERS } from './covers';

/** Les quatre ateliers créatifs, visibles directement dans la bibliothèque. */
export function StudioLibrarySection() {
  const installed = useStudioStore((state) => state.installed);
  const open = useStudioStore((state) => state.open);
  const order: StudioAppId[] = ['video', 'photo', 'model', 'code'];
  const apps = STUDIO_APPS.filter((app) => installed[app.id]).sort(
    (left, right) => order.indexOf(left.id) - order.indexOf(right.id),
  );
  if (apps.length === 0) return null;

  return (
    <section aria-labelledby="studio-library-title" className="mb-6">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id="studio-library-title"
            className="text-base font-semibold tracking-tight text-ink-primary"
          >
            Ateliers créatifs
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Montage vidéo, retouche photo, 3D et code. Inclus et hors ligne.
          </p>
        </div>
        <Link
          to="/studio"
          className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink-primary"
        >
          Tout le Studio
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {apps.map((app) => {
          const Icon = STUDIO_ICONS[app.id];
          return (
            <Link
              key={app.id}
              to={app.route}
              onClick={() => open(app.id)}
              className="group relative overflow-hidden rounded-2xl border border-white/12 bg-surface/80 outline-none transition-colors hover:border-white/25 focus-visible:ring-2 focus-visible:ring-accent/60"
            >
              <div className="relative aspect-[16/9] overflow-hidden bg-black/40">
                <img
                  src={STUDIO_COVERS[app.id]}
                  alt={`${app.name} : ${app.tagline}`}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                <span className="absolute left-2.5 top-2.5 inline-flex max-w-[calc(100%-1.25rem)] items-center gap-1 rounded-md border border-white/15 bg-black/45 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white/85 backdrop-blur-sm">
                  <Icon className="h-3 w-3 shrink-0" strokeWidth={1.9} aria-hidden="true" />
                  <span className="truncate">{app.tagline}</span>
                </span>
                <div className="absolute inset-x-2.5 bottom-2.5 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white drop-shadow">
                      {app.name}
                    </p>
                    <p
                      className="mt-0.5 truncate text-[11px] text-white/75"
                      title={app.capabilities.join(' · ')}
                    >
                      v{app.version} · {app.capabilities.slice(0, 2).join(' · ')}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-sm transition-colors group-hover:bg-white/20">
                    Ouvrir
                    <ArrowUpRight className="h-3 w-3" strokeWidth={1.9} aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
