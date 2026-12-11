import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { ELEMENT_ANIMATIONS } from '@/launcher/customizer/animations';
import { applyOverrideCss } from '@/launcher/customizer/dom';

const SELECTOR = '[data-edit-id="animation-test"]';
const LIVE_PREFIX =
  'html:not(.ui-editor-active):not(.reduce-motion):not(.performance-mode)';

function cssText(): string {
  return document.getElementById('launcher-custom-overrides')?.textContent ?? '';
}

beforeEach(() => {
  document.getElementById('launcher-custom-overrides')?.remove();
  document.documentElement.className = '';
});

describe('element animations', () => {
  it('writes the click rule after the hover rule with the same specificity', () => {
    applyOverrideCss({
      [SELECTOR]: {
        hoverAnimation: 'bounce',
        clickAnimation: 'shake',
      },
    });

    const css = cssText();
    const hover = css.indexOf(`${LIVE_PREFIX} ${SELECTOR}:hover`);
    const click = css.indexOf(`${LIVE_PREFIX} ${SELECTOR}.ui-click-playing`);

    expect(hover).toBeGreaterThanOrEqual(0);
    expect(click).toBeGreaterThan(hover);
    expect(css).toContain('animation:ui-anim-bounce');
    expect(css).toContain('animation:ui-anim-shake');
  });

  it('does not write an animation rule at zero intensity', () => {
    applyOverrideCss({
      [SELECTOR]: {
        hoverAnimation: 'bounce',
        hoverIntensity: 0,
      },
    });

    expect(cssText()).not.toContain('ui-anim-bounce');
  });

  it('has one keyframe for every catalog animation', () => {
    const css = readFileSync(
      resolve(process.cwd(), 'src/launcher/customizer/elementAnimations.css'),
      'utf8',
    );
    const keyframes = new Set(
      Array.from(css.matchAll(/@keyframes ui-anim-([a-z-]+)/g)).map((match) => match[1]),
    );

    expect(ELEMENT_ANIMATIONS.length).toBeGreaterThanOrEqual(20);
    for (const animation of ELEMENT_ANIMATIONS) {
      expect(keyframes.has(animation.id)).toBe(true);
    }
  });
});
