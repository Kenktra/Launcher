import { useMemo, useState, type ReactNode } from 'react';
import {
  nextOnyxMessage,
  type OnyxContext,
  type OnyxExpression,
  type OnyxLine,
} from './onyxMessages';
import './onyx-mascot.css';

export type { OnyxExpression };

/** Anciens noms conservés comme alias pour ne casser aucun appel existant. */
export type OnyxExpressionInput =
  | OnyxExpression
  | 'happy'
  | 'success'
  | 'alert'
  | 'sleepy'
  | 'wink';

export type OnyxPose =
  | 'standing'
  | 'sitting'
  | 'waving'
  | 'pointing'
  | 'download'
  | 'presenting'
  | 'error'
  | 'celebrate'
  | 'loading';

export type OnyxPoseInput = OnyxPose | 'float' | 'wave' | 'point' | 'hold' | 'scan';

export type OnyxAnimation =
  | 'idle'
  | 'blink'
  | 'interact'
  | 'appear'
  | 'transition'
  | 'welcome'
  | 'success'
  | 'waiting'
  | 'none';

const EXPRESSION_ALIASES: Record<string, OnyxExpression> = {
  happy: 'content',
  success: 'proud',
  alert: 'surprised',
  sleepy: 'tired',
  wink: 'content',
};

const POSE_ALIASES: Record<string, OnyxPose> = {
  float: 'standing',
  wave: 'waving',
  point: 'pointing',
  hold: 'download',
  scan: 'presenting',
};

export function normalizeExpression(value: OnyxExpressionInput | string): OnyxExpression {
  return EXPRESSION_ALIASES[value] ?? (value as OnyxExpression);
}

export function normalizePose(value: OnyxPoseInput | string): OnyxPose {
  return POSE_ALIASES[value] ?? (value as OnyxPose);
}

const BLACK = '#090a0d';
const BLACK_SOFT = '#111318';
const WHITE = '#f5f7fa';
const GRAY = '#9aa1ab';
const GRAY_LIGHT = '#c8ced7';

function Star({ cx, cy, r, className }: { cx: number; cy: number; r: number; className?: string }) {
  const points = Array.from({ length: 8 }, (_, index) => {
    const radius = index % 2 === 0 ? r : r * 0.34;
    const angle = -Math.PI / 2 + (index * Math.PI) / 4;
    return `${(cx + Math.cos(angle) * radius).toFixed(2)},${(cy + Math.sin(angle) * radius).toFixed(2)}`;
  }).join(' ');
  return <polygon points={points} fill={WHITE} className={className} />;
}

