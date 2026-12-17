import { Zap } from 'lucide-react';
import { useLiteActive } from './store';

/** Indicateur discret du mode Lite actif. */
export function LiteBadge({ showLabel = true, className = '' }: { showLabel?: boolean; className?: string }) {
  const active = useLiteActive();
  if (!active) return null;
  return (
    <span
      data-testid="lite-indicator"
      aria-label="Mode Lite actif"
      title="Mode Lite actif : arrière-plans figés, flou réduit, widgets secondaires suspendus."
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-300/30 bg-emerald-300/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-100 ${className}`}
    >
      <Zap className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
      {showLabel ? 'Lite' : null}
    </span>
  );
}
