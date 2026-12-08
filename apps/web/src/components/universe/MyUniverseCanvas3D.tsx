import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Compass,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  PlayerUniverseStateDto,
  UniverseStructureNodeDto,
} from '@shared/contracts';

interface MyUniverseViewportProps {
  universe: PlayerUniverseStateDto;
  selectedStructureId: string | null;
  onSelectStructure: (structure: UniverseStructureNodeDto) => void;
  onChangeMode?: (mode: '3d' | '2d') => void;
  onToggleAutoRotate?: (autoRotate: boolean) => void;
  onChangeAmbientPreset?: (
    preset: 'liquid_chrome' | 'obsidian_nebula' | 'crystalline_frost',
  ) => void;
  compactHeaderMode?: boolean;
}

const AMBIENT_PALETTES = {
  liquid_chrome: {
    bgHex: 0x0b0d11,
    fogHex: 0x0d1016,
    primaryHex: 0xd4d8e2,
    secondaryHex: 0x8d95a5,
    accentHex: 0xf4f6fa,
    portalHex: 0xc8d4ea,
    secretHex: 0xe6e9f2,
  },
  obsidian_nebula: {
    bgHex: 0x07080b,
    fogHex: 0x090b10,
    primaryHex: 0xb6becf,
    secondaryHex: 0x6c7486,
    accentHex: 0xe2e7f2,
    portalHex: 0xaab8d4,
    secretHex: 0xd8dfee,
  },
  crystalline_frost: {
    bgHex: 0x101319,
    fogHex: 0x131720,
    primaryHex: 0xe5e9f2,
    secondaryHex: 0xa4adbe,
    accentHex: 0xffffff,
    portalHex: 0xd8e3f5,
    secretHex: 0xf1f4fa,
  },
};