function Face({ expression, eyeMode = 'open' }: { expression: OnyxExpression; eyeMode?: 'open' | 'half' | 'closed' }) {
  const lx = 139;
  const rx = 161;
  const ey = 77;
  const eye = (x: number, y: number, r = 2.8) => <ellipse cx={x} cy={y} rx={r} ry={r * 1.3} fill={WHITE} />;
  const arc = (x: number, y: number, lift: number) => (
    <path d={`M${x - 6} ${y + 2} Q${x} ${y - lift} ${x + 6} ${y + 2}`} fill="none" stroke={WHITE} strokeWidth="3.4" strokeLinecap="round" />
  );
  const mouth = (() => {
    switch (expression) {
      case 'content':
      case 'proud':
        return <path d="M143 87 Q150 96 157 87" fill="none" stroke={WHITE} strokeWidth="3" strokeLinecap="round" />;
      case 'surprised':
        return (
          <>
            <ellipse cx="150" cy="90" rx="3.8" ry="4.8" fill={WHITE} />
            <ellipse cx="150" cy="90.5" rx="1.8" ry="2.6" fill={BLACK} />
          </>
        );
      case 'confused':
        return (
          <path d="M143 90 Q147 86 151 90 Q155 93 158 89" fill="none" stroke={GRAY_LIGHT} strokeWidth="2.8" strokeLinecap="round" />
        );
      case 'focused':
        return <line x1="145" y1="90" x2="155" y2="90" stroke={WHITE} strokeWidth="3.2" strokeLinecap="round" />;
      case 'tired':
        return <line x1="146" y1="90" x2="154" y2="90" stroke={GRAY_LIGHT} strokeWidth="2.6" strokeLinecap="round" />;
      case 'disappointed':
        return <path d="M143 93 Q150 86 157 93" fill="none" stroke={GRAY_LIGHT} strokeWidth="3" strokeLinecap="round" />;
      case 'thinking':
        return <line x1="146" y1="90" x2="153" y2="89" stroke={GRAY_LIGHT} strokeWidth="2.6" strokeLinecap="round" />;
      case 'curious':
        return <ellipse cx="150" cy="90" rx="2.6" ry="3" fill={WHITE} />;
      default:
        return <line x1="145" y1="90" x2="155" y2="90" stroke={GRAY_LIGHT} strokeWidth="2.6" strokeLinecap="round" />;
    }
  })();

  if (eyeMode === 'closed') {
    return (
      <g className="onyx-eyes">
        <line x1={lx - 6} y1={ey} x2={lx + 6} y2={ey} stroke={WHITE} strokeWidth="3.4" strokeLinecap="round" />
        <line x1={rx - 6} y1={ey} x2={rx + 6} y2={ey} stroke={WHITE} strokeWidth="3.4" strokeLinecap="round" />
        <line x1="145" y1="90" x2="155" y2="90" stroke={GRAY_LIGHT} strokeWidth="2.6" strokeLinecap="round" />
      </g>
    );
  }
  if (eyeMode === 'half') {
    return (
      <g className="onyx-eyes">
        <line x1={lx - 6} y1={ey + 1} x2={lx + 6} y2={ey + 1} stroke={WHITE} strokeWidth="4" strokeLinecap="round" />
        <line x1={rx - 6} y1={ey + 1} x2={rx + 6} y2={ey + 1} stroke={WHITE} strokeWidth="4" strokeLinecap="round" />
        {mouth}
      </g>
    );
  }

  return (
    <g className="onyx-face">
      <g className="onyx-eyes">
        {expression === 'neutral' ? (
          <>
            {eye(lx, ey)}
            {eye(rx, ey)}
          </>
        ) : null}
        {expression === 'content' ? (
          <>
            {arc(lx, ey, 6)}
            {arc(rx, ey, 6)}
          </>
        ) : null}
        {expression === 'surprised' ? (
          <>
            <ellipse cx={lx} cy={ey - 1} rx="5.2" ry="6" fill={WHITE} />
            <ellipse cx={rx} cy={ey - 1} rx="5.2" ry="6" fill={WHITE} />
            <ellipse cx={lx} cy={ey - 0.5} rx="1.8" ry="2.2" fill={BLACK} />
            <ellipse cx={rx} cy={ey - 0.5} rx="1.8" ry="2.2" fill={BLACK} />
          </>
        ) : null}
        {expression === 'focused' ? (
          <>
            <line x1={lx - 6} y1={ey - 4} x2={lx + 6} y2={ey + 1} stroke={WHITE} strokeWidth="3.6" strokeLinecap="round" />
            <line x1={rx + 6} y1={ey - 4} x2={rx - 6} y2={ey + 1} stroke={WHITE} strokeWidth="3.6" strokeLinecap="round" />
          </>
        ) : null}
        {expression === 'confused' ? (
          <>
            {eye(lx, ey + 1, 2.6)}
            {arc(rx, ey, 6)}
            <line x1={rx - 6} y1={ey - 10} x2={rx + 5} y2={ey - 12} stroke={GRAY_LIGHT} strokeWidth="2.6" strokeLinecap="round" />
          </>
        ) : null}
        {expression === 'tired' ? (
          <>
            <line x1={lx - 6} y1={ey} x2={lx + 6} y2={ey} stroke={WHITE} strokeWidth="3.6" strokeLinecap="round" />
            <line x1={rx - 6} y1={ey} x2={rx + 6} y2={ey} stroke={WHITE} strokeWidth="3.6" strokeLinecap="round" />
            <path d={`M${lx - 5} ${ey + 6} Q${lx} ${ey + 8} ${lx + 5} ${ey + 6}`} fill="none" stroke={GRAY} strokeWidth="2" strokeLinecap="round" />
            <path d={`M${rx - 5} ${ey + 6} Q${rx} ${ey + 8} ${rx + 5} ${ey + 6}`} fill="none" stroke={GRAY} strokeWidth="2" strokeLinecap="round" />
          </>
        ) : null}
        {expression === 'proud' ? (
          <>
            {arc(lx, ey, 5)}
            {arc(rx, ey, 5)}
            <line x1={lx - 7} y1={ey - 8} x2={lx + 5} y2={ey - 10} stroke={GRAY_LIGHT} strokeWidth="2.2" strokeLinecap="round" />
            <line x1={rx + 7} y1={ey - 8} x2={rx - 5} y2={ey - 10} stroke={GRAY_LIGHT} strokeWidth="2.2" strokeLinecap="round" />
          </>
        ) : null}
        {expression === 'curious' ? (
          <>
            <ellipse cx={lx} cy={ey - 1} rx="5" ry="5.6" fill={WHITE} />
            <ellipse cx={rx} cy={ey - 1} rx="5" ry="5.6" fill={WHITE} />
            <ellipse cx={lx + 1.8} cy={ey - 2.2} rx="2.1" ry="2.4" fill={BLACK} />
            <ellipse cx={rx + 1.8} cy={ey - 2.2} rx="2.1" ry="2.4" fill={BLACK} />
          </>
        ) : null}
        {expression === 'disappointed' ? (
          <>
            <path d={`M${lx - 6} ${ey + 3} Q${lx} ${ey - 3} ${lx + 6} ${ey + 3}`} fill="none" stroke={WHITE} strokeWidth="3.2" strokeLinecap="round" />
            <path d={`M${rx - 6} ${ey + 3} Q${rx} ${ey - 3} ${rx + 6} ${ey + 3}`} fill="none" stroke={WHITE} strokeWidth="3.2" strokeLinecap="round" />
          </>
        ) : null}
        {expression === 'thinking' ? (
          <>
            {eye(lx, ey - 1, 2.6)}
            {eye(rx, ey - 2, 2.6)}
            <path d={`M${lx - 6} ${ey - 10} Q${lx} ${ey - 13} ${lx + 6} ${ey - 10}`} fill="none" stroke={GRAY_LIGHT} strokeWidth="2.2" strokeLinecap="round" />
          </>
        ) : null}
      </g>
      {mouth}
      {expression === 'proud' ? <Star cx={190} cy={132} r={8} className="onyx-sparkles" /> : null}
      {expression === 'confused' || expression === 'curious' ? (
        <g fill={GRAY_LIGHT}>
          <line x1="176" y1="42" x2="176" y2="52" stroke={GRAY_LIGHT} strokeWidth="3.4" strokeLinecap="round" />
          <ellipse cx="176" cy="58" rx="1.8" ry="1.8" />
        </g>
      ) : null}
      {expression === 'thinking' ? (
        <g fill={GRAY_LIGHT} className="onyx-dots">
          <ellipse cx="178" cy="44" rx="3" ry="3" />
          <ellipse cx="187" cy="37" rx="2.2" ry="2.2" />
          <ellipse cx="194" cy="31" rx="1.5" ry="1.5" />
        </g>
      ) : null}
    </g>
  );
}

