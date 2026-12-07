const metaEnv = (import.meta as { env?: Record<string, unknown> }).env ?? {};
const rawApiUrl = typeof metaEnv.VITE_API_URL === 'string' ? metaEnv.VITE_API_URL : undefined;

export const API_URL: string = (rawApiUrl ?? '').replace(/\/$/, '');

export const HUB_URL: string = `${API_URL}/hubs/launcher`;

export const IS_DEV: boolean = Boolean(metaEnv.DEV ?? true);

export function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_URL}${normalized}`;
}

function encodeSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

/**
 * Compositions graphiques vectorielles sur-mesure de qualité studio (style Apple / Linear / Raycast)
 * Remplace les images générées par IA génériques par des illustrations architecturales en verre réfractif.
 */
const STUDIO_VECTOR_COVERS: Record<string, string> = {
  'nebula-vanguard': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
    <defs>
      <linearGradient id="nv-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#070B14"/>
        <stop offset="48%" stop-color="#0F1B33"/>
        <stop offset="100%" stop-color="#060911"/>
      </linearGradient>
      <radialGradient id="nv-orb1" cx="72%" cy="32%" r="48%">
        <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.48"/>
        <stop offset="55%" stop-color="#0284C7" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#070B14" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="nv-orb2" cx="25%" cy="75%" r="45%">
        <stop offset="0%" stop-color="#818CF8" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="#070B14" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="nv-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.22"/>
        <stop offset="50%" stop-color="#38BDF8" stop-opacity="0.08"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.03"/>
      </linearGradient>
      <linearGradient id="nv-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.75"/>
        <stop offset="50%" stop-color="#38BDF8" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.08"/>
      </linearGradient>
    </defs>
    <rect width="800" height="450" fill="url(#nv-bg)"/>
    <rect width="800" height="450" fill="url(#nv-orb1)"/>
    <rect width="800" height="450" fill="url(#nv-orb2)"/>
    <!-- Orbital precision rings -->
    <g opacity="0.72">
      <ellipse cx="545" cy="195" rx="210" ry="74" transform="rotate(-18 545 195)" fill="none" stroke="url(#nv-rim)" stroke-width="1.5"/>
      <ellipse cx="545" cy="195" rx="155" ry="52" transform="rotate(-18 545 195)" fill="none" stroke="#67E8F9" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="6 6"/>
      <circle cx="545" cy="195" r="78" fill="url(#nv-glass)" stroke="url(#nv-rim)" stroke-width="1.5"/>
      <circle cx="545" cy="195" r="42" fill="#38BDF8" fill-opacity="0.18" stroke="#E0F2FE" stroke-opacity="0.65" stroke-width="1.2"/>
      <circle cx="528" cy="178" r="12" fill="#FFFFFF" fill-opacity="0.45"/>
    </g>
    <!-- Refractive glass monoliths -->
    <g transform="translate(435, 95)">
      <rect x="0" y="30" width="96" height="140" rx="22" fill="url(#nv-glass)" stroke="url(#nv-rim)" stroke-width="1.2" transform="rotate(-8)"/>
      <rect x="125" y="10" width="110" height="150" rx="26" fill="url(#nv-glass)" stroke="url(#nv-rim)" stroke-width="1.4" transform="rotate(10)"/>
    </g>
    <!-- Fluid wave horizon -->
    <path d="M0,335 C220,275 450,385 800,295 L800,450 L0,450 Z" fill="#0B1324" fill-opacity="0.78"/>
    <path d="M0,335 C220,275 450,385 800,295" fill="none" stroke="url(#nv-rim)" stroke-width="1.8"/>
    <!-- Studio badge & typography -->
    <rect x="44" y="42" width="142" height="28" rx="14" fill="url(#nv-glass)" stroke="url(#nv-rim)" stroke-width="1"/>
    <text x="62" y="60" fill="#BAE6FD" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600" letter-spacing="1.5">ORBITAL EXPEDITION</text>
    <text x="44" y="368" fill="#F8FAFC" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="34" font-weight="700" letter-spacing="-0.5">Nebula Vanguard</text>
    <text x="46" y="396" fill="#94A3B8" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="14" font-weight="500">Tactical Fleet Simulation • WebGL Liquid Glass Edition</text>
  </svg>`,

  'cybergrid-protocol': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
    <defs>
      <linearGradient id="cg-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#061214"/>
        <stop offset="50%" stop-color="#0C262A"/>
        <stop offset="100%" stop-color="#040B0C"/>
      </linearGradient>
      <radialGradient id="cg-glow" cx="68%" cy="38%" r="50%">
        <stop offset="0%" stop-color="#2DD4BF" stop-opacity="0.42"/>
        <stop offset="60%" stop-color="#0D9488" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#061214" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="cg-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#CCFBF1" stop-opacity="0.24"/>
        <stop offset="50%" stop-color="#14B8A6" stop-opacity="0.09"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.02"/>
      </linearGradient>
      <linearGradient id="cg-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#99F6E4" stop-opacity="0.8"/>
        <stop offset="50%" stop-color="#2DD4BF" stop-opacity="0.3"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.06"/>
      </linearGradient>
    </defs>
    <rect width="800" height="450" fill="url(#cg-bg)"/>
    <rect width="800" height="450" fill="url(#cg-glow)"/>
    <!-- Isometric glass matrix nodes -->
    <g transform="translate(410, 70)">
      <polygon points="150,20 260,82 150,144 40,82" fill="url(#cg-glass)" stroke="url(#cg-rim)" stroke-width="1.5"/>
      <polygon points="150,65 260,127 150,189 40,127" fill="url(#cg-glass)" stroke="url(#cg-rim)" stroke-width="1.5"/>
      <polygon points="150,110 260,172 150,234 40,172" fill="url(#cg-glass)" stroke="url(#cg-rim)" stroke-width="1.5"/>
      <circle cx="150" cy="82" r="10" fill="#5EEAD4"/>
      <circle cx="150" cy="127" r="7" fill="#CCFBF1"/>
      <line x1="150" y1="82" x2="150" y2="172" stroke="#5EEAD4" stroke-width="1.5" stroke-dasharray="3 3"/>
    </g>
    <path d="M0,340 C240,300 510,390 800,310 L800,450 L0,450 Z" fill="#061517" fill-opacity="0.82"/>
    <path d="M0,340 C240,300 510,390 800,310" fill="none" stroke="url(#cg-rim)" stroke-width="1.6"/>
    <rect x="44" y="42" width="148" height="28" rx="14" fill="url(#cg-glass)" stroke="url(#cg-rim)" stroke-width="1"/>
    <text x="62" y="60" fill="#99F6E4" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600" letter-spacing="1.5">SYNTHETIC NETWORK</text>
    <text x="44" y="368" fill="#F0FDFA" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="34" font-weight="700" letter-spacing="-0.5">CyberGrid Protocol</text>
    <text x="46" y="396" fill="#5EEAD4" font-opacity="0.75" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="14" font-weight="500">Neural Architecture &amp; Tactical Defense Matrix</text>
  </svg>`,

  'void-drift-3d': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
    <defs>
      <linearGradient id="vd-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0E0716"/>
        <stop offset="52%" stop-color="#1E1035"/>
        <stop offset="100%" stop-color="#09050E"/>
      </linearGradient>
      <radialGradient id="vd-glow" cx="70%" cy="35%" r="52%">
        <stop offset="0%" stop-color="#C084FC" stop-opacity="0.45"/>
        <stop offset="55%" stop-color="#E879F9" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#0E0716" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="vd-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#F3E8FF" stop-opacity="0.25"/>
        <stop offset="50%" stop-color="#C084FC" stop-opacity="0.10"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.03"/>
      </linearGradient>
      <linearGradient id="vd-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#F5D0FE" stop-opacity="0.82"/>
        <stop offset="50%" stop-color="#C084FC" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.08"/>
      </linearGradient>
    </defs>
    <rect width="800" height="450" fill="url(#vd-bg)"/>
    <rect width="800" height="450" fill="url(#vd-glow)"/>
    <!-- 3D Refractive Speed Capsules & Vector Trajectories -->
    <g transform="translate(390, 75)">
      <rect x="40" y="25" width="240" height="64" rx="32" transform="rotate(-16 160 57)" fill="url(#vd-glass)" stroke="url(#vd-rim)" stroke-width="1.6"/>
      <rect x="10" y="95" width="280" height="72" rx="36" transform="rotate(-16 150 131)" fill="url(#vd-glass)" stroke="url(#vd-rim)" stroke-width="1.8"/>
      <rect x="75" y="170" width="210" height="54" rx="27" transform="rotate(-16 180 197)" fill="url(#vd-glass)" stroke="url(#vd-rim)" stroke-width="1.4"/>
      <circle cx="235" cy="108" r="16" fill="#F0ABFC" fill-opacity="0.7"/>
    </g>
    <path d="M0,338 C260,265 520,395 800,295 L800,450 L0,450 Z" fill="#12091E" fill-opacity="0.82"/>
    <path d="M0,338 C260,265 520,395 800,295" fill="none" stroke="url(#vd-rim)" stroke-width="1.8"/>
    <rect x="44" y="42" width="144" height="28" rx="14" fill="url(#vd-glass)" stroke="url(#vd-rim)" stroke-width="1"/>
    <text x="62" y="60" fill="#E9D5FF" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600" letter-spacing="1.5">THREE.JS ENGINE</text>
    <text x="44" y="368" fill="#FAF5FF" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="34" font-weight="700" letter-spacing="-0.5">Void Drift 3D</text>
    <text x="46" y="396" fill="#D8B4FE" font-opacity="0.8" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="14" font-weight="500">Hyperspace Vector Pilot • 60 FPS WebGL Runtime</text>
  </svg>`,

  'iron-citadel': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
    <defs>
      <linearGradient id="ic-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#120E08"/>
        <stop offset="52%" stop-color="#261D10"/>
        <stop offset="100%" stop-color="#0B0906"/>
      </linearGradient>
      <radialGradient id="ic-glow" cx="72%" cy="35%" r="50%">
        <stop offset="0%" stop-color="#FBBF24" stop-opacity="0.38"/>
        <stop offset="58%" stop-color="#D97706" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#120E08" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="ic-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FEF3C7" stop-opacity="0.24"/>
        <stop offset="50%" stop-color="#F59E0B" stop-opacity="0.09"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.03"/>
      </linearGradient>
      <linearGradient id="ic-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FDE68A" stop-opacity="0.82"/>
        <stop offset="50%" stop-color="#F59E0B" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.08"/>
      </linearGradient>
    </defs>
    <rect width="800" height="450" fill="url(#ic-bg)"/>
    <rect width="800" height="450" fill="url(#ic-glow)"/>
    <!-- Architectural Glass Bastion Pillars -->
    <g transform="translate(430, 62)">
      <rect x="0" y="70" width="68" height="170" rx="16" fill="url(#ic-glass)" stroke="url(#ic-rim)" stroke-width="1.4"/>
      <rect x="86" y="25" width="78" height="215" rx="18" fill="url(#ic-glass)" stroke="url(#ic-rim)" stroke-width="1.7"/>
      <rect x="182" y="55" width="68" height="185" rx="16" fill="url(#ic-glass)" stroke="url(#ic-rim)" stroke-width="1.4"/>
      <circle cx="125" cy="72" r="14" fill="#FDE68A" fill-opacity="0.75"/>
    </g>
    <path d="M0,338 C240,285 520,388 800,305 L800,450 L0,450 Z" fill="#141009" fill-opacity="0.85"/>
    <path d="M0,338 C240,285 520,388 800,305" fill="none" stroke="url(#ic-rim)" stroke-width="1.7"/>
    <rect x="44" y="42" width="154" height="28" rx="14" fill="url(#ic-glass)" stroke="url(#ic-rim)" stroke-width="1"/>
    <text x="62" y="60" fill="#FDE68A" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600" letter-spacing="1.5">TACTICAL BASTION</text>
    <text x="44" y="368" fill="#FFFBEB" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="34" font-weight="700" letter-spacing="-0.5">Iron Citadel Tactics</text>
    <text x="46" y="396" fill="#FDE68A" font-opacity="0.75" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="14" font-weight="500">Turn-Based Strategic Command • Champagne Gold Glass</text>
  </svg>`,

  'hero-banner': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 520" width="1400" height="520">
    <defs>
      <linearGradient id="hb-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#090C12"/>
        <stop offset="48%" stop-color="#121A28"/>
        <stop offset="100%" stop-color="#07090E"/>
      </linearGradient>
      <radialGradient id="hb-caustic1" cx="76%" cy="35%" r="48%">
        <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.34"/>
        <stop offset="50%" stop-color="#818CF8" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#090C12" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="hb-caustic2" cx="35%" cy="80%" r="45%">
        <stop offset="0%" stop-color="#E2E8F0" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#090C12" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="hb-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.22"/>
        <stop offset="50%" stop-color="#94A3B8" stop-opacity="0.08"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.02"/>
      </linearGradient>
      <linearGradient id="hb-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.75"/>
        <stop offset="50%" stop-color="#93C5FD" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.06"/>
      </linearGradient>
    </defs>
    <rect width="1400" height="520" fill="url(#hb-bg)"/>
    <rect width="1400" height="520" fill="url(#hb-caustic1)"/>
    <rect width="1400" height="520" fill="url(#hb-caustic2)"/>
    <!-- Multi-layer fluid Liquid Glass sculpture on the right -->
    <g transform="translate(820, 55)">
      <ellipse cx="260" cy="200" rx="250" ry="95" transform="rotate(-15 260 200)" fill="none" stroke="url(#hb-rim)" stroke-width="1.5"/>
      <rect x="95" y="45" width="180" height="230" rx="44" transform="rotate(-12 185 160)" fill="url(#hb-glass)" stroke="url(#hb-rim)" stroke-width="1.6"/>
      <rect x="210" y="75" width="195" height="240" rx="48" transform="rotate(8 307 195)" fill="url(#hb-glass)" stroke="url(#hb-rim)" stroke-width="1.8"/>
      <circle cx="245" cy="175" r="56" fill="url(#hb-glass)" stroke="url(#hb-rim)" stroke-width="1.8"/>
      <circle cx="232" cy="160" r="16" fill="#FFFFFF" fill-opacity="0.45"/>
    </g>
    <!-- Flowing refractive waves across the canvas -->
    <path d="M-80,380 C340,260 760,470 1480,310 L1480,540 L-80,540 Z" fill="#0B0F17" fill-opacity="0.72"/>
    <path d="M-80,380 C340,260 760,470 1480,310" fill="none" stroke="url(#hb-rim)" stroke-width="2"/>
    <path d="M-80,435 C420,340 860,510 1480,390" fill="none" stroke="url(#hb-rim)" stroke-width="1.2" opacity="0.65"/>
  </svg>`,

  'logo-mark': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
    <defs>
      <linearGradient id="lm-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#1E2430"/>
        <stop offset="100%" stop-color="#0B0D12"/>
      </linearGradient>
      <linearGradient id="lm-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.88"/>
        <stop offset="50%" stop-color="#CBD5E1" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="#94A3B8" stop-opacity="0.22"/>
      </linearGradient>
    </defs>
    <rect x="6" y="6" width="116" height="116" rx="30" fill="url(#lm-bg)" stroke="url(#lm-glass)" stroke-width="3"/>
    <rect x="24" y="24" width="52" height="52" rx="16" fill="url(#lm-glass)"/>
    <rect x="52" y="52" width="52" height="52" rx="16" fill="none" stroke="#F8FAFC" stroke-width="4" stroke-opacity="0.85"/>
    <circle cx="50" cy="50" r="8" fill="#0B0D12"/>
  </svg>`,
};

export function generateFallbackCoverSvg(title: string, subtitle = 'GameLauncher'): string {
  const normalized = (title || '').toLowerCase();
  if (normalized.includes('nebula')) {
    return encodeSvgDataUri(STUDIO_VECTOR_COVERS['nebula-vanguard']);
  }
  if (normalized.includes('cybergrid')) {
    return encodeSvgDataUri(STUDIO_VECTOR_COVERS['cybergrid-protocol']);
  }
  if (normalized.includes('void')) {
    return encodeSvgDataUri(STUDIO_VECTOR_COVERS['void-drift-3d']);
  }
  if (normalized.includes('citadel') || normalized.includes('iron')) {
    return encodeSvgDataUri(STUDIO_VECTOR_COVERS['iron-citadel']);
  }

  const safeTitle = (title || 'GameLauncher')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, 32);
  const safeSub = subtitle
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, 28);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0B0E14"/>
        <stop offset="55%" stop-color="#171D28"/>
        <stop offset="100%" stop-color="#0C0F15"/>
      </linearGradient>
      <linearGradient id="wave1" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#273042" stop-opacity="0.5"/>
        <stop offset="50%" stop-color="#64748B" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="#1E2533" stop-opacity="0.5"/>
      </linearGradient>
      <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="#94A3B8" stop-opacity="0.12"/>
      </linearGradient>
    </defs>
    <rect width="640" height="360" fill="url(#bg)"/>
    <path d="M0,220 C160,150 320,280 640,180 L640,360 L0,360 Z" fill="url(#wave1)"/>
    <path d="M0,260 C210,320 410,190 640,250 L640,360 L0,360 Z" fill="#FFFFFF" fill-opacity="0.05"/>
    <path d="M0,220 C160,150 320,280 640,180" fill="none" stroke="url(#rim)" stroke-width="1.6"/>
    <rect x="28" y="28" width="584" height="304" rx="20" fill="none" stroke="url(#rim)" stroke-width="1.2"/>
    <circle cx="520" cy="115" r="54" fill="#FFFFFF" fill-opacity="0.07" stroke="url(#rim)" stroke-width="1.2"/>
    <circle cx="506" cy="102" r="16" fill="#FFFFFF" fill-opacity="0.32"/>
    <text x="52" y="258" fill="#F8FAFC" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="26" font-weight="700">${safeTitle}</text>
    <text x="52" y="288" fill="#94A3B8" font-family="JetBrains Mono, monospace" font-size="13">${safeSub}</text>
  </svg>`;

  return encodeSvgDataUri(svg);
}