export function MyUniverseLandscape2D({
  universe,
  selectedStructureId,
  onSelectStructure,
  compactHeaderMode = false,
}: {
  universe: PlayerUniverseStateDto;
  selectedStructureId: string | null;
  onSelectStructure: (structure: UniverseStructureNodeDto) => void;
  compactHeaderMode?: boolean;
}) {
  const structures = universe.structures;

  // Project 3D coordinates [x, y, z] onto 2D isometric-perspective SVG coordinates (viewBox 0 0 1000 460)
  const projectedNodes = useMemo(() => {
    return structures.map((node) => {
      const [x, y, z] = node.position;
      const sx = Math.max(85, Math.min(915, 500 + x * 24 + z * 8));
      const sy = Math.max(65, Math.min(395, 240 - y * 22 + z * 11));
      return {
        node,
        sx,
        sy,
      };
    });
  }, [structures]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-white/16 bg-[#0a0c10] ${
        compactHeaderMode ? 'h-64 sm:h-72' : 'h-[540px] sm:h-[620px]'
      }`}
      data-testid="my-universe-2d-landscape"
    >
      <svg
        viewBox="0 0 1000 460"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full select-none"
        role="img"
        aria-label="Paysage Liquid Glass évolutif MY UNIVERSE"
      >
        <defs>
          <linearGradient id="univ-bg-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#090b0f" />
            <stop offset="50%" stopColor="#12151d" />
            <stop offset="100%" stopColor="#07080b" />
          </linearGradient>
          <linearGradient id="univ-wave-1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.03)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.16)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.03)" />
          </linearGradient>
          <linearGradient id="univ-glass-node" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.42)" />
            <stop offset="100%" stopColor="rgba(180,190,210,0.12)" />
          </linearGradient>
          <radialGradient id="univ-core-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
            <stop offset="60%" stopColor="rgba(200,210,230,0.08)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>
        </defs>

        <rect width="1000" height="460" fill="url(#univ-bg-grad)" />

        {/* Central atmospheric refraction halo */}
        <circle cx="500" cy="235" r={160 + universe.worldRadius * 3} fill="url(#univ-core-glow)" />

        {/* Evolving Liquid Glass Wave Layers driven by total play time */}
        {Array.from({ length: universe.waveComplexityLayers }).map((_, idx) => {
          const yBase = 330 + idx * 14 - universe.waveComplexityLayers * 4;
          const amp = 22 + (idx % 3) * 10;
          const d = `M 0 ${yBase} Q 250 ${yBase - amp}, 500 ${yBase} T 1000 ${yBase} L 1000 460 L 0 460 Z`;
          return (
            <path
              key={`wave-layer-${idx}`}
              d={d}
              fill="url(#univ-wave-1)"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth={idx === 0 ? '1.4' : '0.8'}
              opacity={Math.max(0.2, 0.72 - idx * 0.06)}
            />
          );
        })}

        {/* Orbital rings & session constellations */}
        <ellipse
          cx="500"
          cy="240"
          rx="320"
          ry="110"
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeDasharray="6 8"
          strokeWidth="1"
        />
        <ellipse
          cx="500"
          cy="240"
          rx="210"
          ry="72"
          fill="none"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1"
        />

        {/* Session Orbital Particles */}
        {Array.from({ length: Math.min(72, universe.orbitalParticleCount) }).map((_, i) => {
          const angle = (i / Math.min(72, universe.orbitalParticleCount)) * Math.PI * 2;
          const radiusX = 130 + ((i * 37) % 290);
          const radiusY = 48 + ((i * 23) % 115);
          const px = 500 + Math.cos(angle) * radiusX;
          const py = 235 + Math.sin(angle) * radiusY;
          const r = 1.4 + (i % 3) * 0.9;
          return (
            <circle
              key={`orb-pt-${i}`}
              cx={px}
              cy={py}
              r={r}
              fill="rgba(245,247,252,0.72)"
            />
          );
        })}

        {/* Connecting harmonic filaments from Core Monolith to Islands & Portals */}
        {projectedNodes.map(({ node, sx, sy }) => {
          if (node.id === 'core-monolith' || node.category === 'fluid_wave_ridge') return null;
          return (
            <line
              key={`link-${node.id}`}
              x1={500}
              y1={240}
              x2={sx}
              y2={sy}
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1"
              strokeDasharray={node.category === 'secret_artifact' ? '3 4' : undefined}
            />
          );
        })}

        {/* Interactive Structures */}
        {projectedNodes.map(({ node, sx, sy }) => {
          const isSelected = selectedStructureId === node.id;
          const scale = Math.max(0.85, Math.min(1.65, node.scale));

          return (
            <g
              key={node.id}
              transform={`translate(${sx}, ${sy}) scale(${scale})`}
              onClick={() => onSelectStructure(node)}
              className="cursor-pointer transition-opacity hover:opacity-100"
              opacity={isSelected ? 1 : 0.9}
              role="button"
              tabIndex={0}
              aria-label={`${node.title} — ${node.statValueFormatted}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectStructure(node);
                }
              }}
            >
              {isSelected && (
                <circle
                  cx="0"
                  cy="0"
                  r="34"
                  fill="none"
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth="1.6"
                  strokeDasharray="4 4"
                />
              )}

              {node.category === 'geometric_monolith' && (
                <g>
                  <polygon
                    points="0,-28 22,0 0,28 -22,0"
                    fill="url(#univ-glass-node)"
                    stroke="rgba(255,255,255,0.85)"
                    strokeWidth="1.6"
                  />
                  <polygon
                    points="0,-16 12,0 0,16 -12,0"
                    fill="rgba(255,255,255,0.28)"
                    stroke="rgba(255,255,255,0.5)"
                    strokeWidth="1"
                  />
                </g>
              )}

              {node.category === 'floating_island' && (
                <g>
                  <ellipse
                    cx="0"
                    cy="6"
                    rx="26"
                    ry="10"
                    fill="rgba(30,35,46,0.9)"
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="-22,6 22,6 12,22 -12,22"
                    fill="rgba(18,22,30,0.95)"
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1"
                  />
                  <polygon
                    points="0,-20 9,2 -9,2"
                    fill="url(#univ-glass-node)"
                    stroke="rgba(255,255,255,0.8)"
                    strokeWidth="1.3"
                  />
                </g>
              )}

              {node.category === 'crystal_spire' && (
                <g>
                  <polygon
                    points="0,-24 10,8 -10,8"
                    fill="url(#univ-glass-node)"
                    stroke="rgba(255,255,255,0.78)"
                    strokeWidth="1.3"
                  />
                  <polygon
                    points="-12,-10 -4,10 -16,10"
                    fill="rgba(255,255,255,0.24)"
                    stroke="rgba(255,255,255,0.5)"
                    strokeWidth="1"
                  />
                  <polygon
                    points="12,-12 16,10 4,10"
                    fill="rgba(255,255,255,0.24)"
                    stroke="rgba(255,255,255,0.5)"
                    strokeWidth="1"
                  />
                </g>
              )}

              {node.category === 'stargate_portal' && (
                <g>
                  <circle
                    cx="0"
                    cy="0"
                    r="20"
                    fill="rgba(220,232,255,0.14)"
                    stroke="rgba(255,255,255,0.9)"
                    strokeWidth="2.2"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="13"
                    fill="rgba(255,255,255,0.25)"
                    stroke="rgba(255,255,255,0.6)"
                    strokeWidth="1"
                  />
                </g>
              )}

              {node.category === 'secret_artifact' && (
                <g>
                  <circle
                    cx="0"
                    cy="0"
                    r="18"
                    fill="none"
                    stroke="rgba(255,255,255,0.7)"
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="0,-14 12,7 -12,7"
                    fill="rgba(255,255,255,0.32)"
                    stroke="rgba(255,255,255,0.9)"
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="0,14 12,-7 -12,-7"
                    fill="rgba(255,255,255,0.18)"
                    stroke="rgba(255,255,255,0.7)"
                    strokeWidth="1.2"
                  />
                </g>
              )}

              {node.category === 'fluid_wave_ridge' && (
                <g>
                  <path
                    d="M -22 0 Q 0 -14, 22 0 Q 0 14, -22 0 Z"
                    fill="rgba(255,255,255,0.18)"
                    stroke="rgba(255,255,255,0.55)"
                    strokeWidth="1.2"
                  />
                </g>
              )}

              {!compactHeaderMode && (
                <text
                  x="0"
                  y="34"
                  textAnchor="middle"
                  fill="rgba(244,246,250,0.92)"
                  fontSize="9.5"
                  fontFamily="Inter, sans-serif"
                  fontWeight="600"
                >
                  {node.title.length > 22 ? `${node.title.slice(0, 20)}…` : node.title}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function buildProceduralStructureMesh(
  node: UniverseStructureNodeDto,
  palette: (typeof AMBIENT_PALETTES)['liquid_chrome'],
  isSelected: boolean,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(node.position[0], node.position[1], node.position[2]);
  const s = Math.max(0.75, Math.min(2.2, node.scale));
  group.scale.set(s, s, s);
  group.userData = {
    structureId: node.id,
    category: node.category,
    baseY: node.position[1],
  };

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: isSelected ? 0xffffff : palette.primaryHex,
    metalness: 0.25,
    roughness: 0.14,
    transmission: 0.55,
    thickness: 1.2,
    ior: 1.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    emissive: isSelected ? 0x3a4252 : 0x11151d,
    emissiveIntensity: isSelected ? 0.65 : 0.22,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e26,
    metalness: 0.82,
    roughness: 0.24,
  });

  const brightCoreMat = new THREE.MeshStandardMaterial({
    color: palette.accentHex,
    emissive: palette.primaryHex,
    emissiveIntensity: isSelected ? 1.1 : 0.6,
    metalness: 0.5,
    roughness: 0.15,
  });

  if (node.category === 'geometric_monolith') {
    // Articulated 5-part Core Monolith / Harmonic Prism
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.75, 0.38, 8), darkMetalMat);
    basePlinth.position.y = -1.1;
    group.add(basePlinth);

    const lowerRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.06, 12, 48), brightCoreMat);
    lowerRing.rotation.x = Math.PI / 2;
    lowerRing.position.y = -0.82;
    group.add(lowerRing);

    const mainOctahedron = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), glassMat);
    mainOctahedron.scale.set(0.88, 1.45, 0.88);
    mainOctahedron.position.y = 0.25;
    group.add(mainOctahedron);

    const innerCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), brightCoreMat);
    innerCore.position.y = 0.25;
    group.add(innerCore);

    const orbitalGyro = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.045, 12, 64), glassMat);
    orbitalGyro.rotation.set(Math.PI / 3, Math.PI / 6, 0);
    orbitalGyro.position.y = 0.25;
    group.add(orbitalGyro);
  } else if (node.category === 'floating_island') {
    // Articulated 5-part Floating Game Island
    const lowerCone = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.6, 7), darkMetalMat);
    lowerCone.rotation.x = Math.PI;
    lowerCone.position.y = -0.85;
    group.add(lowerCone);

    const upperDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.45, 0.35, 7), glassMat);
    upperDeck.position.y = 0.1;
    group.add(upperDeck);

    const centralSpire = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.35, 6), brightCoreMat);
    centralSpire.position.y = 0.95;
    group.add(centralSpire);

    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.04, 10, 48), glassMat);
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.y = 0.25;
    group.add(haloRing);
  } else if (node.category === 'crystal_spire') {
    // Articulated 4-part Achievement Crystal Cluster
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.3, 6), darkMetalMat);
    socket.position.y = -0.7;
    group.add(socket);

    const mainCrystal = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.85, 5), glassMat);
    mainCrystal.position.y = 0.35;
    group.add(mainCrystal);

    const sideCrystalA = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.15, 5), brightCoreMat);
    sideCrystalA.position.set(0.42, 0.0, 0.2);
    sideCrystalA.rotation.z = -0.28;
    group.add(sideCrystalA);

    const sideCrystalB = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.05, 5), brightCoreMat);
    sideCrystalB.position.set(-0.4, -0.05, -0.18);
    sideCrystalB.rotation.z = 0.32;
    group.add(sideCrystalB);
  } else if (node.category === 'stargate_portal') {
    // Articulated 4-part Completed Game Stargate Portal
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.32, 0.9), darkMetalMat);
    plinth.position.y = -1.25;
    group.add(plinth);

    const outerArch = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.14, 16, 48), darkMetalMat);
    outerArch.position.y = 0.15;
    group.add(outerArch);

    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.06, 12, 48), brightCoreMat);
    innerRing.position.y = 0.15;
    group.add(innerRing);

    const portalHorizon = new THREE.Mesh(new THREE.CircleGeometry(1.06, 36), glassMat);
    portalHorizon.position.y = 0.15;
    group.add(portalHorizon);
  } else if (node.category === 'secret_artifact') {
    // Articulated 3-part Secret Astral Artifact
    const starCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.65, 0), brightCoreMat);
    group.add(starCore);

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.045, 12, 42), glassMat);
    ringA.rotation.x = Math.PI / 4;
    group.add(ringA);

    const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.035, 12, 42), glassMat);
    ringB.rotation.y = Math.PI / 3;
    group.add(ringB);
  } else {
    // fluid_wave_ridge
    const waveArc = new THREE.Mesh(
      new THREE.TorusGeometry(1.8, 0.11, 12, 36, Math.PI * 0.75),
      glassMat,
    );
    waveArc.rotation.x = Math.PI / 2;
    group.add(waveArc);
  }

  if (isSelected) {
    const selectionRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.055, 12, 48),
      brightCoreMat,
    );
    selectionRing.rotation.x = Math.PI / 2;
    selectionRing.position.y = -0.4;
    group.add(selectionRing);
  }

  return group;
}

