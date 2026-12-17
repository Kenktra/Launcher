import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OnyxMascot, normalizeExpression, normalizePose } from '@/launcher/mascot/OnyxMascot';
import { ONYX_MESSAGES, nextOnyxMessage, type OnyxContext } from '@/launcher/mascot/onyxMessages';

const root = resolve(import.meta.dirname, '../..');

function pngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

describe('bibliothèque d’assets de la mascotte Onyx', () => {
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/mascot/manifest.json'), 'utf8')) as {
    cell: { width: number; height: number };
    expressions: Record<string, { svg: string }>;
    poses: Record<string, { svg: string }>;
    animations: Record<string, { sheet: string; poster: string; frames: number; fps: number; loop: boolean; cellWidth: number; cellHeight: number }>;
    sheets: Record<string, { file: string; cols: number; rows: number; cellWidth: number; cellHeight: number; order: string[] }>;
  };

  it('fournit 10 expressions, 9 poses et 8 animations avec des fichiers réels', () => {
    expect(Object.keys(manifest.expressions)).toEqual([
      'neutral', 'content', 'surprised', 'focused', 'confused',
      'tired', 'proud', 'curious', 'disappointed', 'thinking',
    ]);
    expect(Object.keys(manifest.poses)).toEqual([
      'standing', 'sitting', 'waving', 'pointing', 'download',
      'presenting', 'error', 'celebrate', 'loading',
    ]);
    expect(Object.keys(manifest.animations)).toEqual([
      'idle', 'blink', 'interact', 'appear', 'transition', 'welcome', 'success', 'waiting',
    ]);
    for (const entry of Object.values(manifest.expressions)) {
      expect(existsSync(resolve(root, 'public/mascot', entry.svg))).toBe(true);
    }
    for (const entry of Object.values(manifest.poses)) {
      expect(existsSync(resolve(root, 'public/mascot', entry.svg))).toBe(true);
    }
    for (const entry of Object.values(manifest.animations)) {
      expect(existsSync(resolve(root, 'public/mascot', entry.sheet))).toBe(true);
      expect(existsSync(resolve(root, 'public/mascot', entry.poster))).toBe(true);
      expect(entry.frames).toBeGreaterThanOrEqual(4);
      expect(entry.fps).toBeGreaterThan(0);
    }
  });

  it('produit des spritesheets PNG transparentes aux dimensions cohérentes', () => {
    const { cellWidth, cellHeight } = manifest.sheets.expressions;
    expect({ cellWidth, cellHeight }).toEqual({ cellWidth: 256, cellHeight: 352 });
    for (const [key, sheet] of Object.entries(manifest.sheets)) {
      const size = pngSize(resolve(root, 'public/mascot', sheet.file));
      expect(size.width, `${key} largeur`).toBe(sheet.cols * sheet.cellWidth);
      expect(size.height, `${key} hauteur`).toBe(sheet.rows * sheet.cellHeight);
    }
    for (const [id, anim] of Object.entries(manifest.animations)) {
      const size = pngSize(resolve(root, 'public/mascot', anim.sheet));
      expect(size.width, `${id} largeur`).toBe(anim.frames * anim.cellWidth);
      expect(size.height, `${id} hauteur`).toBe(anim.cellHeight);
    }
    // Le PNG de la planche d'expressions est bien transparent (couleur type 6 = RGBA).
    const header = readFileSync(resolve(root, 'public/mascot/sprites/expressions.png')).subarray(0, 26);
    expect(header[25]).toBe(6);
  });

  it('décrit les animations et leurs durées dans le manifeste', () => {
    expect(manifest.animations.idle.loop).toBe(true);
    expect(manifest.animations.idle.frames).toBe(6);
    expect(manifest.animations.blink.frames).toBe(4);
    expect(manifest.animations.welcome.frames).toBe(6);
    expect(manifest.animations.success.frames).toBe(6);
    expect(manifest.animations.waiting.frames).toBe(6);
  });
});

describe('composant mascotte Onyx', () => {
  it('normalise les anciens noms et rend chaque expression canonique', () => {
    expect(normalizeExpression('happy')).toBe('content');
    expect(normalizeExpression('success')).toBe('proud');
    expect(normalizeExpression('alert')).toBe('surprised');
    expect(normalizeExpression('sleepy')).toBe('tired');
    expect(normalizeExpression('wink')).toBe('content');
    expect(normalizePose('float')).toBe('standing');
    expect(normalizePose('wave')).toBe('waving');
    expect(normalizePose('hold')).toBe('download');
    expect(normalizePose('scan')).toBe('presenting');

    const expressions = ['neutral', 'content', 'surprised', 'focused', 'confused', 'tired', 'proud', 'curious', 'disappointed', 'thinking'] as const;
    for (const expression of expressions) {
      const { container, unmount } = render(<OnyxMascot expression={expression} title={`Onyx ${expression}`} />);
      const svg = container.querySelector('svg.onyx-mascot');
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute('data-expression')).toBe(expression);
      expect(svg?.getAttribute('data-animation')).toBe('idle');
      unmount();
    }
    const { container } = render(<OnyxMascot expression="happy" pose="wave" title="Onyx" />);
    const svg = container.querySelector('svg.onyx-mascot');
    expect(svg?.getAttribute('data-expression')).toBe('content');
    expect(svg?.getAttribute('data-pose')).toBe('waving');
    expect(svg?.getAttribute('data-animation')).toBe('welcome');
    expect(screen.getByRole('img', { name: 'Onyx' })).toBeInTheDocument();
  });

  it('applique les animations de succès, d’attente et d’apparition', () => {
    const { container } = render(
      <div>
        <OnyxMascot expression="proud" pose="celebrate" />
        <OnyxMascot expression="focused" pose="loading" />
        <OnyxMascot expression="content" pose="standing" animation="appear" />
        <OnyxMascot expression="neutral" animated={false} />
      </div>,
    );
    const svgs = Array.from(container.querySelectorAll('svg.onyx-mascot'));
    expect(svgs.map((svg) => svg.getAttribute('data-animation'))).toEqual(['success', 'waiting', 'appear', 'none']);
    expect(container.querySelectorAll('.onyx-sparkles').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.onyx-spinner').length).toBe(1);
  });

  it('dispose de messages « Boss » pour tous les contextes, y compris les nouveaux', () => {
    const contexts = Object.keys(ONYX_MESSAGES) as OnyxContext[];
    for (const context of ['notifications', 'pinned', 'lite', 'profile', 'presets', 'theme', 'search', 'widgets'] as OnyxContext[]) {
      expect(ONYX_MESSAGES[context].length).toBeGreaterThanOrEqual(2);
    }
    for (const context of contexts) {
      for (const line of ONYX_MESSAGES[context]) expect(line.text).toContain('Boss');
    }
    const storage = {
      data: new Map<string, string>(),
      getItem(key: string) {
        return this.data.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        this.data.set(key, value);
      },
    };
    const first = nextOnyxMessage('notifications', undefined, { storage, random: () => 0.3 });
    const second = nextOnyxMessage('notifications', undefined, { storage, random: () => 0.3 });
    expect(first.text).toContain('Boss');
    expect(second.text).not.toBe(first.text);
  });
});
