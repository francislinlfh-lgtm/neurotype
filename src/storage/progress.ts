import { DECKS, findStructure, statKey, type DeckId } from '../anatomy/structures';
import type { StatsMap, StructureStats } from '../game/order';
import { bestScore, type RushSummary, type Summary } from '../game/scoring';
import { foldConfusions, isConfusions, type Confusions } from '../game/confusions';
import { parseLesionStats, type LesionStats } from '../game/damage';
import { EMPTY_STREAK, foldStreak, isStreak, type Streak } from '../game/streak';
import { dayOfDate, dueKeys, gradeOf, localDay, isReviewState, scheduleSession, seedSchedule, type Schedule } from '../game/schedule';
import type { Config, QuestionRecord } from '../game/types';
import { DEFAULT_THEME, isHex, isThemeBase, isThemeId, type ThemeSettings } from '../ui/theme';

const KEY = 'neurotype:v1';
const RECENT_LIMIT = 30;
/** Daily attempts kept: enough for today and yesterday on every deck. */
const DAILY_LIMIT = 15;

export interface Best {
  value: number;
  label: string;
  at: number;
}

export interface RecentSession {
  at: number;
  config: Config;
  label: string;
}

export interface Settings extends ThemeSettings {
  /** Weight question order toward structures missed in Recall. */
  adaptive: boolean;
  /** Show the on-screen keyboard under the game. */
  keyboard: boolean;
  /** Show what each region does while playing. */
  regionFunctions: boolean;
  /** The player's exam date (YYYY-MM-DD), or null. Review gaps shorten as it gets close. */
  examDate: string | null;
}

export interface Progress {
  v: 1;
  config: Config;
  settings: Settings;
  stats: StatsMap;
  bests: Record<string, Best>;
  /** Rush: longest combo ever, per deck (independent of the best-score run). */
  combos: Record<string, number>;
  recent: RecentSession[];
  /** Daily challenge attempts, keyed by `dailyKey(day, deck)`. */
  daily: Record<string, DailyEntry>;
  /** When each region is next due for review, keyed like stats (see game/schedule.ts). */
  schedule: Schedule;
  /** When this browser first finished a session (ms), or the earliest one still on record. */
  startedAt: number | null;
  /** First-try results over time, to show (and report anonymously) whether accuracy improved. */
  trend: Trend;
  /** Which regions this player mixes up with which (see game/confusions.ts). */
  confusions: Confusions;
  /** Days in a row with due reviews cleared or the daily done (see game/streak.ts). */
  streak: Streak;
  /** Damage mode's own record, by card id. Separate from stats and the review schedule. */
  lesions: LesionStats;
}

/**
 * Graded answers in recall, rush and reviews as "1" (right first try, no help) or "0".
 * `early` keeps the first TREND_WINDOW ever and then stops; `recent` keeps the latest
 * TREND_WINDOW. Once there are twice that many, the two windows don't overlap.
 */
export interface Trend {
  early: string;
  recent: string;
  answers: number;
}

export const TREND_WINDOW = 40;

export function foldTrend(t: Trend, records: readonly QuestionRecord[]): Trend {
  let { early, recent, answers } = t;
  for (const r of records) {
    if (gradeOf(r) === null) continue;
    const bit = r.outcome === 'correct' && r.wrong === 0 && r.hints === 0 ? '1' : '0';
    if (early.length < TREND_WINDOW) early += bit;
    recent = (recent + bit).slice(-TREND_WINDOW);
    answers += 1;
  }
  return { early, recent, answers };
}

const isBits = (s: unknown): s is string => typeof s === 'string' && s.length <= TREND_WINDOW && /^[01]*$/.test(s);

/** How a Rush run compared with the player's bests when it finished. */
export type RushComparison = Pick<SessionOutcome, 'previousBest' | 'isNewBest' | 'previousComboBest' | 'isNewComboBest'>;

/** One deck's daily attempt. It exists from the first keystroke, so a day's attempt can't be retaken. */
export interface DailyEntry {
  day: string;
  deck: DeckId;
  /** When it was saved. For a finished run, the same timestamp as its entry in `recent`. */
  at: number;
  /** False while the run is in progress, and for good if it was left early (reload, deck switch). */
  complete: boolean;
  summary: RushSummary;
  /** Null unless complete: only finished runs count toward bests. */
  comparison: RushComparison | null;
}

// New players start on untimed 10-question rounds: a clock adds pressure without helping them learn a deck.
export const DEFAULT_CONFIG: Config = { mode: 'practice', deck: 'lobes', length: 'count10' };

