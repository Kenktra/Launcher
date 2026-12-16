import { useEffect, useRef } from 'react';
import { useThemeStore } from '@/stores/themeStore';
import { useLauncherStore } from '../store';
import { useEffectiveReducedMotion } from '../useEffectiveReducedMotion';
import { usePreferencesSelector } from '../preferences';
import './backgrounds.css';

export type CanvasBackgroundId = 'dedsec' | 'constellation' | 'ripple';

interface CanvasSceneProps {
  id: CanvasBackgroundId;
  preview?: boolean;
  paused?: boolean;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface SceneColors {
  primary: Rgb;
  secondary: Rgb;
  canvas: Rgb;
}

function parseColor(value: string, fallback: Rgb): Rgb {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) {
    const numeric = Number.parseInt(hex[1], 16);
    return { r: (numeric >> 16) & 255, g: (numeric >> 8) & 255, b: numeric & 255 };
  }
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(value.trim());
  if (rgb) return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) };
  return fallback;
}

function readColors(host: HTMLElement): SceneColors {
  const styles = getComputedStyle(host);
  return {
    primary: parseColor(styles.getPropertyValue('--accent-primary'), { r: 255, g: 45, b: 85 }),
    secondary: parseColor(styles.getPropertyValue('--accent-secondary'), { r: 230, g: 234, b: 242 }),
    canvas: parseColor(styles.getPropertyValue('--bg-canvas'), { r: 7, g: 8, b: 10 }),
  };
}