export function resolveAssetUrl(url?: string | null, fallbackTitle = 'GameLauncher'): string {
  if (!url || !url.trim()) {
    return generateFallbackCoverSvg(fallbackTitle);
  }
  const trimmed = url.trim();

  // Map standard cover assets to bespoke Studio Liquid Glass vector compositions
  if (trimmed.includes('nebula-vanguard')) {
    return encodeSvgDataUri(STUDIO_VECTOR_COVERS['nebula-vanguard']);
  }
  if (trimmed.includes('cybergrid-protocol')) {
    return encodeSvgDataUri(STUDIO_VECTOR_COVERS['cybergrid-protocol']);
  }
  if (trimmed.includes('void-drift-3d')) {
    return encodeSvgDataUri(STUDIO_VECTOR_COVERS['void-drift-3d']);
  }
  if (trimmed.includes('iron-citadel')) {
    return encodeSvgDataUri(STUDIO_VECTOR_COVERS['iron-citadel']);
  }
  if (trimmed.includes('hero-banner')) {
    return encodeSvgDataUri(STUDIO_VECTOR_COVERS['hero-banner']);
  }
  if (trimmed.includes('logo-mark')) {
    return encodeSvgDataUri(STUDIO_VECTOR_COVERS['logo-mark']);
  }

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('/assets/')) {
    return trimmed;
  }
  if (trimmed.startsWith('/api/')) {
    return `${API_URL}${trimmed}`;
  }
  return trimmed.startsWith('/') ? `${API_URL}${trimmed}` : trimmed;
}

export function formatBytes(bytes?: number | null): string {
  if (bytes === undefined || bytes === null || Number.isNaN(bytes) || bytes <= 0) {
    return '0 o';
  }
  const units = ['o', 'Ko', 'Mo', 'Go', 'To'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, index);
  return `${value >= 100 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export function formatSpeed(bytesPerSec?: number | null): string {
  if (!bytesPerSec || bytesPerSec <= 0) {
    return '0.0 Mo/s';
  }
  const mb = bytesPerSec / (1024 * 1024);
  if (mb >= 0.1) {
    return `${mb.toFixed(1)} Mo/s`;
  }
  return `${(bytesPerSec / 1024).toFixed(0)} Ko/s`;
}

export function formatDate(iso?: string | null): string {
  if (!iso) return 'Non renseigné';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return 'Non renseigné';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatPlayTime(minutes?: number | null): string {
  if (!minutes || minutes <= 0) return '0 min';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  return rem > 0 ? `${hours} h ${rem} min` : `${hours} h`;
}