function PoseExtras({ pose }: { pose: OnyxPose }) {
  if (pose === 'sitting') {
    return (
      <g>
        <rect x="80" y="276" width="140" height="13" rx="5" fill={BLACK} />
        <rect x="90" y="289" width="10" height="104" rx="3" fill={BLACK} />
        <rect x="198" y="289" width="10" height="104" rx="3" fill={BLACK} />
        <polygon points="170,286 192,288 188,350 198,370 196,390 172,392 160,376 164,354" fill={BLACK} />
        <polygon points="212,282 238,284 234,356 250,382 244,400 214,402 202,384 206,360" fill={BLACK} />
        <polygon points="108,244 198,244 236,256 236,282 170,288 104,280" fill={BLACK} />
      </g>
    );
  }
  if (pose === 'waving') {
    return (
      <g className="onyx-arm-wave">
        <polygon points="210,126 238,134 258,96 268,66 262,52 250,58 248,82 228,112 204,116" fill={BLACK} />
        <ellipse cx="260" cy="56" rx="10" ry="12" fill={BLACK} />
        <ellipse cx="251" cy="52" rx="4" ry="6" fill={BLACK} />
        <path d="M280 48 Q288 58 280 68" fill="none" stroke={GRAY_LIGHT} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M288 42 Q298 56 288 72" fill="none" stroke={GRAY} strokeWidth="2" strokeLinecap="round" />
      </g>
    );
  }
  if (pose === 'pointing') {
    return (
      <g>
        <polygon points="212,130 236,124 266,140 290,146 294,154 286,160 260,158 232,156 212,150" fill={BLACK} />
        <line x1="286" y1="152" x2="303" y2="149" stroke={BLACK} strokeWidth="7" strokeLinecap="round" />
        <ellipse cx="288" cy="158" rx="8" ry="4" fill={BLACK} />
      </g>
    );
  }
  if (pose === 'download') {
    return (
      <g>
        <polygon points="80,148 102,162 136,192 156,220 146,236 116,226 88,204 68,178" fill={BLACK} />
        <polygon points="220,148 198,162 164,192 144,220 154,236 184,226 212,204 232,178" fill={BLACK} />
        <rect x="126" y="176" width="88" height="68" rx="9" fill="none" stroke={WHITE} strokeWidth="5" />
        <line x1="170" y1="190" x2="170" y2="224" stroke={WHITE} strokeWidth="5" strokeLinecap="round" />
        <path d="M154 210 Q170 226 186 210" fill="none" stroke={WHITE} strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="128" cy="222" rx="11" ry="8" fill={BLACK} />
        <ellipse cx="212" cy="222" rx="11" ry="8" fill={BLACK} />
      </g>
    );
  }
  if (pose === 'presenting') {
    return (
      <g>
        <rect x="236" y="100" width="62" height="44" rx="6" fill="none" stroke={WHITE} strokeWidth="3.4" />
        <line x1="246" y1="114" x2="282" y2="114" stroke={GRAY_LIGHT} strokeWidth="3" strokeLinecap="round" />
        <line x1="246" y1="124" x2="276" y2="124" stroke={GRAY} strokeWidth="2.6" strokeLinecap="round" />
        <line x1="246" y1="132" x2="272" y2="132" stroke={GRAY} strokeWidth="2.6" strokeLinecap="round" />
        <polygon points="212,130 236,128 268,158 288,164 286,174 264,178 236,164 212,150" fill={BLACK} />
        <ellipse cx="288" cy="168" rx="11" ry="7" fill={BLACK} />
        <Star cx={270} cy={82} r={7} className="onyx-sparkles" />
      </g>
    );
  }
  if (pose === 'error') {
    return (
      <g>
        <polygon points="82,126 58,148 40,176 28,188 36,198 58,190 78,168 96,148" fill={BLACK} />
        <ellipse cx="30" cy="190" rx="11" ry="8" fill={BLACK} />
        <polygon points="218,126 242,148 260,176 272,188 264,198 242,190 222,168 204,148" fill={BLACK} />
        <ellipse cx="270" cy="190" rx="11" ry="8" fill={BLACK} />
        <polygon points="262,96 286,138 238,138" fill={WHITE} />
        <polygon points="262,107 277,132 247,132" fill={BLACK} />
        <line x1="262" y1="114" x2="262" y2="123" stroke={WHITE} strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="262" cy="128" rx="1.8" ry="1.8" fill={WHITE} />
      </g>
    );
  }
  if (pose === 'celebrate') {
    return (
      <g>
        <polygon points="82,128 58,114 38,78 30,48 40,40 54,66 76,96 98,116" fill={BLACK} />
        <ellipse cx="34" cy="42" rx="10" ry="11" fill={BLACK} />
        <polygon points="218,128 242,114 262,78 270,48 260,40 246,66 224,96 202,116" fill={BLACK} />
        <ellipse cx="266" cy="42" rx="10" ry="11" fill={BLACK} />
        <g className="onyx-sparkles">
          <Star cx={58} cy={38} r={8} />
          <Star cx={244} cy={26} r={9} />
          <Star cx={286} cy={78} r={7} />
          <Star cx={26} cy={92} r={7} />
          <Star cx={204} cy={52} r={5} />
        </g>
      </g>
    );
  }
  if (pose === 'loading') {
    return (
      <g className="onyx-spinner">
        <circle cx="248" cy="200" r="28" fill="none" stroke={WHITE} strokeWidth="5" strokeLinecap="round" strokeDasharray="44 132" />
        <circle cx="248" cy="200" r="28" fill="none" stroke={GRAY_LIGHT} strokeWidth="5" strokeLinecap="round" strokeDasharray="30 146" transform="rotate(130 248 200)" />
        <circle cx="248" cy="200" r="28" fill="none" stroke={GRAY} strokeWidth="5" strokeLinecap="round" strokeDasharray="20 156" transform="rotate(250 248 200)" />
      </g>
    );
  }
  return null;
}

