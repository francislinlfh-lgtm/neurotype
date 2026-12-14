import { describe, expect, it } from 'vitest';
import { emptyProgress, foldTrend, TREND_WINDOW, type Progress } from '../storage/progress';
import type { QuestionRecord } from '../game/types';
import { progressSnapshot } from './snapshot';

const DAY = 86_400_000;
const rec = (ok: boolean): QuestionRecord => ({ structureId: 'cerebellum', outcome: ok ? 'correct' : 'missed', wrong: ok ? 0 : 1, hints: 0, latencyMs: 1, keystrokes: 1, correctKeystrokes: 1, partialChars: 0 });

describe('first-try trend', () => {
  it('keeps the first 40 answers and a rolling last 40', () => {
    let t = emptyProgress().trend;
    t = foldTrend(t, Array.from({ length: 50 }, (_, i) => rec(i >= 30)));
    expect(t.early).toHaveLength(TREND_WINDOW);
    expect(t.early.slice(0, 30)).toBe('0'.repeat(30));
    expect(t.recent).toHaveLength(TREND_WINDOW);
    expect(t.answers).toBe(50);
  });

  it('ignores answers cut off by the clock, and counts helped answers as not first-try', () => {
    const t = foldTrend(emptyProgress().trend, [{ ...rec(true), outcome: 'unfinished' }, { ...rec(true), hints: 1 }]);
    expect(t).toEqual({ early: '0', recent: '0', answers: 1 });
  });
});

describe('progress snapshot', () => {
  it('reports early and recent accuracy only when there is enough to compare', () => {
    const p: Progress = { ...emptyProgress(), startedAt: 1000 };
    expect(progressSnapshot(p, 1000 + 3 * DAY + 5)).toEqual({ daysSinceStart: 3, learned: 0, mastered: 0, firstTryEarly: null, firstTryRecent: null, answers: 0 });
    const some = { ...p, trend: foldTrend(p.trend, Array.from({ length: 30 }, (_, i) => rec(i % 2 === 0))) };
    expect(progressSnapshot(some, 1000)).toMatchObject({ firstTryEarly: 50, firstTryRecent: null });
    const lots = { ...p, trend: foldTrend(p.trend, [...Array.from({ length: 40 }, () => rec(false)), ...Array.from({ length: 40 }, () => rec(true))]) };
    expect(progressSnapshot(lots, 1000)).toMatchObject({ firstTryEarly: 0, firstTryRecent: 100, answers: 80 });
  });

  it('counts learned and mastered regions from the review schedule', () => {
    const p: Progress = {
      ...emptyProgress(),
      schedule: {
        'a@lateral': { step: 1, due: 0, last: 0, reviews: 1, lapses: 0 },
        'b@lateral': { step: 4, due: 0, last: 0, reviews: 4, lapses: 0 },
        'c@lateral': { step: 6, due: 0, last: 0, reviews: 6, lapses: 0 },
      },
    };
    expect(progressSnapshot(p, 0)).toMatchObject({ learned: 2, mastered: 1, daysSinceStart: null });
  });
});
