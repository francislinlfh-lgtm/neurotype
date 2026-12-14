import { describe, expect, it } from 'vitest';
import { DECKS, findStructure, statKey } from '../anatomy/structures';
import { emptyProgress, parseProgress, recordSession } from '../storage/progress';
import { summarize } from './scoring';
import {
  dayOfDate,
  dueKeys,
  dueReviewIds,
  gapDays,
  gradeOf,
  localDay,
  scheduleSession,
  seedSchedule,
  stageOf,
  STEPS,
  TOP_STEP,
  type ReviewState,
  type Schedule,
} from './schedule';
import type { Config, QuestionRecord } from './types';

const DAY = 86_400_000;
const T0 = new Date(2026, 11, 1, 10, 0).getTime();
const at = (days: number) => T0 + days * DAY;
const today = (days: number) => localDay(at(days));

const cerebellum = DECKS.lobes.structures.find((s) => s.id === 'cerebellum')!;
const deepCerebellum = DECKS.deep.structures.find((s) => s.id === 'deep-cerebellum')!;
const frontal = DECKS.lobes.structures[0]!;
const K = statKey(cerebellum);

function rec(id: string, kind: 'good' | 'hard' | 'again' | 'skip' | 'unfinished'): QuestionRecord {
  const base = { structureId: id, wrong: 0, hints: 0, latencyMs: 2000, keystrokes: 10, correctKeystrokes: 10, partialChars: 0 };
  if (kind === 'good') return { ...base, outcome: 'correct' };
  if (kind === 'hard') return { ...base, outcome: 'correct', wrong: 1 };
  if (kind === 'again') return { ...base, outcome: 'missed', wrong: 1 };
  if (kind === 'skip') return { ...base, outcome: 'skipped' };
  return { ...base, outcome: 'unfinished' };
}

const run = (s: Schedule, day: number, ...records: QuestionRecord[]) => scheduleSession(s, 'recall', records, at(day), null);

describe('grading a question', () => {
  it('clean is good, helped is hard, missed or skipped is again, cut off is nothing', () => {
    expect(gradeOf(rec('x', 'good'))).toBe('good');
    expect(gradeOf(rec('x', 'hard'))).toBe('hard');
    expect(gradeOf({ ...rec('x', 'good'), hints: 1 })).toBe('hard');
    expect(gradeOf(rec('x', 'again'))).toBe('again');
    expect(gradeOf(rec('x', 'skip'))).toBe('again');
    expect(gradeOf(rec('x', 'unfinished'))).toBeNull();
  });
});

describe('the review ladder', () => {
  it('a new region is learned by one clean recall and comes back tomorrow', () => {
    const s = run({}, 0, rec(cerebellum.id, 'good'));
    expect(s[K]).toEqual({ step: 1, due: today(1), last: today(0), reviews: 1, lapses: 0 });
    expect(stageOf(s[K])).toBe('learning');
  });

  it('a new region missed first and then recalled cleanly in the same session is learned', () => {
    const s = run({}, 0, rec(cerebellum.id, 'again'), rec(frontal.id, 'good'), rec(cerebellum.id, 'good'));
    expect(s[K]!.step).toBe(1);
  });

  it('a new region that was never recalled cleanly stays due today', () => {
    const s = run({}, 0, rec(cerebellum.id, 'again'), rec(cerebellum.id, 'hard'));
    expect(s[K]).toMatchObject({ step: 0, due: today(0) });
    expect(dueKeys(s, today(0))).toContain(K);
  });

  it('climbs 1 → 3 → 7 → 14 → 28 → 56 days with clean recalls on the due day', () => {
    let s = run({}, 0, rec(cerebellum.id, 'good'));
    let day = 0;
    for (let step = 1; step < TOP_STEP; step++) {
      day = s[K]!.due - today(0);
      s = run(s, day, rec(cerebellum.id, 'good'));
      expect(s[K]!.step).toBe(step + 1);
      expect(s[K]!.due - today(day)).toBe(STEPS[step + 1]);
    }
    expect(stageOf(s[K])).toBe('mastered');
    // The top rung stays the top rung.
    day = s[K]!.due - today(0);
    s = run(s, day, rec(cerebellum.id, 'good'));
    expect(s[K]!.step).toBe(TOP_STEP);
  });

  it('a miss drops a learned region back to tomorrow and counts a lapse', () => {
    const learned: Schedule = { [K]: { step: 4, due: today(10), last: today(0), reviews: 4, lapses: 0 } };
    const s = run(learned, 10, rec(cerebellum.id, 'again'), rec(cerebellum.id, 'good'));
    expect(s[K]).toMatchObject({ step: 1, due: today(11), lapses: 1 });
  });

  it('a recall that needed help keeps the rung and repeats the gap', () => {
    const learned: Schedule = { [K]: { step: 3, due: today(10), last: today(3), reviews: 3, lapses: 0 } };
    const s = run(learned, 10, rec(cerebellum.id, 'hard'));
    expect(s[K]).toMatchObject({ step: 3, due: today(10) + STEPS[3]! });
  });

  it('moves at most once a day, on the first attempt: a second round or a rush run cannot inflate it', () => {
    let s: Schedule = { [K]: { step: 2, due: today(5), last: today(2), reviews: 2, lapses: 0 } };
    s = run(s, 5, rec(cerebellum.id, 'good'));
    const after = s[K];
    s = scheduleSession(s, 'rush', [rec(cerebellum.id, 'good'), rec(cerebellum.id, 'good')], at(5) + 3_600_000, null);
    expect(s[K]).toEqual(after);
  });

  it('early review never pushes a region up, but an early miss still pulls it back', () => {
    const s0: Schedule = { [K]: { step: 3, due: today(10), last: today(3), reviews: 3, lapses: 0 } };
    expect(run(s0, 5, rec(cerebellum.id, 'good'))[K]).toEqual(s0[K]);
    expect(run(s0, 5, rec(cerebellum.id, 'again'))[K]).toMatchObject({ step: 1, due: today(6), lapses: 1 });
  });

  it('practice never counts: copying the name is not recall', () => {
    const s = scheduleSession({}, 'practice', [rec(cerebellum.id, 'good')], at(0), null);
    expect(s).toEqual({});
  });

  it('the cerebellum asked in lobes and in deep shares one schedule', () => {
    expect(statKey(deepCerebellum)).toBe(K);
    const s = run({}, 0, rec(deepCerebellum.id, 'good'));
    expect(Object.keys(s)).toEqual([K]);
  });
});