export function MyUniverseViewport({
  universe,
  selectedStructureId,
  onSelectStructure,
  onChangeMode,
  onToggleAutoRotate,
  onChangeAmbientPreset,
  compactHeaderMode = false,
}: MyUniverseViewportProps) {
  const [renderMode, setRenderMode] = useState<'3d' | '2d'>(universe.preferredRenderMode || '3d');
  const [webglFailed, setWebglFailed] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const resetCameraRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setRenderMode(universe.preferredRenderMode || '3d');
  }, [universe.preferredRenderMode]);

  useEffect(() => {
    if (renderMode !== '3d' || webglFailed) return;
    const host = canvasHostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      setRenderMode('2d');
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software|angle.*basic/i.test(unmasked);

    const width = Math.max(320, host.clientWidth || 860);
    const height = Math.max(260, host.clientHeight || 540);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;

    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const palette = AMBIENT_PALETTES[universe.ambientPreset] || AMBIENT_PALETTES.liquid_chrome;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(palette.bgHex);
    scene.fog = new THREE.FogExp2(palette.fogHex, 0.018);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 220);
    camera.position.set(0, 11.5, 24.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxDistance = 52;
    controls.minDistance = 6;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.autoRotate = Boolean(universe.cameraAutoRotate) && !isSoftwareGl;
    controls.autoRotateSpeed = 0.65;

    resetCameraRef.current = () => {
      camera.position.set(0, 11.5, 24.5);
      controls.target.set(0, 0.5, 0);
      controls.update();
    };

    // Lights
    const ambientLight = new THREE.AmbientLight(0xd8deea, 0.55);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
    keyLight.position.set(14, 22, 16);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9aa6bc, 1.1);
    rimLight.position.set(-16, 10, -14);
    scene.add(rimLight);

    // Liquid Glass Basin Floor Rings
    const basinGroup = new THREE.Group();
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x262c38,
      metalness: 0.78,
      roughness: 0.22,
    });
    for (let i = 0; i < Math.min(10, universe.waveComplexityLayers); i++) {
      const radius = 3.5 + i * 2.1;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.06 + (i % 2) * 0.03, 12, 72),
        ringMat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -2.4 - i * 0.12;
      basinGroup.add(ring);
    }
    scene.add(basinGroup);

    // Orbital Session Particles
    const particleCount = Math.min(140, universe.orbitalParticleCount);
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const angle = (i / particleCount) * Math.PI * 2;
      const r = 4.5 + ((i * 19) % 16);
      const y = -1.2 + ((i * 7) % 9) * 0.7;
      particlePositions[i * 3] = Math.cos(angle) * r;
      particlePositions[i * 3 + 1] = y;
      particlePositions[i * 3 + 2] = Math.sin(angle) * r;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xe8ecf5,
      size: 0.18,
      transparent: true,
      opacity: 0.82,
    });
    const particleSystem = new THREE.Points(particleGeo, particleMat);
    scene.add(particleSystem);

    // Build Articulated Structures
    const structureGroups: THREE.Group[] = [];
    const structureMap = new Map<string, UniverseStructureNodeDto>();

    for (const node of universe.structures) {
      structureMap.set(node.id, node);
      const grp = buildProceduralStructureMesh(
        node,
        palette,
        node.id === selectedStructureId,
      );
      scene.add(grp);
      structureGroups.push(grp);
    }

    // Raycasting for Click-to-Inspect
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // Dragged camera, not a click

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(structureGroups, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.structureId) {
          obj = obj.parent;
        }
        const hitId = obj?.userData?.structureId as string | undefined;
        if (hitId && structureMap.has(hitId)) {
          onSelectStructure(structureMap.get(hitId)!);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, entry.contentRect.width);
        const h = Math.max(240, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(host);

    // Render loop with Software WebGL fenceSync guard so headless Chromium never stalls
    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    const gl2 = gl instanceof WebGL2RenderingContext ? gl : null;

    function afterDraw(cb: () => void) {
      if (!gl2 || !isSoftwareGl) {
        rafId = requestAnimationFrame(cb);
        return;
      }
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl2.flush();
      const poll = () => {
        if (disposed) return;
        if (!sync) {
          cb();
          return;
        }
        const status = gl2.clientWaitSync(sync, 0, 0);
        if (status === gl2.TIMEOUT_EXPIRED) {
          timerId = window.setTimeout(poll, 16);
        } else {
          gl2.deleteSync(sync);
          cb();
        }
      };
      timerId = window.setTimeout(poll, 16);
    }

    let elapsed = 0;
    const tick = () => {
      if (disposed) return;
      elapsed += 0.016;

      for (let i = 0; i < structureGroups.length; i++) {
        const g = structureGroups[i];
        const baseY = Number(g.userData.baseY || 0);
        g.position.y = baseY + Math.sin(elapsed * 1.4 + i) * 0.12;
        if (g.userData.category === 'geometric_monolith' || g.userData.category === 'secret_artifact') {
          g.rotation.y += 0.006;
        }
      }
      particleSystem.rotation.y += 0.0018;

      controls.update();
      renderer.render(scene, camera);
      afterDraw(tick);
    };

    // Perform initial synchronous render immediately so canvas is populated on frame 0
    controls.update();
    renderer.render(scene, camera);
    afterDraw(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [
    renderMode,
    webglFailed,
    universe,
    selectedStructureId,
    onSelectStructure,
  ]);

  const handleToggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    if (!document.fullscreenElement && document.fullscreenEnabled) {
      try {
        await el.requestFullscreen();
        setIsFullscreen(true);
        return;
      } catch {
        // Fallback to state toggle
      }
    } else if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
      return;
    }
    setIsFullscreen((v) => !v);
  };

  return (
    <div
      ref={wrapperRef}
      className={`relative overflow-hidden rounded-2xl border border-white/16 bg-[#0a0c10] shadow-2xl ${
        isFullscreen
          ? 'fixed inset-0 z-50 h-screen w-screen rounded-none'
          : compactHeaderMode
            ? 'h-72 w-full'
            : 'h-[560px] sm:h-[640px] w-full'
      }`}
    >
      {renderMode === '3d' && !webglFailed ? (
        <div
          ref={canvasHostRef}
          data-testid="my-universe-3d-canvas"
          className="h-full w-full cursor-grab active:cursor-grabbing"
        />
      ) : (
        <MyUniverseLandscape2D
          universe={universe}
          selectedStructureId={selectedStructureId}
          onSelectStructure={onSelectStructure}
          compactHeaderMode={compactHeaderMode}
        />
      )}

      {/* Top-Left Seed & Status Badge (No backdrop-filter over active WebGL canvas) */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-white/16 bg-zinc-950/92 px-3 py-1.5 text-xs font-medium text-ink-primary shadow-lg">
          <Sparkles className="h-3.5 w-3.5 text-ink-secondary" />
          <span>MY UNIVERSE</span>
          <span className="font-mono text-[11px] text-ink-muted">
            Seed #{universe.seedHash.slice(0, 8)}
          </span>
        </div>
        <div className="pointer-events-auto hidden items-center gap-2 rounded-xl border border-white/12 bg-zinc-950/88 px-3 py-1.5 font-mono text-[11px] text-ink-secondary sm:inline-flex">
          <span>{universe.structures.length} structures</span>
          <span>·</span>
          <span>{universe.waveComplexityLayers} strates de vagues</span>
          <span>·</span>
          <span>{universe.orbitalParticleCount} particules</span>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (Follows Three.js Skill Directive) */}
      {!compactHeaderMode && (
        <div className=" absolute bottom-4 left-1/2 z-10 w-[94%] max-w-3xl -translate-x-1/2">
          <div className="rounded-2xl border border-white/18 bg-zinc-950/95 px-4 py-2.5 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = renderMode === '3d' ? '2d' : '3d';
                    setRenderMode(next);
                    onChangeMode?.(next);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.1] px-3 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-white/[0.18]"
                >
                  {renderMode === '3d' ? (
                    <>
                      <Box className="h-3.5 w-3.5" />
                      <span>Mode 3D WebGL Actif (Passer en 2D)</span>
                    </>
                  ) : (
                    <>
                      <Layers className="h-3.5 w-3.5" />
                      <span>Mode 2D Liquid Glass Actif (Passer en 3D)</span>
                    </>
                  )}
                </button>

                {renderMode === '3d' && (
                  <button
                    type="button"
                    onClick={() => resetCameraRef.current?.()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/14 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
                    title="Réinitialiser l'angle de caméra"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Caméra</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleFullscreen()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/14 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span>Quitter plein écran</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>Plein écran</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setDockCollapsed((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/14 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
                  aria-expanded={!dockCollapsed}
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>Contrôles</span>
                  {dockCollapsed ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {!dockCollapsed && (
              <div className="mt-3 grid grid-cols-1 gap-2 border-t border-white/10 pt-2.5 sm:grid-cols-3">
                {/* Ambient Preset Selector */}
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                    Atmosphère Liquid Glass
                  </label>
                  <select
                    value={universe.ambientPreset}
                    onChange={(e) =>
                      onChangeAmbientPreset?.(
                        e.target.value as
                          | 'liquid_chrome'
                          | 'obsidian_nebula'
                          | 'crystalline_frost',
                      )
                    }
                    className="w-full rounded-lg border border-white/14 bg-zinc-900 px-2.5 py-1.5 text-xs text-ink-primary"
                  >
                    <option value="liquid_chrome">Chrome Liquide (Gris Titane)</option>
                    <option value="obsidian_nebula">Nébuleuse d’Obsidienne (Gris Profond)</option>
                    <option value="crystalline_frost">Givre Cristallin (Argenté Clair)</option>
                  </select>
                </div>

                {/* Quick Structure Teleporter */}
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                    Inspecter une structure ({universe.structures.length})
                  </label>
                  <select
                    value={selectedStructureId || universe.structures[0]?.id || ''}
                    onChange={(e) => {
                      const found = universe.structures.find((s) => s.id === e.target.value);
                      if (found) onSelectStructure(found);
                    }}
                    className="w-full rounded-lg border border-white/14 bg-zinc-900 px-2.5 py-1.5 text-xs text-ink-primary"
                  >
                    {universe.structures.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} ({s.statValueFormatted})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Camera Rotation Toggle */}
                <div className="flex flex-col justify-end">
                  <button
                    type="button"
                    onClick={() => onToggleAutoRotate?.(!universe.cameraAutoRotate)}
                    className="w-full rounded-lg border border-white/14 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
                  >
                    Rotation orbitale :{' '}
                    <span className="font-semibold text-ink-primary">
                      {universe.cameraAutoRotate ? 'Activée' : 'Manuelle'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
