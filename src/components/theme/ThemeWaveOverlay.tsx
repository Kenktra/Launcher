import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { useThemeStore } from '@/stores/themeStore';
import { DEFAULT_THEME_WAVE_CONFIG } from '@/theme/waveConfig';
import { themeWaveEngine, waveProgress, type WaveDescriptor } from '@/theme/themeWaveEngine';
import { colorToCss, type ThemeColor } from '@/theme/hoverTheme';
import {
  buildOrganicWavePath,
  getLiveControlRects,
  getLiveCoverRects,
  traceRoundedRect,
  type WaveControlRect,
} from '@/theme/waveGeometry';

const RENDER_SCALE = 0.62;
const BASE_Z_INDEX = 40;

const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp((value - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function fillColor(color: ThemeColor, alpha: number): string {
  return colorToCss(color, alpha);
}

/**
 * One full-viewport tint layer plus one vector front line per wave.
 *
 * The tint uses `mix-blend-mode: color`: it replaces the hue and saturation of
 * every underlying pixel while keeping its luminance, texture, shadows,
 * translucency and antialiasing. Its alpha is computed from the pixel's
 * position relative to the moving organic front, so a single control can be
 * partly recoloured and partly untouched.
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
      const center = wave.center;

      context.setTransform(
        (canvas.width / cssWidth) || 1,
        0,
        0,
        (canvas.height / cssHeight) || 1,
        0,
        0,
      );
      shadeContext.setTransform(
        (shade.width / cssWidth) || 1,
        0,
        0,
        (shade.height / cssHeight) || 1,
        0,
        0,
      );
      context.clearRect(0, 0, cssWidth, cssHeight);
      shadeContext.clearRect(0, 0, cssWidth, cssHeight);

      if (radius > 0.6) {
        const unitScale = radius / 1000;
        const band = clamp(radius * 0.2, 42, 158);
        const innerStop = Math.max(0, 1 - band / radius);

        // 1. Broad surfaces: primary color of the hovered cover.
        context.save();
        context.translate(center.x, center.y);
        context.scale(unitScale, unitScale);
        const baseGradient = context.createRadialGradient(0, 0, 0, 0, 0, 1000);
        baseGradient.addColorStop(0, fillColor(wave.theme.primary, 1));
        baseGradient.addColorStop(Math.min(0.998, innerStop), fillColor(wave.theme.primary, 1));
        baseGradient.addColorStop(1, fillColor(wave.theme.primary, 0));
        context.beginPath();
        context.clip(shape);
        context.fillStyle = baseGradient;
        context.fillRect(-1100, -1100, 2200, 2200);
        context.restore();

        // 2. Controls: secondary color, same per-pixel wave alpha.
        const controls = getLiveControlRects(now);
        const paintControls = (
          ctx: CanvasRenderingContext2D,
          rects: WaveControlRect[],
          color: ThemeColor,
          alpha: number,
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
          controlGradient.addColorStop(0, fillColor(color, alpha));
          controlGradient.addColorStop(Math.min(0.998, innerStop), fillColor(color, alpha));
          controlGradient.addColorStop(1, fillColor(color, 0));

          ctx.save();
          ctx.filter = 'blur(5px)';
          ctx.fillStyle = controlGradient;
          ctx.beginPath();
          for (const rect of rects) {
            traceRoundedRect(ctx, rect);
          }
          ctx.fill();
          ctx.restore();
        };
        paintControls(
          context,
          controls.filter((rect) => !rect.accent),
          wave.theme.secondary,
          0.92,
        );
        paintControls(
          context,
          controls.filter((rect) => rect.accent),
          wave.theme.tertiary,
          0.75,
        );
        // A `color` blend keeps the backdrop luminance, so white buttons stay
        // white. A targeted multiply pass gives light controls the theme while
        // dark controls keep their contrast untouched.
        const lightControls = controls.filter((rect) => rect.light);
        paintControls(
          shadeContext,
          lightControls.filter((rect) => !rect.accent),
          wave.theme.secondary,
          0.62,
        );
        paintControls(
          shadeContext,
          lightControls.filter((rect) => rect.accent),
          wave.theme.tertiary,
          0.52,
        );

        // 3. Covers stay intact: erase feathered holes over every cover image.
        const covers = getLiveCoverRects(now);
        if (covers.length > 0) {
          context.save();
          context.globalCompositeOperation = 'destination-out';
          context.filter = 'blur(4px)';
          context.fillStyle = '#000000';
          context.beginPath();
          for (const rect of covers) {
            traceRoundedRect(context, rect);
          }
          context.fill();
          context.restore();
        }
      }

      // 4. Thin translucent halo marking the front. Drawn as vector, on its own layer.
      const fade = smoothstep(0, 0.045, progress) * (1 - smoothstep(0.9, 1.02, progress));
      const haloAlpha = wave.rimOpacity * 0.3 * fade;
      const lineAlpha = wave.rimOpacity * 0.72 * fade;
      group.setAttribute(
        'transform',
        `translate(${center.x.toFixed(2)} ${center.y.toFixed(2)}) scale(${(radius / 1000).toFixed(5)})`,
      );
      halo.setAttribute('stroke', fillColor(wave.theme.tertiary, 1));
      line.setAttribute('stroke', fillColor(wave.theme.rim, 1));
      halo.setAttribute('stroke-opacity', haloAlpha.toFixed(3));
      line.setAttribute('stroke-opacity', lineAlpha.toFixed(3));

      if (wave.phase === 'retracting' && progress <= 0.0015) {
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
 * Mounted once by AppShell. The fragment has no wrapper element on purpose:
 * a positioned wrapper with a z-index would isolate `mix-blend-mode` children
 * from the page backdrop.
 */
export function ThemeWaveOverlay() {
  const waves = useSyncExternalStore(
    themeWaveEngine.subscribe,
    themeWaveEngine.getSnapshot,
    themeWaveEngine.getSnapshot,
  );
  const waveConfig = useThemeStore((state) => state.waveConfig) ?? DEFAULT_THEME_WAVE_CONFIG;
  const location = useLocation();

  useEffect(() => {
    themeWaveEngine.attach();
    if (import.meta.env.DEV) {
      (window as Window & { __themeWave?: typeof themeWaveEngine }).__themeWave =
        themeWaveEngine;
    }
    return () => themeWaveEngine.detach();
  }, []);

  useEffect(() => {
    themeWaveEngine.configure({
      durationMs: waveConfig.durationMs,
      edgeIrregularity: waveConfig.edgeIrregularity,
      rimOpacity: waveConfig.rimOpacity,
    });
  }, [waveConfig.durationMs, waveConfig.edgeIrregularity, waveConfig.rimOpacity]);

  useEffect(() => {
    // Leaving a route must not leave a tinted page behind.
    themeWaveEngine.retractAll();
  }, [location.pathname]);

  return (
    <>
      {waves.map((wave, index) => (
        <ThemeWaveLayer key={wave.id} wave={wave} zIndex={BASE_Z_INDEX + index * 3} />
      ))}
    </>
  );
}