export function emptyProgress(): Progress {
  return { v: 1, config: DEFAULT_CONFIG, settings: { adaptive: true, keyboard: true, regionFunctions: true, examDate: null, ...DEFAULT_THEME }, stats: {}, bests: {}, combos: {}, recent: [], daily: {}, schedule: {}, startedAt: null, trend: { early: '', recent: '', answers: 0 }, confusions: {}, streak: EMPTY_STREAK, lesions: {} };
}

function isConfig(c: unknown): c is Config {
  if (!c || typeof c !== 'object') return false;
  const x = c as Record<string, unknown>;
  return (
    (x.mode === 'practice' || x.mode === 'recall' || x.mode === 'rush') &&
    typeof x.deck === 'string' &&
    x.deck in DECKS &&
    (x.length === 'time60' || x.length === 'count10') &&
    (x.daily === undefined || typeof x.daily === 'boolean')
  );
}

function isDailyEntry(e: unknown): e is DailyEntry {
  if (!e || typeof e !== 'object') return false;
  const x = e as Partial<DailyEntry>;
  return typeof x.day === 'string' && typeof x.deck === 'string' && x.deck in DECKS && x.summary?.mode === 'rush' && Array.isArray(x.summary.trail) && Array.isArray(x.summary.regions);
}

export function dailyKey(day: string, deck: DeckId): string {
  return `${day}:${deck}`;
}

/** Store a daily attempt, keeping only the most recent days. */
export function withDaily(p: Progress, e: DailyEntry): Progress {
  const all = { ...p.daily, [dailyKey(e.day, e.deck)]: e };
  // Keys start with YYYY-MM-DD, so they sort by day.
  const keep = Object.keys(all).sort().reverse().slice(0, DAILY_LIMIT);
  return { ...p, daily: Object.fromEntries(keep.map((k) => [k, all[k]!])) };
}

export function loadProgress(): Progress {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (parseProgress(raw) ?? emptyProgress()) : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

/**
 * Read a stored (or exported) progress record, keeping every field that checks out and
 * defaulting the rest. Null if it isn't a Neurotype progress record at all.
 */
export function parseProgress(raw: string): Progress | null {
  try {
    const p = JSON.parse(raw) as Partial<Progress>;
    if (p?.v !== 1) return null;
    const base = emptyProgress();
    const stats: StatsMap = p.stats && typeof p.stats === 'object' ? p.stats : {};
    return {
      v: 1,
      config: isConfig(p.config) ? p.config : base.config,
      settings: {
        adaptive: typeof p.settings?.adaptive === 'boolean' ? p.settings.adaptive : true,
        keyboard: typeof p.settings?.keyboard === 'boolean' ? p.settings.keyboard : true,
        regionFunctions: typeof p.settings?.regionFunctions === 'boolean' ? p.settings.regionFunctions : true,
        theme: isThemeId(p.settings?.theme) ? p.settings.theme : DEFAULT_THEME.theme,
        customBase: isThemeBase(p.settings?.customBase) ? p.settings.customBase : DEFAULT_THEME.customBase,
        customAccent: isHex(p.settings?.customAccent) ? p.settings.customAccent : DEFAULT_THEME.customAccent,
        examDate: dayOfDate(p.settings?.examDate) !== null ? p.settings!.examDate! : null,
      },
      stats,
      bests: p.bests && typeof p.bests === 'object' ? p.bests : {},
      combos: p.combos && typeof p.combos === 'object' ? p.combos : {},
      recent: Array.isArray(p.recent) ? p.recent.slice(0, RECENT_LIMIT) : [],
      daily: p.daily && typeof p.daily === 'object' ? Object.fromEntries(Object.entries(p.daily).filter(([, e]) => isDailyEntry(e))) : {},
      // Records saved before spaced review existed have no schedule: start one from their stats.
      schedule: p.schedule && typeof p.schedule === 'object' ? Object.fromEntries(Object.entries(p.schedule).filter(([, e]) => isReviewState(e))) : seedSchedule(stats),
      // Records from before this field: the oldest session still listed is the best guess.
      startedAt:
        typeof p.startedAt === 'number' && Number.isFinite(p.startedAt) && p.startedAt > 0
          ? p.startedAt
          : Array.isArray(p.recent) && p.recent.length
            ? Math.min(...p.recent.map((r) => (typeof r?.at === 'number' ? r.at : Infinity))) || null
            : null,
      trend:
        p.trend && isBits(p.trend.early) && isBits(p.trend.recent) && Number.isInteger(p.trend.answers) && p.trend.answers >= 0
          ? { early: p.trend.early, recent: p.trend.recent, answers: p.trend.answers }
          : base.trend,
      confusions: isConfusions(p.confusions) ? p.confusions : {},
      streak: isStreak(p.streak) ? p.streak : EMPTY_STREAK,
      lesions: parseLesionStats(p.lesions),
    };
  } catch {
    return null;
  }
}

/** The progress record as a file's text, for export. */
export function exportProgress(p: Progress): string {
  return JSON.stringify({ ...p, exportedAt: new Date().toISOString() }, null, 1);
}

export function saveProgress(p: Progress): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Storage can be unavailable (private mode, quota). The game still works without it.
  }
}

