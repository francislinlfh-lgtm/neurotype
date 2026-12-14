import { DECK_ORDER, DECKS, findStructure, statKey, type Structure } from '../anatomy/structures';
import { partnersOf, type Confusions } from './confusions';
import type { StatsMap } from './order';
import type { Mode, QuestionRecord } from './types';

/**
 * Spaced review across days: a Leitner-style ladder. Each region climbs one rung after a clean
 * recall on the day it is due, stays put after a recall that needed help, and drops back to
 * "tomorrow" after a miss. What matters most for retention is that reviews are spread out at
 * all; the exact shape of the gaps matters little (Latimier, Peyre & Ramus 2021), so a plain
 * expanding ladder is used rather than a fitted memory model.
 *
 * Everything works in local calendar days, so "due today" means the same thing all day.
 */

/** Days until the next review, by rung. Rung 0: not yet recalled unaided. */
export const STEPS: readonly number[] = [0, 1, 3, 7, 14, 28, 56];
export const TOP_STEP = STEPS.length - 1;
/** Rungs at which a region counts as learned (3 successful relearning days) and mastered (passed the 14- and 28-day gaps). */
export const LEARNED_STEP = 4;
export const MASTERED_STEP = 6;
/** With an exam date set, no gap is longer than this share of the days left. */
export const EXAM_GAP_SHARE = 0.15;
/** A due review asks at most this many regions; the rest wait for the next round. */
export const DUE_SESSION_MAX = 20;
/** Regions a due review may add because they are mixed up with one that is due. */
export const DUE_PARTNERS_MAX = 4;
/**
 * A clean answer counts as "hard" (keep the rung) when the player took much longer than usual
 * to start typing it: correct but not yet fluent. Usual = their median in the same session,
 * once there are enough answers to tell; and never under a few seconds.
 */
export const SLOW_FACTOR = 2.5;
export const SLOW_MIN_MS = 4000;
const SLOW_SAMPLE = 5;

export interface ReviewState {
  /** Rung on the ladder (see STEPS). */
  step: number;
  /** Local day number on which it is next due. */
  due: number;
  /** Local day number of the last attempt that moved it. */
  last: number;
  reviews: number;
  lapses: number;
}

/** Keyed like stats: by statKey (name@view), so a region asked in two decks shares one schedule. */
export type Schedule = Record<string, ReviewState>;

export type Grade = 'again' | 'hard' | 'good';
export type Stage = 'new' | 'learning' | 'learned' | 'mastered';

/** Days since 1970-01-01 for the local calendar date of `ms`. */
export function localDay(ms: number): number {
  const d = new Date(ms);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** Local day number of a YYYY-MM-DD date (as an <input type="date"> gives it), or null. */
export function dayOfDate(date: string | null | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '');
  if (!m) return null;
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000);
}

/**
 * How a question went, for scheduling: a skip or a wrong structure is "again", a correct answer
 * after a wrong one or a hint (letters or a related-term nudge) is "hard", a clean one is "good".
 */
export function gradeOf(r: QuestionRecord, slowMs = Infinity): Grade | null {
  if (r.outcome === 'unfinished') return null;
  if (r.outcome !== 'correct') return 'again';
  if (r.wrong > 0 || r.hints > 0) return 'hard';
  return r.firstKeyMs !== undefined && r.firstKeyMs > slowMs ? 'hard' : 'good';
}

/** The "much slower than usual" line for this session's answers (Infinity when there's too little to judge). */
export function slowLine(records: readonly QuestionRecord[]): number {
  const times = records
    .filter((r) => r.outcome === 'correct' && r.wrong === 0 && r.hints === 0 && r.firstKeyMs !== undefined)
    .map((r) => r.firstKeyMs!)
    .sort((a, b) => a - b);
  if (times.length < SLOW_SAMPLE) return Infinity;
  const mid = times.length / 2;
  const median = times.length % 2 ? times[Math.floor(mid)]! : (times[mid - 1]! + times[mid]!) / 2;
  return Math.max(SLOW_MIN_MS, SLOW_FACTOR * median);
}

/** The gap for a rung, shortened so that reviews keep coming as the exam gets close. */
export function gapDays(step: number, today: number, examDay: number | null): number {
  const base = STEPS[Math.min(Math.max(step, 1), TOP_STEP)]!;
  if (examDay === null || examDay <= today) return base;
  return Math.max(1, Math.min(base, Math.floor((examDay - today) * EXAM_GAP_SHARE)));
}

function scheduled(step: number, today: number, examDay: number | null, prev: ReviewState | undefined, lapse: boolean): ReviewState {
  return {
    step,
    due: today + gapDays(step, today, examDay),
    last: today,
    reviews: (prev?.reviews ?? 0) + 1,
    lapses: (prev?.lapses ?? 0) + (lapse ? 1 : 0),
  };
}