function rgba(color: Rgb, alpha: number): string {
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${Math.max(0, Math.min(1, alpha))})`;
}

interface Reticle {
  x: number;
  y: number;
  angle: number;
}

interface CodeColumn {
  x: number;
  y: number;
  speed: number;
  glyphs: string[];
  size: number;
}

interface SkylineWindow {
  x: number;
  y: number;
  width: number;
  height: number;
  lit: boolean;
  primary: boolean;
  phase: number;
}

interface SkylineBuilding {
  x: number;
  width: number;
  top: number;
  windows: SkylineWindow[];
  antenna: boolean;
}

interface NetworkNode {
  x: number;
  y: number;
  radius: number;
  phase: number;
}

interface DataPacket {
  from: number;
  to: number;
  progress: number;
  speed: number;
}

interface ClickRing {
  x: number;
  y: number;
  radius: number;
  life: number;
}

interface DedsecModel {
  columns: CodeColumn[];
  reticle: Reticle;
  nextGlitch: number;
  glitchUntil: number;
  scan: number;
  horizon: number;
  skyline: SkylineBuilding[];
  nodes: NetworkNode[];
  packets: DataPacket[];
  target: number;
  nextTarget: number;
  rings: ClickRing[];
}

interface StarNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bright: number;
}

interface RippleRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  width: number;
}

interface RippleModel {
  rings: RippleRing[];
  nextAmbient: number;
}

type SceneModel = DedsecModel | StarNode[] | RippleModel;

const CODE_GLYPHS = '01<>[]{}#$%&*/\\=+ABCDEFXYZ';
const HEX_GLYPHS = '0123456789ABCDEF';

function randomGlyph(): string {
  return CODE_GLYPHS[Math.floor(Math.random() * CODE_GLYPHS.length)] ?? '0';
}

function randomHex(): string {
  return HEX_GLYPHS[Math.floor(Math.random() * HEX_GLYPHS.length)] ?? '0';
}

function createSkyline(width: number, height: number, horizon: number): SkylineBuilding[] {
  const buildings: SkylineBuilding[] = [];
  let x = -12;
  while (x < width + 16) {
    const buildingWidth = Math.max(22, 28 + Math.random() * Math.min(72, width * 0.08));
    const buildingHeight = height * (0.04 + Math.random() * 0.16);
    const top = horizon - buildingHeight;
    const columns = Math.max(1, Math.floor(buildingWidth / 10));
    const rows = Math.max(1, Math.floor(buildingHeight / 8));
    const windows: SkylineWindow[] = [];
    for (let column = 0; column < columns; column += 1) {
      for (let row = 0; row < rows; row += 1) {
        if (Math.random() > 0.34) continue;
        windows.push({
          x: x + 4 + column * 9 + (Math.random() - 0.5) * 1.5,
          y: top + 5 + row * 7,
          width: 2.4 + Math.random() * 2,
          height: 2 + Math.random() * 2,
          lit: Math.random() > 0.25,
          primary: Math.random() > 0.4,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
    buildings.push({
      x,
      width: buildingWidth,
      top,
      windows,
      antenna: Math.random() < 0.16,
    });
    x += buildingWidth + 2 + Math.random() * 11;
  }
  return buildings;
}

function createDedsecModel(width: number, height: number): DedsecModel {
  const horizon = height * 0.55;
  const columnsCount = Math.max(9, Math.min(30, Math.round(width / 54)));
  const columns: CodeColumn[] = Array.from({ length: columnsCount }, (_, index) => {
    const size = Math.max(7, Math.min(13, width / 86));
    return {
      x: ((index + 0.5) / columnsCount) * width + (Math.random() - 0.5) * 10,
      y: Math.random() * height * 1.4 - height * 0.2,
      speed: 22 + Math.random() * 52,
      size,
      glyphs: Array.from({ length: 10 }, randomGlyph),
    };
  });

  const nodeCount = Math.max(8, Math.min(18, Math.round(width / 78)));
  const nodes: NetworkNode[] = Array.from({ length: nodeCount }, () => ({
    x: width * (0.06 + Math.random() * 0.88),
    y: height * (0.08 + Math.random() * 0.4),
    radius: 1 + Math.random() * 1.7,
    phase: Math.random() * Math.PI * 2,
  }));

  const packets: DataPacket[] = Array.from({ length: 9 }, () => {
    const from = Math.floor(Math.random() * nodes.length);
    let to = Math.floor(Math.random() * nodes.length);
    if (to === from) to = (to + 1) % nodes.length;
    return { from, to, progress: Math.random(), speed: 0.18 + Math.random() * 0.35 };
  });

  return {
    columns,
    reticle: { x: width * 0.68, y: horizon * 0.82, angle: 0 },
    nextGlitch: 1.4,
    glitchUntil: 0,
    scan: 0,
    horizon,
    skyline: createSkyline(width, height, horizon),
    nodes,
    packets,
    target: 0,
    nextTarget: 2.6,
    rings: [],
  };
}

function createConstellationModel(width: number, height: number): StarNode[] {
  const count = Math.max(26, Math.min(78, Math.round((width * height) / 22_000)));
  return Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 13,
    vy: (Math.random() - 0.5) * 13,
    radius: 0.9 + Math.random() * 1.8,
    bright: 0.28 + Math.random() * 0.6,
  }));
}

function createRippleModel(): RippleModel {
  return { rings: [], nextAmbient: 0.6 };
}

function spawnRipple(model: RippleModel, x: number, y: number, scale: number, count = 1): void {
  for (let index = 0; index < count; index += 1) {
    model.rings.push({
      x,
      y,
      maxRadius: scale * (0.35 + Math.random() * 0.55),
      radius: index * 9,
      life: 1,
      width: 1 + Math.random() * 1.4,
    });
  }
  if (model.rings.length > 40) model.rings.splice(0, model.rings.length - 40);
}

/**
 * Scènes dessinées sur canvas : le fond DedSec et les fonds réellement
 * interactifs (constellation, ondes). Le rendu respecte les animations
 * réduites et reste figé dans les vignettes tant que la souris ne les survole
 * pas.
 */
export function CanvasScene({ id, preview = false, paused = false }: CanvasSceneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useEffectiveReducedMotion();
  const settingsPerformanceMode = useLauncherStore((state) => state.settings.performanceMode);
  const ecoMode = usePreferencesSelector((preferences) => preferences.performance.ecoMode);
  const performanceMode = settingsPerformanceMode || ecoMode;
  const themeId = useThemeStore((state) => state.themeId);

  useEffect(() => {
    const metaEnv = (import.meta as { env?: { MODE?: string } }).env;
    if (metaEnv?.MODE === 'test') return;
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    let width = 1;
    let height = 1;
    let model: SceneModel | null = null;
    let frameId = 0;
    let running: boolean = !paused && !performanceMode;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastRippleSpawn = 0;
    let lastPointer = { x: 0, y: 0, active: false, at: 0 };

    const colors = readColors(host);
    const pointer = { x: 0.5, y: 0.5, px: 0, py: 0, active: false, inside: false };

    const updatePointerFromEvent = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      pointer.x = x;
      pointer.y = y;
      pointer.px = x * width;
      pointer.py = y * height;
      pointer.active = true;
      pointer.inside = inside;
      lastPointer = { x: pointer.px, y: pointer.py, active: true, at: performance.now() };
      return { x: pointer.px, y: pointer.py, inside };
    };

    const onPointerMove = (event: PointerEvent) => {
      const point = updatePointerFromEvent(event);
      if (!point || reducedMotion || performanceMode) return;
      if (id === 'ripple' && model && 'nextAmbient' in model && point.inside) {
        const now = performance.now();
        if (now - lastRippleSpawn > 90) {
          lastRippleSpawn = now;
          spawnRipple(model, point.x, point.y, Math.min(width, height));
        }
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      const point = updatePointerFromEvent(event);
      if (!point || reducedMotion || performanceMode) return;
      if (id === 'ripple' && model && 'nextAmbient' in model) {
        spawnRipple(model, point.x, point.y, Math.min(width, height) * 1.15, 7);
      }
      if (id === 'dedsec' && model && 'columns' in model) {
        model.glitchUntil = elapsed + 0.45;
        model.rings.push({ x: point.x, y: point.y, radius: 14, life: 1 });
        if (model.rings.length > 6) model.rings.splice(0, model.rings.length - 6);
      }
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      const nextWidth = Math.max(1, Math.round(rect.width));
      const nextHeight = Math.max(1, Math.round(rect.height));
      if (nextWidth === width && nextHeight === height && model) return;
      width = nextWidth;
      height = nextHeight;
      const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      model =
        id === 'dedsec'
          ? createDedsecModel(width, height)
          : id === 'constellation'
            ? createConstellationModel(width, height)
            : createRippleModel();
      draw(0);
    };

    const drawDedsec = (scene: DedsecModel, dt: number) => {
      const { horizon } = scene;
      const hasPointer = pointer.active && performance.now() - lastPointer.at < 3200;
      const parallax = -((hasPointer ? pointer.px / Math.max(1, width) : 0.5) - 0.5) * 22;

      const gradient = context.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, `rgb(${colors.canvas.r}, ${colors.canvas.g}, ${colors.canvas.b})`);
      gradient.addColorStop(0.55, '#0B0E14');
      gradient.addColorStop(1, '#050608');
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);

      const cityGlow = context.createRadialGradient(
        width * 0.52,
        horizon,
        0,
        width * 0.52,
        horizon,
        Math.max(width, height) * 0.78,
      );
      cityGlow.addColorStop(0, rgba(colors.primary, 0.13));
      cityGlow.addColorStop(0.42, rgba(colors.primary, 0.045));
      cityGlow.addColorStop(1, rgba(colors.primary, 0));
      context.fillStyle = cityGlow;
      context.fillRect(0, 0, width, height);

      const topHaze = context.createLinearGradient(0, 0, 0, horizon);
      topHaze.addColorStop(0, 'rgba(0, 0, 0, 0.36)');
      topHaze.addColorStop(1, 'rgba(0, 0, 0, 0)');
      context.fillStyle = topHaze;
      context.fillRect(0, 0, width, horizon);

      // Ville surveillée : silhouette et fenêtres allumées.
      context.save();
      context.translate(parallax, 0);
      for (const building of scene.skyline) {
        context.fillStyle = '#06080C';
        context.fillRect(building.x, building.top, building.width, height - building.top);
        context.strokeStyle = rgba(colors.primary, 0.12);
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(building.x, building.top + 0.5);
        context.lineTo(building.x + building.width, building.top + 0.5);
        context.stroke();

        for (const window of building.windows) {
          if (!window.lit) {
            context.fillStyle = rgba(colors.secondary, 0.035);
          } else {
            const flicker = 0.45 + 0.55 * Math.abs(Math.sin(elapsed * 1.3 + window.phase));
            context.fillStyle = rgba(window.primary ? colors.primary : colors.secondary, 0.1 + flicker * 0.32);
          }
          context.fillRect(window.x, window.y, window.width, window.height);
        }

        if (building.antenna) {
          const antennaX = building.x + building.width * 0.62;
          const antennaTop = building.top - 6 - (building.width % 9);
          context.strokeStyle = rgba(colors.secondary, 0.18);
          context.beginPath();
          context.moveTo(antennaX, building.top);
          context.lineTo(antennaX, antennaTop);
          context.stroke();
          const blink = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 2.6 + building.x));
          context.fillStyle = rgba(colors.primary, blink);
          context.beginPath();
          context.arc(antennaX, antennaTop, 1.4, 0, Math.PI * 2);
          context.fill();
        }
      }
      context.restore();

      const horizonLine = context.createLinearGradient(0, 0, width, 0);
      horizonLine.addColorStop(0, rgba(colors.primary, 0));
      horizonLine.addColorStop(0.5, rgba(colors.primary, 0.42));
      horizonLine.addColorStop(1, rgba(colors.primary, 0.02));
      context.fillStyle = horizonLine;
      context.fillRect(0, horizon, width, 1);

      // Sol en perspective.
      const vanishX = width * 0.5;
      context.lineWidth = 1;
      context.strokeStyle = rgba(colors.primary, 0.14);
      for (let index = 0; index <= 12; index += 1) {
        const ratio = index / 12;
        const bottomX = (ratio - 0.5) * width * 2.6 + vanishX;
        context.beginPath();
        context.moveTo(vanishX, horizon);
        context.lineTo(bottomX, height);
        context.stroke();
      }
      const gridScroll = (elapsed * 0.22) % 1;
      for (let index = 0; index < 15; index += 1) {
        const depth = (index + gridScroll) / 15;
        const y = horizon + depth * depth * (height - horizon);
        context.strokeStyle = rgba(colors.primary, 0.08 + depth * 0.12);
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(width, y);
        context.stroke();
      }

      // Réseau ctOS : liens, paquets et nœuds surveillés.
      const linkDistance = Math.max(72, Math.min(168, width * 0.17));
      for (let first = 0; first < scene.nodes.length; first += 1) {
        for (let second = first + 1; second < scene.nodes.length; second += 1) {
          const a = scene.nodes[first];
          const b = scene.nodes[second];
          const distance = Math.hypot(a.x - b.x, a.y - b.y);
          if (distance >= linkDistance) continue;
          context.strokeStyle = rgba(colors.secondary, (1 - distance / linkDistance) * 0.11);
          context.lineWidth = 0.7;
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.lineTo(b.x, b.y);
          context.stroke();
        }
      }

      for (const packet of scene.packets) {
        packet.progress += packet.speed * dt;
        if (packet.progress > 1) {
          packet.progress = 0;
          packet.from = packet.to;
          packet.to = Math.floor(Math.random() * scene.nodes.length);
          if (packet.to === packet.from) packet.to = (packet.to + 1) % scene.nodes.length;
        }
        const from = scene.nodes[packet.from];
        const to = scene.nodes[packet.to];
        if (!from || !to) continue;
        const x = from.x + (to.x - from.x) * packet.progress;
        const y = from.y + (to.y - from.y) * packet.progress;
        const tail = Math.max(0, packet.progress - 0.18);
        context.strokeStyle = rgba(colors.primary, 0.2);
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(from.x + (to.x - from.x) * tail, from.y + (to.y - from.y) * tail);
        context.lineTo(x, y);
        context.stroke();
        context.fillStyle = rgba(colors.primary, 0.78);
        context.beginPath();
        context.arc(x, y, 1.5, 0, Math.PI * 2);
        context.fill();
      }

      for (const node of scene.nodes) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.8 + node.phase);
        context.strokeStyle = rgba(colors.primary, 0.12 + pulse * 0.16);
        context.lineWidth = 0.8;
        context.beginPath();
        context.arc(node.x, node.y, node.radius + 3 + pulse * 4, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = rgba(colors.secondary, 0.32 + pulse * 0.24);
        context.beginPath();
        context.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        context.fill();
      }

      const targetNode = scene.nodes[scene.target];
      if (targetNode) {
        const size = 13 + Math.sin(elapsed * 2.2 + targetNode.phase) * 2;
        const alpha = 0.36 + 0.24 * Math.sin(elapsed * 4.2);
        context.strokeStyle = rgba(colors.primary, alpha);
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(targetNode.x - size, targetNode.y - size + 4);
        context.lineTo(targetNode.x - size, targetNode.y - size);
        context.lineTo(targetNode.x - size + 4, targetNode.y - size);
        context.moveTo(targetNode.x + size - 4, targetNode.y - size);
        context.lineTo(targetNode.x + size, targetNode.y - size);
        context.lineTo(targetNode.x + size, targetNode.y - size + 4);
        context.moveTo(targetNode.x - size, targetNode.y + size - 4);
        context.lineTo(targetNode.x - size, targetNode.y + size);
        context.lineTo(targetNode.x - size + 4, targetNode.y + size);
        context.moveTo(targetNode.x + size - 4, targetNode.y + size);
        context.lineTo(targetNode.x + size, targetNode.y + size);
        context.lineTo(targetNode.x + size, targetNode.y + size - 4);
        context.stroke();
        const labelSize = Math.max(6, Math.min(9, width / 96));
        context.font = `${labelSize}px ui-monospace, "Cascadia Code", monospace`;
        context.fillStyle = rgba(colors.secondary, 0.42);
        context.fillText(
          `ctOS // NODE ${String(scene.target + 1).padStart(2, '0')}`,
          targetNode.x + size + 5,
          targetNode.y + 3,
        );
      }

      // Pluie de code avec têtes lumineuses et glyphes corrompus.
      const fontSize = Math.max(7, Math.min(13, width / 86));
      context.font = `${fontSize}px ui-monospace, "Cascadia Code", monospace`;
      for (const column of scene.columns) {
        column.y += column.speed * dt;
        const total = column.glyphs.length * (fontSize + 4);
        if (column.y - total > height) {
          column.y = -Math.random() * height * 0.5;
          column.speed = 22 + Math.random() * 52;
          column.glyphs = column.glyphs.map(randomGlyph);
        }
        for (let index = 0; index < column.glyphs.length; index += 1) {
          const y = column.y - index * (fontSize + 4);
          if (y < -fontSize || y > height + fontSize) continue;
          const fade = 1 - index / column.glyphs.length;
          const corrupted = Math.random() > 0.955;
          context.fillStyle =
            index === 0
              ? rgba(colors.secondary, 0.72)
              : rgba(corrupted ? colors.primary : colors.primary, fade * 0.34);
          const glyph =
            Math.random() > 0.94 ? randomGlyph() : column.glyphs[index] ?? randomGlyph();
          column.glyphs[index] = glyph;
          context.fillText(glyph, column.x, y);
          if (corrupted) {
            context.fillStyle = rgba(colors.secondary, 0.1);
            context.fillText(glyph, column.x + 1.5, y - 0.5);
          }
        }
      }

      // Réticule : position, balayage radar et verrouillage.
      const driftX = width * (0.62 + Math.sin(elapsed * 0.21) * 0.14);
      const driftY = horizon * (0.8 + Math.cos(elapsed * 0.29) * 0.12);
      const targetX = hasPointer ? Math.max(width * 0.16, Math.min(width * 0.84, pointer.px)) : driftX;
      const targetY = hasPointer ? Math.max(height * 0.16, Math.min(height * 0.8, pointer.py)) : driftY;
      const reticle = scene.reticle;
      reticle.x += (targetX - reticle.x) * Math.min(1, dt * 5);
      reticle.y += (targetY - reticle.y) * Math.min(1, dt * 5);
      reticle.angle += dt * 0.5;
      const radius = Math.max(26, Math.min(110, Math.min(width, height) * 0.21));

      context.save();
      context.setLineDash([2, 9]);
      context.lineWidth = 1;
      context.strokeStyle = rgba(colors.primary, 0.12);
      context.beginPath();
      context.moveTo(0, reticle.y);
      context.lineTo(width, reticle.y);
      context.stroke();
      context.beginPath();
      context.moveTo(reticle.x, 0);
      context.lineTo(reticle.x, height);
      context.stroke();
      context.setLineDash([]);

      const nearest = [...scene.nodes]
        .map((node) => ({
          node,
          distance: Math.hypot(node.x - reticle.x, node.y - reticle.y),
        }))
        .sort((left, right) => left.distance - right.distance)
        .slice(0, 3);
      for (const link of nearest) {
        if (link.distance > Math.max(width, height) * 0.62) continue;
        context.setLineDash([3, 7]);
        context.strokeStyle = rgba(colors.primary, 0.14 + Math.sin(elapsed * 3 + link.node.phase) * 0.06);
        context.beginPath();
        context.moveTo(reticle.x, reticle.y);
        context.lineTo(link.node.x, link.node.y);
        context.stroke();
        context.setLineDash([]);
      }

      context.translate(reticle.x, reticle.y);
      context.strokeStyle = rgba(colors.primary, 0.52);
      context.lineWidth = 1.2;
      context.beginPath();
      context.arc(0, 0, radius, reticle.angle, reticle.angle + Math.PI * 0.64);
      context.stroke();
      context.beginPath();
      context.arc(0, 0, radius * 0.74, -reticle.angle * 1.4, -reticle.angle * 1.4 + Math.PI * 0.45);
      context.stroke();
      context.strokeStyle = rgba(colors.secondary, 0.24);
      context.beginPath();
      context.arc(0, 0, radius * 1.3, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = rgba(colors.primary, 0.4);
      const tick = radius * 0.18;
      for (let index = 0; index < 8; index += 1) {
        context.save();
        context.rotate((Math.PI / 4) * index + reticle.angle * 0.15);
        context.beginPath();
        context.moveTo(radius * 1.3, 0);
        context.lineTo(radius * 1.3 + (index % 2 === 0 ? tick : tick * 0.5), 0);
        context.stroke();
        context.restore();
      }
      context.strokeStyle = rgba(colors.primary, 0.07);
      context.lineWidth = radius * 0.34;
      context.beginPath();
      context.arc(0, 0, radius * 1.42, elapsed * 0.85, elapsed * 0.85 + 0.42);
      context.stroke();
      context.fillStyle = rgba(colors.primary, 0.72);
      context.beginPath();
      context.arc(0, 0, 2.2, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = rgba(colors.secondary, 0.22);
      context.strokeRect(-3.5, -3.5, 7, 7);
      context.restore();

      const labelSize = Math.max(6, Math.min(10, width / 86));
      context.font = `${labelSize}px ui-monospace, "Cascadia Code", monospace`;
      context.fillStyle = rgba(colors.primary, 0.5);
      context.fillText('DEDSEC // SIGNAL', reticle.x + radius * 0.86, reticle.y - radius * 0.36);
      context.fillStyle = rgba(colors.secondary, 0.22);
      context.fillText('ctOS NODE 07', reticle.x + radius * 0.86, reticle.y - radius * 0.1);
      context.fillStyle = rgba(colors.primary, 0.42);
      context.fillText('TARGET LOCK', reticle.x - radius * 1.9, reticle.y - radius * 0.5);

      // HUD discret : statut, uplink et coordonnées.
      if (width > 360) {
        const margin = Math.max(14, width * 0.025);
        const line = labelSize * 1.55;
        context.fillStyle = rgba(colors.primary, 0.72);
        context.fillText('ctOS // SURVEILLANCE', margin, margin + labelSize);
        context.fillStyle = rgba(colors.secondary, 0.3);
        context.fillText('NODE 07 · UPLINK 98%', margin, margin + labelSize + line);
        const blink = Math.sin(elapsed * 3.4) > -0.2;
        context.fillStyle = rgba(colors.primary, blink ? 0.85 : 0.2);
        context.fillRect(margin, margin + labelSize + line * 1.7, 4, 4);
        context.fillStyle = rgba(colors.secondary, 0.28);
        context.fillText('SIGNAL ACTIF', margin + 9, margin + labelSize + line * 1.9);

        const tickIndex = Math.floor(elapsed * 2);
        const hex = ((tickIndex * 2654435761) % 65536).toString(16).toUpperCase().padStart(4, '0');
        context.textAlign = 'right';
        context.fillStyle = rgba(colors.secondary, 0.28);
        context.fillText(`LINK 0x${hex}`, width - margin, margin + labelSize);
        context.fillStyle = rgba(colors.primary, 0.46);
        context.fillText('TRACE 48.8566 / 2.3522', width - margin, margin + labelSize + line);
        context.textAlign = 'left';
      }

      if (width > 220) {
        context.save();
        context.globalAlpha = 0.08;
        context.fillStyle = rgba(colors.secondary, 1);
        context.font = `700 ${Math.max(22, width * 0.085)}px ui-sans-serif, system-ui, sans-serif`;
        context.fillText('DEDSEC', 18, height - 18);
        context.globalAlpha = 0.42;
        context.font = `${labelSize}px ui-monospace, monospace`;
        context.fillStyle = rgba(colors.primary, 0.9);
        context.fillText('WE ARE THE RESISTANCE', 20, height - Math.max(30, width * 0.085) - 6);
        context.restore();
      }

      // Ondes de clic.
      scene.rings = scene.rings.filter((ring) => {
        ring.radius += (90 + ring.radius * 1.4) * dt;
        ring.life -= dt * 1.15;
        if (ring.life <= 0) return false;
        context.strokeStyle = rgba(colors.primary, ring.life * 0.45);
        context.lineWidth = 1.2;
        context.beginPath();
        context.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
        context.stroke();
        context.strokeStyle = rgba(colors.secondary, ring.life * 0.2);
        context.beginPath();
        context.arc(ring.x, ring.y, ring.radius * 0.7, 0, Math.PI * 2);
        context.stroke();
        return true;
      });

      if (elapsed > scene.nextTarget) {
        scene.target = Math.floor(Math.random() * scene.nodes.length);
        scene.nextTarget = elapsed + 2.4 + Math.random() * 2.6;
      }

      if (elapsed > scene.nextGlitch) {
        scene.glitchUntil = elapsed + 0.16;
        scene.nextGlitch = elapsed + 3.2 + Math.random() * 5;
      }
      if (elapsed < scene.glitchUntil) {
        for (let index = 0; index < 8; index += 1) {
          const y = Math.random() * height;
          const sliceHeight = Math.max(2, Math.random() * height * 0.09);
          context.fillStyle = rgba(
            index % 2 === 0 ? colors.primary : colors.secondary,
            0.07 + Math.random() * 0.11,
          );
          context.fillRect(Math.random() * width * 0.2 - width * 0.05, y, width * 0.9, sliceHeight);
        }
        context.fillStyle = rgba(colors.primary, 0.16);
        context.fillRect(0, Math.random() * height, width, 1);
        context.fillStyle = rgba(colors.secondary, 0.1);
        context.fillRect(0, Math.random() * height, width, 1);

        if (width > 220) {
          context.save();
          context.font = `700 ${Math.max(22, width * 0.085)}px ui-sans-serif, system-ui, sans-serif`;
          context.fillStyle = rgba(colors.primary, 0.13);
          context.fillText('DEDSEC', 22, height - 18);
          context.fillStyle = rgba(colors.secondary, 0.07);
          context.fillText('DEDSEC', 14, height - 20);
          context.restore();
        }

        context.font = `${labelSize}px ui-monospace, monospace`;
        for (let index = 0; index < 5; index += 1) {
          const fragment = `${randomHex()}${randomHex()}${randomGlyph()}`;
          context.fillStyle = rgba(index % 2 === 0 ? colors.primary : colors.secondary, 0.12);
          context.fillText(fragment, Math.random() * width, Math.random() * height);
        }
      }

      scene.scan = (scene.scan + dt * 0.09) % 1;
      const scanY = scene.scan * height;
      const scanGradient = context.createLinearGradient(0, scanY - 40, 0, scanY + 10);
      scanGradient.addColorStop(0, rgba(colors.primary, 0));
      scanGradient.addColorStop(0.75, rgba(colors.primary, 0.12));
      scanGradient.addColorStop(1, rgba(colors.secondary, 0.22));
      context.fillStyle = scanGradient;
      context.fillRect(0, scanY - 40, width, 50);
    };

    const drawConstellation = (nodes: StarNode[], dt: number) => {
      context.fillStyle = `rgb(${colors.canvas.r}, ${colors.canvas.g}, ${colors.canvas.b})`;
      context.fillRect(0, 0, width, height);
      const glow = context.createRadialGradient(
        width * 0.5,
        height * 0.45,
        0,
        width * 0.5,
        height * 0.45,
        Math.max(width, height) * 0.75,
      );
      glow.addColorStop(0, rgba(colors.primary, 0.09));
      glow.addColorStop(1, rgba(colors.canvas, 0));
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);

      const mouseActive = pointer.active && performance.now() - lastPointer.at < 4000;
      const mouseX = pointer.px;
      const mouseY = pointer.py;
      const threshold = Math.max(58, Math.min(142, width * 0.16));

      for (const node of nodes) {
        node.x += node.vx * dt;
        node.y += node.vy * dt;
        if (mouseActive && pointer.inside) {
          const dx = node.x - mouseX;
          const dy = node.y - mouseY;
          const distance = Math.hypot(dx, dy);
          if (distance > 0.001 && distance < 120) {
            const force = (1 - distance / 120) * 34;
            node.x += (dx / distance) * force * dt;
            node.y += (dy / distance) * force * dt;
          }
        }
        if (node.x < -20) node.x = width + 20;
        if (node.x > width + 20) node.x = -20;
        if (node.y < -20) node.y = height + 20;
        if (node.y > height + 20) node.y = -20;
      }

      for (let first = 0; first < nodes.length; first += 1) {
        for (let second = first + 1; second < nodes.length; second += 1) {
          const a = nodes[first];
          const b = nodes[second];
          const distance = Math.hypot(a.x - b.x, a.y - b.y);
          if (distance < threshold) {
            context.strokeStyle = rgba(colors.secondary, (1 - distance / threshold) * 0.2);
            context.lineWidth = 0.8;
            context.beginPath();
            context.moveTo(a.x, a.y);
            context.lineTo(b.x, b.y);
            context.stroke();
          }
        }
      }

      if (mouseActive && pointer.inside) {
        for (const node of nodes) {
          const distance = Math.hypot(node.x - mouseX, node.y - mouseY);
          if (distance < 190) {
            context.strokeStyle = rgba(colors.primary, (1 - distance / 190) * 0.55);
            context.lineWidth = 1;
            context.beginPath();
            context.moveTo(node.x, node.y);
            context.lineTo(mouseX, mouseY);
            context.stroke();
          }
        }
        context.fillStyle = rgba(colors.primary, 0.9);
        context.beginPath();
        context.arc(mouseX, mouseY, 3, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = rgba(colors.primary, 0.4);
        context.beginPath();
        context.arc(mouseX, mouseY, 12 + Math.sin(elapsed * 2) * 2, 0, Math.PI * 2);
        context.stroke();
      }

      for (const node of nodes) {
        context.fillStyle = rgba(colors.secondary, node.bright * 0.8);
        context.beginPath();
        context.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        context.fill();
      }
    };

    const drawRipple = (scene: RippleModel, dt: number) => {
      const background = context.createLinearGradient(0, 0, 0, height);
      background.addColorStop(0, '#05070B');
      background.addColorStop(0.6, `rgb(${colors.canvas.r}, ${colors.canvas.g}, ${colors.canvas.b})`);
      background.addColorStop(1, '#0A0C12');
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);

      context.strokeStyle = rgba(colors.secondary, 0.045);
      context.lineWidth = 1;
      const spacing = Math.max(26, Math.min(56, width / 18));
      for (let x = 0; x <= width; x += spacing) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, height);
        context.stroke();
      }
      for (let y = 0; y <= height; y += spacing) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(width, y);
        context.stroke();
      }

      if (elapsed > scene.nextAmbient) {
        scene.nextAmbient = elapsed + 2.2 + Math.random() * 1.8;
        spawnRipple(
          scene,
          width * (0.18 + Math.random() * 0.64),
          height * (0.22 + Math.random() * 0.56),
          Math.min(width, height) * 0.8,
        );
      }

      context.save();
      context.globalCompositeOperation = 'lighter';
      scene.rings = scene.rings.filter((ring) => {
        ring.radius += (70 + ring.maxRadius * 0.55) * dt;
        ring.life -= dt * 0.5;
        if (ring.life <= 0 || ring.radius > ring.maxRadius) return false;
        const alpha = Math.max(0, ring.life) * 0.5;
        context.strokeStyle = rgba(colors.primary, alpha);
        context.lineWidth = ring.width;
        context.beginPath();
        context.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
        context.stroke();
        context.strokeStyle = rgba(colors.secondary, alpha * 0.36);
        context.lineWidth = Math.max(0.6, ring.width * 0.6);
        context.beginPath();
        context.arc(ring.x, ring.y, ring.radius * 0.72, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = rgba(colors.primary, alpha * 0.3);
        context.beginPath();
        context.arc(ring.x, ring.y, 1.4, 0, Math.PI * 2);
        context.fill();
        return true;
      });
      context.restore();
    };

    function draw(dt: number) {
      if (!model) return;
      if (id === 'dedsec' && 'columns' in model) drawDedsec(model, dt);
      else if (id === 'constellation' && Array.isArray(model)) drawConstellation(model, dt);
      else if (id === 'ripple' && 'nextAmbient' in model) drawRipple(model, dt);
    }

    const frame = (now: number) => {
      frameId = 0;
      if (!running || reducedMotion || performanceMode || document.hidden) return;
      frameId = requestAnimationFrame(frame);
      const delta = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += delta;
      draw(delta);
    };

    const startLoop = () => {
      if (frameId || reducedMotion || performanceMode || document.hidden) return;
      lastTime = performance.now();
      frameId = requestAnimationFrame(frame);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (frameId) cancelAnimationFrame(frameId);
        frameId = 0;
        return;
      }
      if (running && !reducedMotion && !performanceMode) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const group = host.closest('.group');
    const onEnter = () => {
      if (!paused) return;
      running = true;
      startLoop();
    };
    const onLeave = () => {
      if (paused) running = false;
    };

    resize();
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(host);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    group?.addEventListener('pointerenter', onEnter);
    group?.addEventListener('pointerleave', onLeave);
    if (!paused && !reducedMotion && !performanceMode) startLoop();

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      group?.removeEventListener('pointerenter', onEnter);
      group?.removeEventListener('pointerleave', onLeave);
    };
  }, [id, paused, reducedMotion, performanceMode, themeId]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-ui-background={id}
      className={`${preview ? 'absolute' : 'pointer-events-none fixed'} inset-0 z-0 select-none overflow-hidden bg-canvas ui-bg-scene ui-bg-${id} ${
        paused ? 'ui-bg-paused' : ''
      }`}
    >
      <canvas ref={canvasRef} className="ui-bg-canvas" />
      <span className="ui-bg-layer ui-bg-a" />
      <span className="ui-bg-layer ui-bg-b" />
      <span className="ui-bg-vignette" />
    </div>
  );
}