export function clearProgress(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Rush is always 60 seconds, so its length setting is not part of the key. Daily runs keep
 * their own bests: their order is never adapted, so they aren't comparable with free runs.
 */
export function bestKey(c: Config): string {
  if (c.mode === 'rush') return c.daily ? `daily:${c.deck}` : `rush:${c.deck}`;
  return `${c.mode}:${c.deck}:${c.length}`;
}

function bump(st: StructureStats | undefined, r: QuestionRecord, now: number): StructureStats {
  const s = st ?? { seen: 0, firstTry: 0, correct: 0, skipped: 0, wrong: 0, correctMs: 0, lastSeen: 0 };
  const correct = r.outcome === 'correct';
  return {
    seen: s.seen + 1,
    firstTry: s.firstTry + (correct && r.wrong === 0 && r.hints === 0 ? 1 : 0),
    correct: s.correct + (correct ? 1 : 0),
    skipped: s.skipped + (r.outcome === 'skipped' ? 1 : 0),
    wrong: s.wrong + r.wrong,
    correctMs: s.correctMs + (correct ? r.latencyMs : 0),
    lastSeen: now,
  };
}

export interface SessionOutcome {
  progress: Progress;
  best: Best;
  previousBest: Best | null;
  isNewBest: boolean;
  /** Rush only: longest combo before this run, and whether this run beat it. */
  previousComboBest: number | null;
  isNewComboBest: boolean;
}

/**
 * Fold a finished session into stored progress. Recall and Rush (knowledge tests) update
 * per-structure stats; Practice (copying) does not.
 */
export function recordSession(p: Progress, config: Config, summary: Summary, records: QuestionRecord[], now: number): SessionOutcome {
  const stats = { ...p.stats };
  const schedule = scheduleSession(p.schedule, config.mode, records, now, dayOfDate(p.settings.examDate));
  const startedAt = p.startedAt ?? now;
  const trend = config.mode === 'practice' ? p.trend : foldTrend(p.trend, records);
  const confusions = config.mode === 'practice' ? p.confusions : foldConfusions(p.confusions, records);
  // The day counts toward the streak once nothing is left due (or it was the daily).
  const today = localDay(now);
  const answered = records.some((r) => gradeOf(r) !== null);
  const counts = config.mode !== 'practice' && answered && (Boolean(config.daily) || dueKeys(schedule, today).length === 0);
  const streak = foldStreak(p.streak, today, counts);
  if (config.mode === 'recall' || config.mode === 'rush') {
    for (const r of records) {
      if (r.outcome === 'unfinished') continue;
      const s = findStructure(r.structureId);
      if (!s) continue;
      const k = statKey(s);
      stats[k] = bump(stats[k], r, now);
    }
  }
  const score = bestScore(config, summary);
  // A review asks only the regions just missed: its stats count, its score is no best.
  if (config.review) {
    const best: Best = { value: score.value, label: score.label, at: now };
    return { progress: { ...p, stats, schedule, startedAt, trend, confusions, streak }, best, previousBest: null, isNewBest: false, previousComboBest: null, isNewComboBest: false };
  }
  const key = bestKey(config);
  const previousBest = p.bests[key] ?? null;
  // A session with nothing completed never sets a best.
  const meaningful = summary.mode === 'practice' ? summary.completed > 0 : summary.identified > 0;
  const isNewBest = meaningful && (previousBest === null || score.value > previousBest.value);
  const best: Best = isNewBest ? { value: score.value, label: score.label, at: now } : (previousBest ?? { value: score.value, label: score.label, at: now });
  const bests = isNewBest ? { ...p.bests, [key]: best } : p.bests;
  const recent = [{ at: now, config, label: score.label }, ...p.recent].slice(0, RECENT_LIMIT);

  let combos = p.combos;
  let previousComboBest: number | null = null;
  let isNewComboBest = false;
  if (summary.mode === 'rush') {
    previousComboBest = p.combos[key] ?? null;
    isNewComboBest = summary.maxCombo > 0 && (previousComboBest === null || summary.maxCombo > previousComboBest);
    if (isNewComboBest) combos = { ...p.combos, [key]: summary.maxCombo };
  }

  return { progress: { ...p, stats, bests, combos, recent, schedule, startedAt, trend, confusions, streak }, best, previousBest, isNewBest, previousComboBest, isNewComboBest };
}
