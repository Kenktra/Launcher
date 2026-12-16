import { useMemo, useState, type ReactNode } from 'react';
import {
  nextOnyxMessage,
  type OnyxContext,
  type OnyxExpression,
  type OnyxLine,
} from './onyxMessages';
import './onyx-mascot.css';

export type { OnyxExpression };

export type OnyxPose = 'float' | 'wave' | 'point' | 'hold' | 'scan';

const POSE_CLASS: Record<OnyxPose, string> = {
  float: '',
  wave: 'is-wave',
  point: 'is-point',
  hold: 'is-hold',
  scan: 'is-scan',
};

/**
 * Onyx, la mascotte officielle.
 * Petit cristal d'onyx facetté argenté, dérivé du logo : même hexagone, mêmes
 * reflets, même découpe « play ». Les expressions sont dessinées en vectoriel
 * pour rester nettes à toutes les tailles et respecter les thèmes.
 */
export function OnyxMascot({
  expression = 'neutral',
  pose = 'float',
  size = 96,
  animated = true,
  className = '',
  title,
  glow = false,
}: {
  expression?: OnyxExpression;
  pose?: OnyxPose;
  size?: number | string;
  animated?: boolean;
  className?: string;
  title?: string;
  glow?: boolean;
}) {
  const px = typeof size === 'number' ? `${size}px` : size;
  const eyeColor = '#f5f7fa';
  const coreColor = '#d7dde6';
  const eye = (x: number) => {
    switch (expression) {
      case 'happy':
      case 'success':
        return (
          <path
            d={`M${x - 8} 80 Q${x} 70 ${x + 8} 80`}
            fill="none"
            stroke={eyeColor}
            strokeWidth="4.6"
            strokeLinecap="round"
          />
        );
      case 'wink':
        return x > 80 ? (
          <path
            d={`M${x - 8} 80 Q${x} 70 ${x + 8} 80`}
            fill="none"
            stroke={eyeColor}
            strokeWidth="4.6"
            strokeLinecap="round"
          />
        ) : (
          <g className="onyx-eyes">
            <ellipse cx={x} cy="79" rx="5.2" ry="6.6" fill={eyeColor} />
            <circle cx={x - 1.4} cy="77.2" r="1.7" fill="#1a1d22" />
          </g>
        );
      case 'thinking':
        return x > 80 ? (
          <path
            d={`M${x - 7} 81 L${x + 7} 78`}
            fill="none"
            stroke={eyeColor}
            strokeWidth="4.6"
            strokeLinecap="round"
          />
        ) : (
          <g className="onyx-eyes">
            <ellipse cx={x} cy="79" rx="5" ry="6.4" fill={eyeColor} />
            <circle cx={x + 1.2} cy="76.6" r="1.6" fill="#1a1d22" />
          </g>
        );
      case 'alert':
        return (
          <g className="onyx-eyes">
            <circle cx={x} cy="78" r="6.6" fill={eyeColor} />
            <circle cx={x} cy="78.4" r="2.4" fill="#1a1d22" />
            <circle cx={x + 1.8} cy="75.8" r="1.1" fill="#ffffff" />
          </g>
        );
      case 'sleepy':
        return (
          <path
            d={`M${x - 7} 80 Q${x} 84 ${x + 7} 80`}
            fill="none"
            stroke={eyeColor}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        );
      default:
        return (
          <g className="onyx-eyes">
            <rect x={x - 4.8} y="71.5" width="9.6" height="14" rx="4.8" fill={eyeColor} />
            <circle cx={x + 0.8} cy="76.8" r="1.8" fill="#1a1d22" />
            <circle cx={x + 1.5} cy="75.6" r="0.7" fill="#ffffff" />
          </g>
        );
    }
  };

  const mouth = (() => {
    switch (expression) {
      case 'happy':
      case 'success':
        return <path d="M71 94 Q80 103 89 94" fill="none" stroke={coreColor} strokeWidth="3.2" strokeLinecap="round" />;
      case 'alert':
        return <ellipse cx="80" cy="96" rx="4.2" ry="4.6" fill="#0f1115" stroke={coreColor} strokeWidth="2.6" />;
      case 'thinking':
        return <path d="M74 97 Q80 94 86 97" fill="none" stroke={coreColor} strokeWidth="3" strokeLinecap="round" />;
      case 'sleepy':
        return <path d="M75 96 L85 96" fill="none" stroke={coreColor} strokeWidth="3" strokeLinecap="round" />;
      case 'wink':
        return <path d="M71 94 Q80 102 88 93" fill="none" stroke={coreColor} strokeWidth="3.2" strokeLinecap="round" />;
      default:
        return <path d="M73 94 Q80 100 87 94" fill="none" stroke={coreColor} strokeWidth="3.2" strokeLinecap="round" />;
    }
  })();

  const labelProps = title
    ? { role: 'img' as const, 'aria-label': title }
    : { 'aria-hidden': true as const };

  return (
    <svg
      viewBox="0 0 160 176"
      width={px}
      height={px}
      className={`onyx-mascot ${animated ? 'is-animated' : ''} ${POSE_CLASS[pose]} ${
        glow ? 'is-glowing' : ''
      } ${className}`}
      focusable="false"
      {...labelProps}
    >
      <defs>
        <linearGradient id="onyxBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a4049" />
          <stop offset="1" stopColor="#14161a" />
        </linearGradient>
        <linearGradient id="onyxFace" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#20242a" />
          <stop offset="1" stopColor="#0e1013" />
        </linearGradient>
        <linearGradient id="onyxSilverA" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbfcfd" />
          <stop offset="1" stopColor="#b9c1cc" />
        </linearGradient>
        <linearGradient id="onyxSilverB" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c6cdd7" />
          <stop offset="1" stopColor="#7b8490" />
        </linearGradient>
        <linearGradient id="onyxSilverC" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8b94a0" />
          <stop offset="1" stopColor="#4c545e" />
        </linearGradient>
        <linearGradient id="onyxArm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e8ecf1" />
          <stop offset="1" stopColor="#8d96a2" />
        </linearGradient>
        <radialGradient id="onyxAura" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="var(--accent-primary, #9fb4d4)" stopOpacity="0.28" />
          <stop offset="1" stopColor="var(--accent-primary, #9fb4d4)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {glow ? <circle cx="80" cy="86" r="76" fill="url(#onyxAura)" /> : null}
      <ellipse cx="80" cy="164" rx="38" ry="6" fill="#000000" opacity="0.3" />

      <g className="onyx-float">
        {/* Aura discrète */}
        <circle cx="80" cy="86" r="62" fill="url(#onyxAura)" opacity="0.55" />

        {/* Bras gauche */}
        <g className="onyx-arm onyx-arm-left">
          <path
            d="M31 92 C19 94 13 102 15 110 C17 118 27 119 34 112 Z"
            fill="url(#onyxArm)"
            stroke="#f5f7fa"
            strokeOpacity="0.35"
            strokeWidth="1.2"
          />
        </g>

        {/* Bras droit : repos, salut, maintien ou scan */}
        <g className="onyx-arm onyx-arm-right">
          {pose === 'wave' ? (
            <path
              d="M129 92 C142 84 148 70 144 56 C142 50 134 51 134 58 C135 68 130 78 122 84 Z"
              fill="url(#onyxArm)"
              stroke="#f5f7fa"
              strokeOpacity="0.4"
              strokeWidth="1.2"
            />
          ) : pose === 'point' ? (
            <path
              d="M128 94 C142 94 152 90 158 84 C161 81 158 76 153 78 L136 85 Z"
              fill="url(#onyxArm)"
              stroke="#f5f7fa"
              strokeOpacity="0.4"
              strokeWidth="1.2"
            />
          ) : pose === 'hold' ? (
            <>
              <path
                d="M128 94 C140 96 146 104 143 112 C140 119 130 118 124 110 Z"
                fill="url(#onyxArm)"
                stroke="#f5f7fa"
                strokeOpacity="0.35"
                strokeWidth="1.2"
              />
              <g className="onyx-held onyx-clipboard">
                <rect x="136" y="90" width="22" height="28" rx="4" fill="#1d2025" stroke="#c9d0da" strokeWidth="1.6" />
                <rect x="141" y="86.5" width="12" height="6" rx="2" fill="#c9d0da" />
                <path d="M141 100 H153 M141 105 H151 M141 110 H152" stroke="#e7ebf0" strokeWidth="1.6" strokeLinecap="round" />
              </g>
            </>
          ) : pose === 'scan' ? (
            <>
              <path
                d="M128 94 C138 96 144 104 141 110 C138 116 129 114 124 107 Z"
                fill="url(#onyxArm)"
                stroke="#f5f7fa"
                strokeOpacity="0.35"
                strokeWidth="1.2"
              />
              <g className="onyx-held onyx-magnifier">
                <circle cx="150" cy="104" r="10" fill="rgba(210,220,235,0.12)" stroke="#dbe2eb" strokeWidth="2.6" />
                <path d="M157 112 L165 121" stroke="#e8edf3" strokeWidth="3.4" strokeLinecap="round" />
              </g>
            </>
          ) : (
            <path
              d="M129 92 C141 94 147 102 145 110 C143 118 133 119 126 112 Z"
              fill="url(#onyxArm)"
              stroke="#f5f7fa"
              strokeOpacity="0.35"
              strokeWidth="1.2"
            />
          )}
        </g>

        {/* Coque hexagonale facettée */}
        <polygon points="80,10 140,44 140,112 80,148 20,112 20,44" fill="url(#onyxBody)" stroke="#dfe4ea" strokeWidth="2.4" strokeLinejoin="round" />
        <polygon points="20,44 80,10 80,42 40,62" fill="url(#onyxSilverA)" opacity="0.96" />
        <polygon points="80,10 140,44 120,62 80,42" fill="url(#onyxSilverB)" opacity="0.94" />
        <polygon points="20,44 40,62 40,108 20,112" fill="url(#onyxSilverB)" opacity="0.86" />
        <polygon points="140,44 140,112 120,108 120,62" fill="url(#onyxSilverC)" opacity="0.94" />
        <polygon points="140,112 80,148 80,122 120,108" fill="url(#onyxSilverA)" opacity="0.68" />
        <polygon points="20,112 40,108 80,122 80,148" fill="url(#onyxSilverC)" opacity="0.92" />

        {/* Plaque visage */}
        <polygon points="80,32 122,56 122,100 80,124 38,100 38,56" fill="url(#onyxFace)" stroke="rgba(255,255,255,0.16)" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M38 56 L80 32 L80 44 L50 61 Z" fill="#ffffff" opacity="0.08" />

        {/* Visage */}
        <g className="onyx-face">
          {eye(62)}
          {eye(98)}
          {mouth}
          <ellipse cx="50" cy="90" rx="5" ry="2.8" fill="#e7b9a4" opacity="0.22" />
          <ellipse cx="110" cy="90" rx="5" ry="2.8" fill="#e7b9a4" opacity="0.22" />
        </g>

        {/* Éclat play sur le front et petites étincelles selon l'expression */}
        <polygon points="74,15 74,29 86,22" fill="#ffffff" opacity="0.55" />
        {expression === 'success' ? (
          <g className="onyx-sparkles" fill="#f4f7fb">
            <path d="M12 26 l2.2 5 5 2.2 -5 2.2 -2.2 5 -2.2 -5 -5 -2.2 5 -2.2 z" opacity="0.9" />
            <path d="M146 22 l1.6 3.8 3.8 1.6 -3.8 1.6 -1.6 3.8 -1.6 -3.8 -3.8 -1.6 3.8 -1.6 z" opacity="0.8" />
          </g>
        ) : null}
        {expression === 'thinking' ? (
          <g className="onyx-dots" fill="#e8edf3" opacity="0.9">
            <circle cx="138" cy="34" r="2.4" />
            <circle cx="147" cy="27" r="1.8" />
            <circle cx="154" cy="21" r="1.2" />
          </g>
        ) : null}
        {expression === 'alert' ? (
          <path d="M140 28 Q147 18 154 28" fill="none" stroke="#f1d38a" strokeWidth="2.6" strokeLinecap="round" className="onyx-alert-mark" />
        ) : null}
        {expression === 'sleepy' ? (
          <g className="onyx-z" fill="#dfe5ee" fontFamily="system-ui, sans-serif" fontWeight="700">
            <text x="140" y="34" fontSize="12">z</text>
            <text x="150" y="22" fontSize="9">z</text>
          </g>
        ) : null}

        {/* Reflet bas du cristal */}
        <path d="M46 118 L80 136 L114 118" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function pickLine(context: OnyxContext, vars?: Record<string, string | number>): OnyxLine {
  return nextOnyxMessage(context, vars);
}

/** Message contextuel avec la mascotte (une seule prise par montage). */
export function OnyxBubble({
  context,
  vars,
  expression,
  pose = 'float',
  size = 64,
  compact = false,
  className = '',
  actions,
  label = 'Onyx',
}: {
  context: OnyxContext;
  vars?: Record<string, string | number>;
  expression?: OnyxExpression;
  pose?: OnyxPose;
  size?: number;
  compact?: boolean;
  className?: string;
  actions?: ReactNode;
  label?: string;
}) {
  const [line] = useState<OnyxLine>(() => pickLine(context, vars));
  const shownExpression = expression ?? line.expression;
  const shownPose: OnyxPose =
    pose !== 'float' ? pose : shownExpression === 'happy' || shownExpression === 'success' ? 'wave' : 'float';
  return (
    <div
      data-onyx-context={context}
      className={`flex items-start gap-3 ${compact ? 'gap-2.5' : ''} ${className}`}
    >
      <OnyxMascot
        expression={shownExpression}
        pose={shownPose}
        size={size}
        className="mt-0.5 shrink-0 drop-shadow-[0_8px_20px_rgba(0,0,0,0.35)]"
      />
      <div
        className={`relative min-w-0 flex-1 rounded-2xl border border-white/12 bg-white/[0.045] backdrop-blur-sm ${
          compact ? 'px-3 py-2' : 'px-3.5 py-3'
        }`}
      >
        <span
          aria-hidden="true"
          className="absolute -left-1.5 top-5 h-3 w-3 rotate-45 border-b border-l border-white/12 bg-[#20232a]/90"
        />
        <p className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-ink-muted">{label}</p>
        <p className={`mt-0.5 leading-snug text-ink-primary ${compact ? 'text-xs' : 'text-sm'}`}>{line.text}</p>
        {actions ? <div className="mt-2 flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

/** Variante compacte sur une ligne, pour les en-têtes de page. */
export function OnyxHint({
  context,
  vars,
  expression,
  pose = 'float',
  size = 40,
  className = '',
}: {
  context: OnyxContext;
  vars?: Record<string, string | number>;
  expression?: OnyxExpression;
  pose?: OnyxPose;
  size?: number;
  className?: string;
}) {
  const [line] = useState<OnyxLine>(() => pickLine(context, vars));
  return (
    <p
      data-onyx-context={context}
      className={`inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-0.5 pl-1 pr-3 text-xs text-ink-secondary ${className}`}
    >
      <OnyxMascot expression={expression ?? line.expression} pose={pose} size={size} animated={false} className="-my-1 shrink-0" />
      <span className="min-w-0 truncate">
        <span className="font-semibold text-ink-primary">Onyx</span>
        <span className="text-ink-muted"> · </span>
        {line.text}
      </span>
    </p>
  );
}

/** Ligne contextuelle réutilisable dans les composants non visuels. */
export function useOnyxLine(
  context: OnyxContext,
  vars?: Record<string, string | number>,
): OnyxLine {
  const key = JSON.stringify(vars ?? {});
  return useMemo(() => pickLine(context, vars), [context, key]); // eslint-disable-line react-hooks/exhaustive-deps
}
