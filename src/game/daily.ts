import { DECKS, type DeckId } from '../anatomy/structures';
import { formatScore, type RushSummary } from './scoring';
import type { Config } from './types';

/**
 * The daily challenge: one Rush per deck per day, dealt from a seed that depends only on
 * the date and the deck, so everyone who plays on the same calendar day gets the same
 * regions in the same order. It never adapts to the player, and each deck allows one
 * attempt per day.
 */

/** The first daily challenge. Each later calendar day adds one to the number. */
export const DAILY_EPOCH = '2026-11-06';

export function isDaily(c: Config): boolean {
  return c.mode === 'rush' && c.daily === true;
}

/** Local calendar date as YYYY-MM-DD. A new challenge starts at local midnight. */
export function dayKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Whole days since 1970 for a YYYY-MM-DD key, computed in UTC so DST never shifts it. */
function epochDays(key: string): number {
  const [y = 0, m = 1, d = 1] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function dayNumber(day: string): number {
  return epochDays(day) - epochDays(DAILY_EPOCH) + 1;
}

/** FNV-1a: a stable 32-bit seed for one deck on one day. */
export function dailySeed(day: string, deck: DeckId): number {
  let h = 0x811c9dc5;
  for (const ch of `neurotype-daily|${day}|${deck}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function msUntilNextDay(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

const MARK = { hit: '🟩', miss: '🟥', skip: '⬜' } as const;
const PER_ROW = 10;

/** "daily #3 · lobes", plus a note when the run was left before time ran out. */
export function dailyTitle(day: string, deck: DeckId, complete: boolean): string {
  return `daily #${dayNumber(day)} · ${DECKS[deck].label}${complete ? '' : ' · ended early'}`;
}

/**
 * The text copied by "copy result". It names no structures, so it can't spoil the
 * challenge for anyone who hasn't played yet.
 */
export function shareText(opts: { day: string; deck: DeckId; summary: RushSummary; complete: boolean; url: string | null }): string {
  const s = opts.summary;
  const lines = [
    `neurotype ${dailyTitle(opts.day, opts.deck, opts.complete)}`,
    `${formatScore(s.score)} · ${s.identified} identified · ${Math.round(s.accuracy * 100)}% · max combo ${s.maxCombo}`,
  ];
  const marks = s.trail.map((t) => MARK[t.mark]);
  for (let i = 0; i < marks.length; i += PER_ROW) lines.push(marks.slice(i, i + PER_ROW).join(''));
  if (opts.url) lines.push(opts.url);
  return lines.join('\n');
}

/** The page's public address, or null on a local dev server, where a link would be useless. */
export function shareUrl(loc: Pick<Location, 'protocol' | 'hostname' | 'origin' | 'pathname'>): string | null {
  if (loc.protocol !== 'https:' && loc.protocol !== 'http:') return null;
  const h = loc.hostname;
  if (h === 'localhost' || h.endsWith('.localhost') || h === '[::1]' || h === '0.0.0.0' || h.startsWith('127.')) return null;
  return loc.origin + loc.pathname.replace(/index\.html$/, '');
}
