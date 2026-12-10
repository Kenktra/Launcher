import type { ReactNode } from 'react';
import { HardDrive, Info, Lock, Server, ShieldAlert } from 'lucide-react';
import {
  LOCAL_PREVIEW_DESCRIPTION,
  SERVER_PENDING_DESCRIPTION,
  SERVER_PENDING_SHORT,
  SERVER_PENDING_TITLE,
} from '@/launcher/controlCenter/model';

export function PreviewBadge({ children = 'Aperçu local' }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/25 bg-amber-300/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-amber-100">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />
      {children}
    </span>
  );
}

export function ServerOnlyBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-ink-muted">
      <Server className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
      Serveur
    </span>
  );
}

export function ServerPendingNotice({
  title = SERVER_PENDING_TITLE,
  children,
  compact = false,
  className = '',
}: {
  title?: string;
  children?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      role="note"
      className={`rounded-2xl border border-amber-300/20 bg-amber-300/[0.055] ${compact ? 'px-4 py-3' : 'p-5'} ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-300/25 bg-amber-300/10 text-amber-200">
          <Server className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-amber-50">{title}</p>
          <p className={`mt-1 text-xs leading-relaxed text-amber-100/75 ${compact ? 'max-w-5xl' : ''}`}>
            {children ?? SERVER_PENDING_DESCRIPTION}
          </p>
        </div>
      </div>
    </div>
  );
}

export function LocalPreviewNotice({
  children = LOCAL_PREVIEW_DESCRIPTION,
  className = '',
}: {
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 ${className}`}>
      <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
      <p className="text-xs leading-relaxed text-ink-secondary">{children}</p>
    </div>
  );
}

export function PendingAction({
  label = 'Action serveur',
  hint = SERVER_PENDING_SHORT,
  className = '',
}: {
  label?: string;
  hint?: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex flex-col items-start gap-1 ${className}`}>
      <button
        type="button"
        disabled
        title={SERVER_PENDING_SHORT}
        className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.035] px-3 py-2 text-xs font-medium text-ink-muted opacity-80"
      >
        <Lock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        {label}
      </button>
      {hint ? <span className="text-[10px] text-ink-muted">{hint}</span> : null}
    </span>
  );
}

export function StatusPill({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'local' | 'pending' | 'danger';
  children: ReactNode;
}) {
  const classes =
    tone === 'local'
      ? 'border-emerald-300/20 bg-emerald-300/[0.08] text-emerald-100'
      : tone === 'pending'
        ? 'border-amber-300/20 bg-amber-300/[0.08] text-amber-100'
        : tone === 'danger'
          ? 'border-rose-300/20 bg-rose-300/[0.08] text-rose-100'
          : 'border-white/12 bg-white/[0.04] text-ink-secondary';
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${classes}`}>
      {children}
    </span>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className = '',
  as: Tag = 'section',
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  as?: 'section' | 'div' | 'article';
}) {
  return (
    <Tag className={`liquid-glass-panel rounded-2xl border border-white/12 bg-white/[0.04] p-5 ${className}`}>
      {title || description || actions ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? <h2 className="text-sm font-semibold text-ink-primary">{title}</h2> : null}
            {description ? <p className="mt-1 max-w-3xl text-xs leading-relaxed text-ink-secondary">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}

export function ControlPageHeader({
  title,
  description,
  aside,
}: {
  title: string;
  description: string;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-ink-primary">{title}</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-secondary">{description}</p>
      </div>
      {aside ? <div className="flex flex-wrap items-center gap-2">{aside}</div> : null}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  detail,
  source,
  icon,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  source: 'local' | 'server';
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/15 p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">{label}</span>
        {icon ?? (source === 'local' ? (
          <HardDrive className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
        ) : (
          <Server className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
        ))}
      </div>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${source === 'server' ? 'text-ink-muted' : 'text-ink-primary'}`}>
        {source === 'server' && value == null ? '—' : value}
      </p>
      {detail ? <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{detail}</p> : null}
    </div>
  );
}

export function ReadOnlyField({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2.5">
      <dt className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">{label}</dt>
      <dd className="mt-1 text-xs text-ink-primary">{value}</dd>
      {hint ? <p className="mt-1 text-[10px] leading-relaxed text-ink-muted">{hint}</p> : null}
    </div>
  );
}

export function InfoLine({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-secondary">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function SecurityLine({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-secondary">
      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-200/80" strokeWidth={1.8} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-xl border border-dashed border-white/12 px-4 py-8 text-center">
      <p className="text-sm font-medium text-ink-primary">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-muted">{description}</p>
    </div>
  );
}