/**
 * Onyx, la mascotte officielle d'Onyx Boot.
 *
 * Silhouette noire fidèle à l'image de référence : fedora, costume, chemise
 * blanche, cravate noire et pince grise, mains dans les poches. Les
 * expressions sont de fins traits blancs ; les poses et animations sont
 * dérivées de la même silhouette (voir `public/mascot/`).
 */
export function OnyxMascot({
  expression = 'neutral',
  pose = 'standing',
  size = 96,
  animated = true,
  className = '',
  title,
  glow = false,
  animation,
}: {
  expression?: OnyxExpressionInput;
  pose?: OnyxPoseInput;
  size?: number | string;
  animated?: boolean;
  className?: string;
  title?: string;
  glow?: boolean;
  animation?: OnyxAnimation;
}) {
  const expr = normalizeExpression(expression);
  const resolvedPose = normalizePose(pose);
  const resolvedAnimation: OnyxAnimation = !animated
    ? 'none'
    : animation ??
      (resolvedPose === 'waving'
        ? 'welcome'
        : resolvedPose === 'celebrate'
          ? 'success'
          : resolvedPose === 'loading'
            ? 'waiting'
            : 'idle');
  const height = typeof size === 'number' ? `${size}px` : size;
  const width = typeof size === 'number' ? `${Math.round(size * (320 / 440))}px` : 'auto';
  const labelProps = title
    ? { role: 'img' as const, 'aria-label': title }
    : { 'aria-hidden': true as const };

  return (
    <svg
      viewBox="0 0 320 440"
      width={width}
      height={height}
      className={`onyx-mascot ${animated ? 'is-animated' : ''} ${glow ? 'is-glowing' : ''} ${className}`}
      data-expression={expr}
      data-pose={resolvedPose}
      data-animation={resolvedAnimation}
      focusable="false"
      {...labelProps}
    >
      <defs>
        <radialGradient id="onyxAuraBoss" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="var(--accent-primary, #9fb4d4)" stopOpacity="0.26" />
          <stop offset="1" stopColor="var(--accent-primary, #9fb4d4)" stopOpacity="0" />
        </radialGradient>
      </defs>
      {glow ? <circle cx="160" cy="210" r="150" fill="url(#onyxAuraBoss)" /> : null}
      <ellipse cx="160" cy="426" rx="62" ry="7" fill="#000000" opacity="0.28" />
      <g className="onyx-bob">
        <g transform="translate(10 10)">
          {/* Chapeau fedora */}
          <polygon points="120,14 138,6 150,11 162,6 180,14 186,44 192,50 108,50 114,44" fill={BLACK} />
          <ellipse cx="150" cy="54" rx="57" ry="11" fill={BLACK} />
          {/* Tête et cou */}
          <ellipse cx="150" cy="78" rx="27" ry="29" fill={BLACK} />
          <rect x="139" y="96" width="22" height="18" rx="6" fill={BLACK} />
          {/* Veste */}
          <polygon
            points="104,108 128,102 150,110 172,102 196,108 213,124 217,152 219,196 221,240 211,254 191,250 182,258 118,258 109,250 89,254 79,240 81,196 83,152 87,124"
            fill={BLACK}
          />
          <polygon points="87,124 70,150 65,184 70,212 62,234 77,250 100,251 102,222 93,192 99,150" fill={BLACK} />
          <polygon points="213,124 230,150 235,184 230,212 238,234 223,250 200,251 198,222 207,192 201,150" fill={BLACK} />
          {/* Jambes et chaussures (masquées en pose assise) */}
          {resolvedPose !== 'sitting' ? (
            <>
              <polygon points="110,250 148,250 146,300 144,360 146,392 114,394 108,360 108,300" fill={BLACK} />
              <polygon points="152,250 190,250 192,300 192,360 194,392 162,394 154,360 154,300" fill={BLACK} />
              <polygon points="110,390 146,390 144,406 120,414 98,412 95,404" fill={BLACK} />
              <polygon points="154,390 194,390 206,404 204,412 180,414 156,406" fill={BLACK} />
            </>
          ) : null}
          {/* Chemise blanche, col, revers */}
          <polygon points="138,102 162,102 170,148 165,170 135,170 130,148" fill={WHITE} />
          <polygon points="136,100 150,112 133,116" fill={WHITE} />
          <polygon points="164,100 150,112 167,116" fill={WHITE} />
          <polygon points="128,104 138,102 131,148 136,170 116,170 122,128" fill={BLACK} />
          <polygon points="172,104 162,102 169,148 164,170 184,170 178,128" fill={BLACK} />
          {/* Cravate et pince grise */}
          <polygon points="146,108 154,108 157,116 150,123 143,116" fill={BLACK} />
          <polygon points="146,121 154,121 159,156 150,171 141,156" fill={BLACK} />
          <rect x="142" y="148" width="16" height="6" rx="1.5" fill={GRAY} />
          {/* Ceinture et boucle */}
          <rect x="130" y="168" width="40" height="10" rx="2" fill={BLACK_SOFT} />
          <rect x="146" y="170" width="9" height="7" rx="1.5" fill={GRAY} />
          <PoseExtras pose={resolvedPose} />
          <Face expression={expr} />
        </g>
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
  pose = 'standing',
  size = 64,
  compact = false,
  className = '',
  actions,
  label = 'Onyx',
}: {
  context: OnyxContext;
  vars?: Record<string, string | number>;
  expression?: OnyxExpressionInput;
  pose?: OnyxPoseInput;
  size?: number;
  compact?: boolean;
  className?: string;
  actions?: ReactNode;
  label?: string;
}) {
  const [line] = useState<OnyxLine>(() => pickLine(context, vars));
  const shownExpression = expression ?? line.expression;
  const resolvedPose = normalizePose(pose);
  const shownPose: OnyxPose =
    resolvedPose !== 'standing'
      ? resolvedPose
      : shownExpression === 'content' || shownExpression === 'proud'
        ? 'waving'
        : 'standing';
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
  pose = 'standing',
  size = 44,
  className = '',
}: {
  context: OnyxContext;
  vars?: Record<string, string | number>;
  expression?: OnyxExpressionInput;
  pose?: OnyxPoseInput;
  size?: number;
  className?: string;
}) {
  const [line] = useState<OnyxLine>(() => pickLine(context, vars));
  return (
    <p
      data-onyx-context={context}
      className={`inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-0.5 pl-1 pr-3 text-xs text-ink-secondary ${className}`}
    >
      <OnyxMascot
        expression={expression ?? line.expression}
        pose={pose}
        size={size}
        animated={false}
        className="-my-1 shrink-0"
      />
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
