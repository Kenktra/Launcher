import { memo } from 'react';

/**
 * Arrière-plan immersif Liquid Glass :
 * - Vagues fluides multi-couches s'adaptant dynamiquement aux 8 thèmes premium
 * - Halos de lumière diffuse et reflets caustiques
 * - Filtre SVG optique de réfraction / spécularité pour le verre
 * - Respect de prefers-reduced-motion et du mode basse consommation
 */
export const LiquidGlassBackground = memo(function LiquidGlassBackground({
  preview = false,
  paused = false,
}: {
  preview?: boolean;
  paused?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      data-liquid-background
      data-ui-background="waves"
      className={`${preview ? 'absolute' : 'fixed'} pointer-events-none inset-0 z-0 overflow-hidden select-none bg-canvas transition-colors duration-500 ${
        paused ? 'ui-bg-paused' : ''
      }`}
    >
      {/* Fond atmosphérique profond piloté par le thème actif */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background:
            'radial-gradient(125% 95% at 15% 10%, var(--wave-mid-start) 0%, var(--wave-deep-start) 52%, var(--bg-canvas) 100%)',
          opacity: 0.92,
        }}
      />

      {/* Halos lumineux diffus et caustiques réagissant au thème */}
      <div
        className="liquid-wave-orb-slow absolute -top-[16%] left-[6%] h-[58vh] w-[62vw] rounded-full opacity-45 blur-[115px] transition-all duration-700"
        style={{
          background:
            'radial-gradient(circle, var(--orb-primary) 0%, var(--orb-secondary) 52%, transparent 78%)',
        }}
      />
      <div
        className="liquid-wave-orb-reverse absolute top-[32%] -right-[12%] h-[64vh] w-[58vw] rounded-full opacity-40 blur-[130px] transition-all duration-700"
        style={{
          background:
            'radial-gradient(circle, var(--orb-secondary) 0%, var(--orb-tertiary) 55%, transparent 80%)',
        }}
      />
      <div
        className="liquid-wave-orb-slow absolute -bottom-[20%] left-[20%] h-[54vh] w-[66vw] rounded-full opacity-35 blur-[120px] transition-all duration-700"
        style={{
          background:
            'radial-gradient(circle, var(--orb-tertiary) 0%, var(--orb-primary) 58%, transparent 82%)',
        }}
      />

      {/* Grandes vagues fluides vectorielles superposées + filtre optique Liquid Glass */}
      <svg
        className="absolute inset-0 h-full w-full object-cover"
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Filtre de réfraction optique subtile inspiré des références WWDC25 Liquid Glass */}
          <filter id="liquid-glass-refraction" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.018"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="6"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          <linearGradient id="lg-wave-deep" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--wave-deep-start)" stopOpacity="0.92" />
            <stop offset="50%" stopColor="var(--wave-deep-mid)" stopOpacity="0.74" />
            <stop offset="100%" stopColor="var(--wave-deep-end)" stopOpacity="0.95" />
          </linearGradient>

          <linearGradient id="lg-wave-anthracite" x1="0%" y1="20%" x2="100%" y2="80%">
            <stop offset="0%" stopColor="var(--wave-deep-mid)" stopOpacity="0.68" />
            <stop offset="48%" stopColor="var(--wave-mid-start)" stopOpacity="0.52" />
            <stop offset="100%" stopColor="var(--wave-deep-end)" stopOpacity="0.78" />
          </linearGradient>

          <linearGradient id="lg-wave-mid" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="var(--wave-mid-start)" stopOpacity="0.44" />
            <stop offset="50%" stopColor="var(--wave-mid-center)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--wave-mid-end)" stopOpacity="0.48" />
          </linearGradient>

          <linearGradient id="lg-wave-caustic" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--wave-crest-secondary)" stopOpacity="0.06" />
            <stop offset="35%" stopColor="var(--wave-crest-primary)" stopOpacity="0.18" />
            <stop offset="68%" stopColor="var(--wave-crest-secondary)" stopOpacity="0.14" />
            <stop offset="100%" stopColor="var(--wave-deep-start)" stopOpacity="0.05" />
          </linearGradient>

          <linearGradient id="lg-crest-shine-1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--wave-crest-primary)" stopOpacity="0.0" />
            <stop offset="22%" stopColor="var(--wave-crest-secondary)" stopOpacity="0.28" />
            <stop offset="50%" stopColor="var(--wave-crest-primary)" stopOpacity="0.48" />
            <stop offset="78%" stopColor="var(--wave-crest-secondary)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--wave-crest-primary)" stopOpacity="0.0" />
          </linearGradient>

          <linearGradient id="lg-crest-shine-2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--wave-crest-primary)" stopOpacity="0.0" />
            <stop offset="30%" stopColor="var(--wave-crest-secondary)" stopOpacity="0.18" />
            <stop offset="62%" stopColor="var(--wave-crest-primary)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--wave-crest-primary)" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Couche 1 : Vague de fond haute et ample */}
        <g className="liquid-wave-layer-1">
          <path
            d="M-120,180 C240,60 540,310 920,190 C1260,82 1460,210 1720,140 L1720,1050 L-120,1050 Z"
            fill="url(#lg-wave-deep)"
          />
          <path
            d="M-120,180 C240,60 540,310 920,190 C1260,82 1460,210 1720,140"
            fill="none"
            stroke="url(#lg-crest-shine-2)"
            strokeWidth="1.5"
          />
        </g>

        {/* Couche 2 : Vague médiane organique */}
        <g className="liquid-wave-layer-2">
          <path
            d="M-150,390 C180,490 480,250 860,360 C1210,460 1440,290 1750,370 L1750,1050 L-150,1050 Z"
            fill="url(#lg-wave-anthracite)"
          />
          <path
            d="M-150,390 C180,490 480,250 860,360 C1210,460 1440,290 1750,370"
            fill="none"
            stroke="url(#lg-crest-shine-1)"
            strokeWidth="1.85"
          />
        </g>

        {/* Couche 3 : Vague fluide centrale avec relief spéculaire */}
        <g className="liquid-wave-layer-3">
          <path
            d="M-120,580 C260,440 640,690 1040,540 C1340,425 1520,560 1740,510 L1740,1050 L-120,1050 Z"
            fill="url(#lg-wave-mid)"
          />
          <path
            d="M-120,580 C260,440 640,690 1040,540 C1340,425 1520,560 1740,510"
            fill="none"
            stroke="url(#lg-crest-shine-1)"
            strokeWidth="2.1"
          />
        </g>

        {/* Couche 4 : Vague de premier plan translucide caustique */}
        <g className="liquid-wave-layer-4">
          <path
            d="M-140,760 C210,850 590,650 980,750 C1310,835 1510,720 1740,770 L1740,1050 L-140,1050 Z"
            fill="url(#lg-wave-caustic)"
          />
          <path
            d="M-140,760 C210,850 590,650 980,750 C1310,835 1510,720 1740,770"
            fill="none"
            stroke="url(#lg-crest-shine-2)"
            strokeWidth="1.6"
          />
        </g>

        {/* Courbes de réfraction secondaires subtiles */}
        <path
          className="liquid-wave-layer-2"
          d="M-100,285 C310,190 670,390 1080,260 C1360,170 1540,270 1720,230"
          fill="none"
          stroke="url(#lg-crest-shine-2)"
          strokeWidth="1"
          opacity="0.6"
        />
        <path
          className="liquid-wave-layer-3"
          d="M-100,665 C330,565 710,760 1120,635 C1390,550 1550,645 1720,605"
          fill="none"
          stroke="url(#lg-crest-shine-1)"
          strokeWidth="1.1"
          opacity="0.5"
        />
      </svg>

      {/* Vignettage optique doux pour préserver le contraste et la lisibilité des panneaux Liquid Glass */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, transparent 48%, rgba(4, 6, 10, 0.54) 100%)',
        }}
      />
    </div>
  );
});
