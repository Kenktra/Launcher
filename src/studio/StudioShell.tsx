import type { ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { STUDIO_APPS, useStudioStore, type StudioAppId } from './store';
import { STUDIO_ICONS } from './icons';

export function StudioGuard({ appId, children }: { appId: StudioAppId; children: ReactNode }) {
  const installed = useStudioStore((state) => state.installed[appId]);
  return installed ? <>{children}</> : <Navigate to="/studio" replace />;
}

export function StudioToolHeader({
  appId,
  actions,
}: {
  appId: StudioAppId;
  actions?: ReactNode;
}) {
  const app = STUDIO_APPS.find((entry) => entry.id === appId);
  if (!app) return null;
  const Icon = STUDIO_ICONS[app.id];
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <Link
          to="/studio"
          className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
          aria-label="Retour au Studio"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
            Studio <span className="text-ink-muted">/</span> {app.tagline}
          </p>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight text-ink-primary sm:text-2xl">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-accent">
              <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </span>
            {app.name}
            <span className="rounded-full border border-emerald-300/25 bg-emerald-300/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-200">
              inclus
            </span>
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-secondary">{app.description}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {actions}
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[10px] text-ink-muted">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" strokeWidth={1.8} aria-hidden="true" />
          v{app.version}
        </span>
      </div>
    </div>
  );
}
