import { useEffect, useRef, useSyncExternalStore } from 'react';
import {
  easeInOutCubic,
  themeWaveEngine,
  waveAlpha,
  waveProgress,
  waveWipe,
  type WaveDescriptor,
  type WaveEdgeMode,
} from './engine';
import { colorToCss, type ThemeColor } from './palette';
import {
  buildOrganicWavePath,
  getLiveControlRects,
  getLiveCoverRects,
  traceRoundedRect,
  type WaveControlRect,
} from './geometry';

const RENDER_SCALE = 0.62;
const BASE_Z_INDEX = 40;

const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp((value - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
};

const fillColor = (color: ThemeColor, alpha: number): string => colorToCss(color, alpha);

/** Stops du dégradé de teinte : bande douce, ou front en paliers. */
function tintStops(innerStop: number, mode: WaveEdgeMode): Array<[number, number]> {
  if (mode === 'fade') {
    return [
      [0, 1],
      [Math.min(0.998, Math.max(0, innerStop)), 1],
      [1, 0],
    ];
  }
  const steps = 9;
  const start = Math.min(0.998, Math.max(0, innerStop));
  const stops: Array<[number, number]> = [[0, 1]];
  let previous = 0;
  for (let index = 1; index <= steps; index += 1) {
    const at = start + (1 - start) * (index / steps);
    stops.push([Math.max(previous, at - 0.0001), 1 - (index - 1) / steps]);
    stops.push([at, 1 - index / steps]);
    previous = at;
  }
  return stops;
}

/**
 * Une couche de teinte plein écran, une couche multiply pour les contrôles
 * clairs, et un liseré vectoriel pour le front.
 *
 * La teinte utilise `mix-blend-mode: color` : elle remplace teinte et
 * saturation de chaque pixel sous-jacent en gardant sa luminance, sa texture,
 * ses ombres et son anticrénelage. Son alpha dépend de la position du pixel
 * par rapport au front mobile : un même contrôle peut être partiellement
 * recoloré et partiellement intact.
 */
function ThemeWaveLayer({ wave, zIndex }: { wave: WaveDescriptor; zIndex: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shadeRef = useRef<HTMLCanvasElement | null>(null);
  const groupRef = useRef<SVGGElement | null>(null);
  const haloRef = useRef<SVGPathElement | null>(null);
  const lineRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const shade = shadeRef.current;
    const group = groupRef.current;
    const halo = haloRef.current;
    const line = lineRef.current;
    if (!canvas || !shade || !group || !halo || !line) return;

    const context = canvas.getContext('2d', { alpha: true });
    const shadeContext = shade.getContext('2d', { alpha: true });
    if (!context || !shadeContext) return;

    const pathData = buildOrganicWavePath(wave.seed, wave.irregularity, 1000);
    const shape = new Path2D(pathData);
    halo.setAttribute('d', pathData);
    line.setAttribute('d', pathData);

    let cssWidth = 1;
    let cssHeight = 1;
    let frame = 0;

    const resize = (): void => {
      cssWidth = Math.max(1, window.innerWidth);
      cssHeight = Math.max(1, window.innerHeight);
      const pixelWidth = Math.max(1, Math.round(cssWidth * RENDER_SCALE));
      const pixelHeight = Math.max(1, Math.round(cssHeight * RENDER_SCALE));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      if (shade.width !== pixelWidth || shade.height !== pixelHeight) {
        shade.width = pixelWidth;
        shade.height = pixelHeight;
      }
    };

    const render = (): void => {
      const now = performance.now();
      const progress = waveProgress(wave, now);
      const radius = Math.max(0, progress * wave.maxRadius);
      const alpha = waveAlpha(wave, now);
      const wipe = waveWipe(wave, now);
      const center = { ...wave.center };

      if (wave.phase === 'retracting' && wave.exitMode === 'pointer' && wave.exitPoint) {
        const t = easeInOutCubic(
          clamp((now - wave.retractStart) / Math.max(1, wave.retractDurationMs)),
        );
        center.x += (wave.exitPoint.x - center.x) * t;
        center.y += (wave.exitPoint.y - center.y) * t;
      }

      context.setTransform(
        canvas.width / cssWidth || 1,
        0,
        0,
        canvas.height / cssHeight || 1,
        0,
        0,
      );
      shadeContext.setTransform(
        shade.width / cssWidth || 1,
        0,
        0,
        shade.height / cssHeight || 1,
        0,
        0,
      );
      context.clearRect(0, 0, cssWidth, cssHeight);
      shadeContext.clearRect(0, 0, cssWidth, cssHeight);

      const finished =
        wave.phase === 'retracting' &&
        (progress <= 0.0015 || alpha <= 0.002 || wipe <= 0.002);
      if (finished) {
        themeWaveEngine.pruneNow();
        return;
      }

      if (radius > 0.6 && alpha > 0.002 && wipe > 0.002) {
        const unitScale = radius / 1000;
        const band = clamp(radius * 0.2, 42, 158);
        const innerStop = Math.max(0, 1 - band / radius);

        context.save();
        if (wipe < 1) {
          context.beginPath();
          context.rect(0, 0, cssWidth * wipe, cssHeight);
          context.clip();
        }
        context.translate(center.x, center.y);
        context.scale(unitScale, unitScale);

        // 1. Grandes surfaces : couleur principale de la jaquette survolée.
        const baseGradient = context.createRadialGradient(0, 0, 0, 0, 0, 1000);
        for (const [at, stopAlpha] of tintStops(innerStop, wave.edgeMode)) {
          baseGradient.addColorStop(at, fillColor(wave.theme.primary, stopAlpha * alpha));
        }
        context.beginPath();
        context.clip(shape);
        context.fillStyle = baseGradient;
        context.fillRect(-1100, -1100, 2200, 2200);
        context.restore();

        // 2. Contrôles : couleur secondaire, même alpha par pixel.
        const controls = getLiveControlRects(now);
        const paintControls = (
          ctx: CanvasRenderingContext2D,
          rects: WaveControlRect[],
          color: ThemeColor,
          strength: number,
          clipWipe: boolean,
        ): void => {
          if (rects.length === 0) return;
          const controlGradient = ctx.createRadialGradient(
            center.x,
            center.y,
            0,
            center.x,
            center.y,
            radius,
          );
          controlGradient.addColorStop(0, fillColor(color, strength * alpha));
          controlGradient.addColorStop(
            Math.min(0.998, innerStop),
            fillColor(color, strength * alpha),
          );
          controlGradient.addColorStop(1, fillColor(color, 0));

          ctx.save();
          if (clipWipe && wipe < 1) {
            ctx.beginPath();
            ctx.rect(0, 0, cssWidth * wipe, cssHeight);
            ctx.clip();
          }
          ctx.filter = 'blur(5px)';
          ctx.fillStyle = controlGradient;
          ctx.beginPath();
          for (const rect of rects) traceRoundedRect(ctx, rect);
          ctx.fill();
          ctx.restore();
        };

        // Les contrôles clairs passent seulement par le multiply : un blend
        // `color` sur du blanc prendrait toute la saturation de l'accent.
        paintControls(
          context,
          controls.filter((rect) => !rect.accent && !rect.light),
          wave.theme.secondary,
          0.92,
          false,
        );
        paintControls(
          context,
          controls.filter((rect) => rect.accent && !rect.light),
          wave.theme.tertiary,
          0.75,
          false,
        );

        // Un blend `color` garde la luminance : les boutons blancs restent
        // blancs. Un passage multiply ciblé donne la teinte aux contrôles
        // clairs, sans toucher au contraste des contrôles sombres.
        const lightControls = controls.filter((rect) => rect.light);
        paintControls(
          shadeContext,
          lightControls.filter((rect) => !rect.accent),
          wave.theme.secondary,
          0.32,
          true,
        );
        paintControls(
          shadeContext,
          lightControls.filter((rect) => rect.accent),
          wave.theme.tertiary,
          0.26,
          true,
        );

        // 3. Les jaquettes restent intactes : trous estompés sur chaque cover.
        const covers = getLiveCoverRects(now);
        if (covers.length > 0) {
          context.save();
          if (wipe < 1) {
            context.beginPath();
            context.rect(0, 0, cssWidth * wipe, cssHeight);
            context.clip();
          }
          context.globalCompositeOperation = 'destination-out';
          context.filter = 'blur(4px)';
          context.fillStyle = '#000000';
          context.beginPath();
          for (const rect of covers) traceRoundedRect(context, rect);
          context.fill();
          context.restore();
        }
      }

      // 4. Halo translucide qui marque le front, dessiné en vectoriel.
      const fade = smoothstep(0, 0.045, progress) * (1 - smoothstep(0.9, 1.02, progress));
      const rimStrength = wave.rimOpacity * fade * alpha * (wave.phase === 'retracting' ? Math.min(1, wipe * 6) : 1);
      const haloAlpha = rimStrength * 0.3;
      const lineAlpha = rimStrength * 0.72;
      group.setAttribute(
        'transform',
        `translate(${center.x.toFixed(2)} ${center.y.toFixed(2)}) scale(${(radius / 1000).toFixed(5)})`,
      );
      halo.setAttribute('stroke', fillColor(wave.theme.tertiary, 1));
      line.setAttribute('stroke', fillColor(wave.theme.rim, 1));
      halo.setAttribute('stroke-opacity', haloAlpha.toFixed(3));
      line.setAttribute('stroke-opacity', lineAlpha.toFixed(3));

      if (wave.phase === 'retracting' && progress <= 0.0015 && radius <= 1) {
        themeWaveEngine.pruneNow();
        return;
      }
      frame = window.requestAnimationFrame(render);
    };

    resize();
    window.addEventListener('resize', resize);
    frame = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, [wave]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-theme-wave-tint={wave.id}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100vh',
          zIndex,
          pointerEvents: 'none',
          mixBlendMode: 'color',
        }}
      />
      <canvas
        ref={shadeRef}
        aria-hidden="true"
        data-theme-wave-shade={wave.id}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100vh',
          zIndex: zIndex + 1,
          pointerEvents: 'none',
          mixBlendMode: 'multiply',
        }}
      />
      <svg
        aria-hidden="true"
        data-theme-wave-rim={wave.id}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100vh',
          zIndex: zIndex + 2,
          pointerEvents: 'none',
          overflow: 'visible',
        }}
      >
        <g ref={groupRef} transform="translate(0 0) scale(0)">
          <path
            ref={haloRef}
            fill="none"
            strokeWidth={9}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            style={{ filter: 'blur(2.6px)' }}
          />
          <path
            ref={lineRef}
            fill="none"
            strokeWidth={1.25}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      </svg>
    </>
  );
}

/**
 * Monté une seule fois par le provider. Le fragment n'a volontairement aucun
 * élément enveloppe : un parent positionné avec un z-index isolerait les
 * enfants `mix-blend-mode` du fond de page.
 */
export function ThemeWaveOverlay() {
  const waves = useSyncExternalStore(
    themeWaveEngine.subscribe,
    themeWaveEngine.getSnapshot,
    themeWaveEngine.getSnapshot,
  );

  return (
    <>
      {waves.map((wave, index) => (
        <ThemeWaveLayer key={wave.id} wave={wave} zIndex={BASE_Z_INDEX + index * 3} />
      ))}
    </>
  );
}
