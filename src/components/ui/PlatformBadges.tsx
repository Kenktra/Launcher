import { Cpu, Globe, Laptop, Monitor, Terminal } from 'lucide-react';
import type { PublicationStatus, RuntimeKind, TargetPlatform } from '@shared/types';

const PLATFORM_META: Record<TargetPlatform, { label: string; Icon: typeof Monitor }> = {
  windows: { label: 'Windows', Icon: Monitor },
  linux: { label: 'Linux', Icon: Terminal },
  macos: { label: 'macOS', Icon: Laptop },
  web: { label: 'Web', Icon: Globe },
};

export function PlatformBadges({
  platforms,
  compact = false,
}: {
  platforms: TargetPlatform[];
  compact?: boolean;
}) {
  if (!platforms || platforms.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
      {platforms.map((platform, idx) => {
        const meta = PLATFORM_META[platform] ?? { label: platform, Icon: Cpu };
        const Icon = meta.Icon;
        return (
          <span key={platform} className="inline-flex items-center gap-1.5">
            {idx > 0 ? <span aria-hidden="true" className="text-ink-muted">·</span> : null}
            <Icon className="h-3 w-3 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
            {compact ? <span className="sr-only">{meta.label}</span> : <span>{meta.label}</span>}
          </span>
        );
      })}
    </div>
  );
}

export function DemoBadge({ isDemo }: { isDemo?: boolean }) {
  if (!isDemo) return null;
  return (
    <span
      title="Contenu de démonstration pré-chargé conformément au contrat de développement"
      className="inline-flex items-center rounded-md border border-white/22 bg-black/55 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-200 backdrop-blur-md"
    >
      [DÉMO]
    </span>
  );
}

const STATUS_STYLES: Record<PublicationStatus, { label: string; classes: string }> = {
  Draft: { label: 'Brouillon', classes: 'border-white/15 bg-white/[0.06] text-zinc-300' },
  Validating: { label: 'Validation', classes: 'border-white/20 bg-white/[0.08] text-zinc-200' },
  PendingReview: {
    label: 'En attente de modération',
    classes: 'border-white/25 bg-white/[0.10] text-zinc-200',
  },
  Rejected: { label: 'Refusé', classes: 'border-white/15 bg-black/40 text-zinc-400' },
  Approved: { label: 'Approuvé', classes: 'border-white/28 bg-white/[0.12] text-zinc-100' },
  Published: { label: 'Publié', classes: 'border-white/35 bg-white/30 text-ink-primary' },
  Suspended: { label: 'Suspendu', classes: 'border-white/15 bg-black/45 text-zinc-400' },
  Archived: { label: 'Archivé', classes: 'border-white/10 bg-black/35 text-zinc-500' },
};

export function PublicationStatusBadge({ status }: { status: PublicationStatus | string }) {
  const meta = STATUS_STYLES[status as PublicationStatus] ?? {
    label: status,
    classes: 'border-border-subtle bg-elevated text-ink-secondary',
  };
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium backdrop-blur-sm ${meta.classes}`}>
      {meta.label}
    </span>
  );
}

export function RuntimeBadge({ runtime }: { runtime: RuntimeKind | string }) {
  return (
    <span className="inline-flex items-center rounded-md border border-white/15 bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
      {runtime}
    </span>
  );
}
