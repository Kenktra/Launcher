import { useId } from 'react';
import {
  FLAME_LABELS,
  FLAME_THRESHOLDS,
  flameLevel,
  nextFlameThreshold,
} from './preferences';

/**
 * Une flamme par palier. Les couleurs suivent la progression de la série :
 * ambre, orange, corail, rouge, puis bleu et violet pour les séries rares.
 */
const FLAME_TIERS = [
  { outer: '#7c2d12', mid: '#f59e0b', core: '#fef3c7' },
  { outer: '#9a3412', mid: '#fb923c', core: '#ffedd5' },
  { outer: '#c2410c', mid: '#f97316', core: '#fef3c7' },
  { outer: '#9f1239', mid: '#f43f5e', core: '#ffe4e6' },
  { outer: '#7f1d1d', mid: '#ef4444', core: '#fee2e2' },
  { outer: '#1e3a8a', mid: '#38bdf8', core: '#e0f2fe' },
  { outer: '#4c1d95', mid: '#a78bfa', core: '#f5f3ff' },
] as const;

const SIZES = {
  xs: { box: 22, flame: 14, text: 'text-[10px]' },
  sm: { box: 30, flame: 20, text: 'text-[11px]' },
  md: { box: 44, flame: 30, text: 'text-sm' },
  lg: { box: 72, flame: 50, text: 'text-2xl' },
} as const;

export type FlameSize = keyof typeof SIZES;

interface FlameBadgeProps {
  streak: number;
  size?: FlameSize;
  showDays?: boolean;
  showLabel?: boolean;
  className?: string;
}

export function flameTier(streak: number) {
  const level = flameLevel(streak);
  return { level, tier: FLAME_TIERS[Math.max(0, level - 1)] ?? FLAME_TIERS[0] };
}

/**
 * Flamme animée de la série. Le SVG est décoratif ; le texte porte le sens.
 * Les animations sont coupées par la préférence « Réduire les animations ».
 */
export function FlameBadge({
  streak,
  size = 'sm',
  showDays = true,
  showLabel = false,
  className = '',
}: FlameBadgeProps) {
  const gradientId = useId().replace(/:/g, '');
  const { level, tier } = flameTier(streak);
  const dimensions = SIZES[size];
  const next = nextFlameThreshold(streak);
  const label = FLAME_LABELS[level];
  const active = streak > 0;

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${className}`}
      title={
        active
          ? `${label} · ${streak} jour${streak > 1 ? 's' : ''} de suite${next ? ` · prochain palier à ${next} jours` : ''}`
          : 'Aucune série en cours'
      }
    >
      <span
        className="flame-badge relative inline-flex shrink-0 items-center justify-center"
        style={{ width: dimensions.box, height: dimensions.box }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 64 64"
          width={dimensions.box}
          height={dimensions.box}
          role="presentation"
          focusable="false"
        >
          <defs>
            <radialGradient id={`flame-glow-${gradientId}`} cx="50%" cy="62%" r="52%">
              <stop offset="0%" stopColor={tier.mid} stopOpacity="0.55" />
              <stop offset="100%" stopColor={tier.mid} stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`flame-body-${gradientId}`} x1="50%" y1="100%" x2="50%" y2="0%">
              <stop offset="0%" stopColor={tier.mid} />
              <stop offset="70%" stopColor={tier.mid} />
              <stop offset="100%" stopColor={tier.core} />
            </linearGradient>
          </defs>
          {active ? (
            <>
              <circle
                className="flame-glow"
                cx="32"
                cy="38"
                r="26"
                fill={`url(#flame-glow-${gradientId})`}
              />
              <g className="flame-body">
                <path
                  d="M32 5c7 10 13 14 13 25a13 13 0 0 1-26 0c0-5 2-9 5-12 1 4 3 6 5 7-2-7 0-14 3-20Z"
                  fill={tier.outer}
                  opacity="0.85"
                />
                <path
                  d="M32 13c5 8 9 11 9 19a9 9 0 0 1-18 0c0-4 2-7 4-9 0 3 1 5 3 6-1-6 0-11 2-16Z"
                  fill={`url(#flame-body-${gradientId})`}
                />
              </g>
              <ellipse className="flame-core" cx="32" cy="44" rx="5.5" ry="8" fill={tier.core} />
              <circle className="flame-spark flame-spark-a" cx="22" cy="26" r="2" fill={tier.core} />
              <circle className="flame-spark flame-spark-b" cx="43" cy="20" r="1.6" fill={tier.mid} />
              <circle className="flame-spark flame-spark-c" cx="48" cy="33" r="1.3" fill={tier.core} />
            </>
          ) : (
            <path
              d="M32 10c6 9 11 12 11 21a11 11 0 0 1-22 0c0-4 2-8 4-10 1 3 2 5 4 6-1-6 0-12 3-17Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          )}
        </svg>
        {level >= 6 && active ? (
          <span aria-hidden="true" className="flame-aura" style={{ backgroundColor: tier.mid }} />
        ) : null}
      </span>
      {showDays ? (
        <span className={`font-semibold tabular-nums text-ink-primary ${dimensions.text}`}>
          {streak}
        </span>
      ) : null}
      {showLabel ? (
        <span className={`truncate text-ink-secondary ${dimensions.text}`}>{label}</span>
      ) : null}
    </span>
  );
}

/** Point d'entrée des paliers, pour les écrans qui affichent une échelle. */
export const FLAME_TIER_COLORS = FLAME_TIERS.map((tier) => tier.mid);
export const FLAME_LEVELS = FLAME_THRESHOLDS.length - 1;