/**
 * Fold one finished session into the schedule.
 *
 * - Practice (copying the name) never counts: it involves no recall.
 * - A region not yet learned (rung 0) is learned once it is recalled cleanly at any point in
 *   the session, including a retry a few questions after a miss. Until then it is due again.
 * - A learned region moves at most once a day, on its first attempt of the day: the first
 *   recall after a gap is the one that measures memory, and fast repeats (rush, the daily, a
 *   second round) must not make it look more secure than it is.
 * - Reviewing a region before it is due can pull it back after a miss, but never pushes it up.
 */
export function scheduleSession(schedule: Schedule, mode: Mode, records: readonly QuestionRecord[], now: number, examDay: number | null): Schedule {
  if (mode === 'practice') return schedule;
  const today = localDay(now);
  const slow = slowLine(records);
  const byKey = new Map<string, Grade[]>();
  for (const r of records) {
    const g = gradeOf(r, slow);
    const s = findStructure(r.structureId);
    if (!g || !s) continue;
    const k = statKey(s);
    byKey.set(k, [...(byKey.get(k) ?? []), g]);
  }
  if (!byKey.size) return schedule;

  const next: Schedule = { ...schedule };
  for (const [k, grades] of byKey) {
    const prev = schedule[k];
    if (!prev || prev.step === 0) {
      next[k] = grades.includes('good')
        ? scheduled(1, today, examDay, prev, false)
        : { step: 0, due: today, last: today, reviews: (prev?.reviews ?? 0) + 1, lapses: prev?.lapses ?? 0 };
      continue;
    }
    if (prev.last === today) continue;
    const first = grades[0]!;
    const early = today < prev.due;
    if (first === 'again') next[k] = scheduled(1, today, examDay, prev, true);
    else if (early) continue;
    else if (first === 'hard') next[k] = scheduled(prev.step, today, examDay, prev, false);
    else next[k] = scheduled(Math.min(prev.step + 1, TOP_STEP), today, examDay, prev, false);
  }
  return next;
}

export function stageOf(e: ReviewState | undefined): Stage {
  if (!e) return 'new';
  if (e.step >= MASTERED_STEP) return 'mastered';
  if (e.step >= LEARNED_STEP) return 'learned';
  return 'learning';
}

/** One structure per schedule key, preferring deck order (the lobes deck's cerebellum over deep's). */
const BY_KEY: ReadonlyMap<string, Structure> = (() => {
  const m = new Map<string, Structure>();
  for (const d of DECK_ORDER) for (const s of DECKS[d].structures) if (!m.has(statKey(s))) m.set(statKey(s), s);
  return m;
})();

export function structureForKey(key: string): Structure | undefined {
  return BY_KEY.get(key);
}

/**
 * Regions due today or overdue, most overdue first (relative to their gap, so a region a week
 * late on a 3-day gap comes before one a week late on a 56-day gap), then those missed most.
 */
export function dueKeys(schedule: Schedule, today: number): string[] {
  const late = (e: ReviewState) => (today - e.due + 1) / STEPS[Math.max(1, e.step)]!;
  return Object.entries(schedule)
    .filter(([k, e]) => e.due <= today && BY_KEY.has(k))
    .sort(([, a], [, b]) => late(b) - late(a) || b.lapses - a.lapses)
    .map(([k]) => k);
}

/**
 * Structure ids for a due review: the most urgent regions, capped to one short session, plus
 * a few regions the player mixes up with them, so confusable pairs are practised together.
 */
export function dueReviewIds(schedule: Schedule, today: number, confusions: Confusions = {}, max = DUE_SESSION_MAX): string[] {
  const keys = dueKeys(schedule, today).slice(0, max);
  const extra: string[] = [];
  for (const k of keys) {
    if (extra.length >= DUE_PARTNERS_MAX) break;
    const p = partnersOf(confusions, k).find((x) => BY_KEY.has(x.key) && !keys.includes(x.key) && !extra.includes(x.key));
    if (p) extra.push(p.key);
  }
  return [...keys, ...extra].map((k) => BY_KEY.get(k)!.id);
}

/**
 * A starting schedule for players who already have history: every region they have recalled
 * cleanly at least once is treated as learned the day it was last seen, so it comes due a day
 * later. Everything else stays new.
 */
export function seedSchedule(stats: StatsMap): Schedule {
  const out: Schedule = {};
  for (const [k, st] of Object.entries(stats)) {
    if (!BY_KEY.has(k) || !st || st.firstTry <= 0 || !st.lastSeen) continue;
    const last = localDay(st.lastSeen);
    out[k] = { step: 1, due: last + 1, last, reviews: 0, lapses: 0 };
  }
  return out;
}

export function isReviewState(e: unknown): e is ReviewState {
  if (!e || typeof e !== 'object') return false;
  const x = e as Record<string, unknown>;
  return ['step', 'due', 'last', 'reviews', 'lapses'].every((f) => typeof x[f] === 'number' && Number.isFinite(x[f])) && (x.step as number) >= 0 && (x.step as number) <= TOP_STEP;
}