describe('the exam date', () => {
  it('caps every gap at 15% of the days left, at least one day', () => {
    expect(gapDays(6, 0, null)).toBe(56);
    expect(gapDays(6, 0, 100)).toBe(15);
    expect(gapDays(6, 0, 20)).toBe(3);
    expect(gapDays(6, 0, 3)).toBe(1);
    expect(gapDays(2, 0, 200)).toBe(3);
    // Once the exam is past, the ladder is back to normal.
    expect(gapDays(6, 50, 40)).toBe(56);
  });

  it('reads YYYY-MM-DD as a local day', () => {
    expect(dayOfDate('2026-12-01')).toBe(today(0));
    expect(dayOfDate('nonsense')).toBeNull();
    expect(dayOfDate(null)).toBeNull();
  });
});

describe('what is due', () => {
  const e = (step: number, due: number, lapses = 0): ReviewState => ({ step, due, last: due - STEPS[Math.max(step, 1)]!, reviews: step, lapses });

  it('lists regions due or overdue, most overdue relative to their gap first', () => {
    const s: Schedule = {
      [statKey(frontal)]: e(5, today(0)), // due today on a 28-day gap
      [K]: e(2, today(-3)), // 3 days late on a 3-day gap
      [statKey(DECKS.lobes.structures[1]!)]: e(1, today(5)), // not due
    };
    expect(dueKeys(s, today(0))).toEqual([K, statKey(frontal)]);
  });

  it('a due review asks at most 20 regions, as structure ids', () => {
    const s: Schedule = {};
    for (const x of DECKS.gyri.structures) s[statKey(x)] = e(1, today(0));
    const ids = dueReviewIds(s, today(0), {});
    expect(ids).toHaveLength(20);
    for (const id of ids) expect(findStructure(id)).toBeDefined();
  });

  it('ignores keys that no longer match a structure', () => {
    expect(dueKeys({ 'gone@lateral': e(1, today(0)) }, today(0))).toEqual([]);
  });
});

describe('existing players', () => {
  it('regions recalled cleanly before become due the day after they were last seen; the rest stay new', () => {
    const stats = {
      [K]: { seen: 3, firstTry: 2, correct: 3, skipped: 0, wrong: 1, correctMs: 9000, lastSeen: at(-10) },
      [statKey(frontal)]: { seen: 2, firstTry: 0, correct: 0, skipped: 2, wrong: 0, correctMs: 0, lastSeen: at(-1) },
    };
    const s = seedSchedule(stats);
    expect(s[K]).toEqual({ step: 1, due: today(-9), last: today(-10), reviews: 0, lapses: 0 });
    expect(s[statKey(frontal)]).toBeUndefined();
  });

  it('an old saved record gets a seeded schedule; a bad one keeps only valid entries', () => {
    const old = { ...emptyProgress(), stats: { [K]: { seen: 1, firstTry: 1, correct: 1, skipped: 0, wrong: 0, correctMs: 1000, lastSeen: at(-2) } } } as Record<string, unknown>;
    delete old.schedule;
    expect(parseProgress(JSON.stringify(old))!.schedule[K]!.step).toBe(1);
    const bad = { ...emptyProgress(), schedule: { [K]: { step: 99, due: 0, last: 0, reviews: 0, lapses: 0 }, x: 'y' } };
    expect(parseProgress(JSON.stringify(bad))!.schedule).toEqual({});
    expect(parseProgress('{"v":2}')).toBeNull();
    expect(parseProgress('not json')).toBeNull();
  });
});

describe('a finished session updates the schedule', () => {
  it('recall moves it, practice does not, and the exam date in settings shortens gaps', () => {
    const recall: Config = { mode: 'recall', deck: 'lobes', length: 'count10' };
    const records = [rec(cerebellum.id, 'good')];
    const p = { ...emptyProgress(), settings: { ...emptyProgress().settings, examDate: null } };
    const out = recordSession(p, recall, summarize(recall, records, 10_000), records, at(0));
    expect(out.progress.schedule[K]!.step).toBe(1);
    const practice: Config = { ...recall, mode: 'practice' };
    expect(recordSession(p, practice, summarize(practice, records, 10_000), records, at(0)).progress.schedule).toEqual({});
  });
});
