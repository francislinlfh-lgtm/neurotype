import { describe, expect, it } from 'vitest';
import { contrast, DEFAULT_THEME, isHex, PRESETS, resolveTheme, THEME_ORDER, type ThemeBase } from './theme';

const bases = Object.keys(PRESETS) as ThemeBase[];

describe('themes', () => {
  it('measures contrast the WCAG way', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5);
  });

  it.each(bases)('%s: text greys meet AA (4.5:1) on both backgrounds', (b) => {
    const p = PRESETS[b].palette;
    for (const bg of [p.bg, p.raised]) {
      for (const fg of [p.text, p.sub, p.dim]) expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(bases)('%s: the highlight and error colors are readable as text, and the highlight stands out on the figure', (b) => {
    const p = PRESETS[b].palette;
    expect(contrast(p.accent, p.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.error, p.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.accent, p.parcel)).toBeGreaterThanOrEqual(2);
  });

  it('every preset is a valid set of #rrggbb colors', () => {
    for (const b of bases) for (const v of Object.values(PRESETS[b].palette)) expect(isHex(v), `${b}: ${v}`).toBe(true);
  });

  it('custom keeps the base preset and swaps in the chosen highlight', () => {
    const t = resolveTheme({ theme: 'custom', customBase: 'paper', customAccent: '#AA3377' });
    expect(t.scheme).toBe('light');
    expect(t.palette).toEqual({ ...PRESETS.paper.palette, accent: '#aa3377' });
  });

  it('a malformed custom color falls back to the base highlight', () => {
    expect(resolveTheme({ theme: 'custom', customBase: 'ocean', customAccent: 'red' }).palette.accent).toBe(PRESETS.ocean.palette.accent);
  });

  it('the default theme is the original dark palette, and every id resolves', () => {
    expect(resolveTheme(DEFAULT_THEME)).toBe(PRESETS.dark);
    for (const id of THEME_ORDER) expect(resolveTheme({ ...DEFAULT_THEME, theme: id }).palette.bg).toMatch(/^#/);
  });
});
