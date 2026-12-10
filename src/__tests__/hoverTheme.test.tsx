import { describe, expect, it } from 'vitest';
import { buildHoverTheme, representativeColors } from '@/launcher/hoverTheme';

describe('hover theme palette', () => {
  it('keeps three distinct colors from the cover palette', () => {
    const palette = {
      dominant: [22, 194, 223],
      colors: [
        [22, 194, 223],
        [31, 214, 196],
        [130, 210, 80],
      ],
    };
    const colors = representativeColors(palette);
    expect(new Set(colors.map((color) => color.join(','))).size).toBe(3);
  });

  it('chooses dark ink on a light accent', () => {
    const theme = buildHoverTheme({
      dominant: [20, 60, 50],
      colors: [
        [20, 60, 50],
        [235, 235, 235],
        [30, 200, 220],
      ],
    });
    expect(theme.vars['--accent-contrast']).toBe('#080b0e');
  });
});
