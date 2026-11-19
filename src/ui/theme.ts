/**
 * Color themes. Every color in the game comes from the --color-* variables declared in
 * index.css (@theme), so a theme only has to set those variables on <html>.
 *
 * Text greys (dim, sub) are chosen to meet WCAG AA (4.5:1) on both bg and raised in every
 * preset (see theme.test.ts). A custom theme takes a preset's greys and swaps in the
 * player's own highlight color.
 */

export type ThemeId = 'dark' | 'paper' | 'ocean' | 'contrast' | 'custom';
export type ThemeBase = Exclude<ThemeId, 'custom'>;

export interface Palette {
  bg: string;
  raised: string;
  brain: string;
  parcel: string;
  contour: string;
  line: string;
  dim: string;
  sub: string;
  text: string;
  accent: string;
  error: string;
}

export interface ThemeSettings {
  theme: ThemeId;
  /** Custom theme: the preset it starts from, and the highlight color the player picked. */
  customBase: ThemeBase;
  customAccent: string;
}

export const PRESETS: Record<ThemeBase, { label: string; scheme: 'dark' | 'light'; palette: Palette }> = {
  dark: {
    label: 'dark',
    scheme: 'dark',
    palette: { bg: '#0f1012', raised: '#16171a', brain: '#1f2125', parcel: '#32353c', contour: '#50555f', line: '#3b3e45', dim: '#7e828a', sub: '#989ca4', text: '#d6d3cc', accent: '#7cc5b2', error: '#e2727c' },
  },
  paper: {
    label: 'paper',
    scheme: 'light',
    palette: { bg: '#f5f2ec', raised: '#ebe7df', brain: '#e2ddd3', parcel: '#c9c3b6', contour: '#9d978a', line: '#d1cbbf', dim: '#625e57', sub: '#4f4c46', text: '#1d1c1a', accent: '#1e7362', error: '#b83442' },
  },
  ocean: {
    label: 'ocean',
    scheme: 'dark',
    palette: { bg: '#0c1420', raised: '#121c2b', brain: '#18243a', parcel: '#283752', contour: '#4b5c7b', line: '#33425c', dim: '#8391a9', sub: '#a0adc2', text: '#dbe3ee', accent: '#6fb7f5', error: '#f07c88' },
  },
  contrast: {
    label: 'high contrast',
    scheme: 'dark',
    palette: { bg: '#000000', raised: '#0e0e0e', brain: '#1a1a1a', parcel: '#3d3d3d', contour: '#8c8c8c', line: '#5c5c5c', dim: '#b3b3b3', sub: '#d4d4d4', text: '#ffffff', accent: '#ffd23f', error: '#ff6b6b' },
  },
};

export const THEME_ORDER: readonly ThemeId[] = ['dark', 'paper', 'ocean', 'contrast', 'custom'];
export const DEFAULT_THEME: ThemeSettings = { theme: 'dark', customBase: 'dark', customAccent: '#c58cf0' };

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (s: unknown): s is string => typeof s === 'string' && HEX.test(s);
export const isThemeId = (s: unknown): s is ThemeId => typeof s === 'string' && (THEME_ORDER as readonly string[]).includes(s);
export const isThemeBase = (s: unknown): s is ThemeBase => typeof s === 'string' && s in PRESETS;

export function resolveTheme(t: ThemeSettings): { scheme: 'dark' | 'light'; palette: Palette } {
  if (t.theme !== 'custom') return PRESETS[t.theme];
  const base = PRESETS[t.customBase];
  return { scheme: base.scheme, palette: { ...base.palette, accent: isHex(t.customAccent) ? t.customAccent.toLowerCase() : base.palette.accent } };
}

/** WCAG relative luminance of a #rrggbb color. */
function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}

/** WCAG contrast ratio between two #rrggbb colors (1 to 21). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** Saved so index.html can paint the right colors before the app loads (no flash of dark). */
export const THEME_CACHE_KEY = 'neurotype:theme';

export function applyTheme(t: ThemeSettings): void {
  const { scheme, palette } = resolveTheme(t);
  const root = document.documentElement;
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(palette)) vars[`--color-${k}`] = v;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.style.colorScheme = scheme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette.bg);
  try {
    window.localStorage.setItem(THEME_CACHE_KEY, JSON.stringify({ scheme, vars }));
  } catch {
    // Storage can be unavailable; the theme still applies once the app has loaded.
  }
}
