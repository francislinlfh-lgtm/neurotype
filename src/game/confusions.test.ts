import { describe, expect, it } from 'vitest';
import { DECKS, statKey } from '../anatomy/structures';
import { foldConfusions, isConfusions, partnersOf } from './confusions';
import { dueReviewIds, gradeOf, localDay, slowLine, type Schedule } from './schedule';
import type { QuestionRecord } from './types';

const gyrus = (id: string) => DECKS.gyri.structures.find((s) => s.id === id)!;
const pre = gyrus('precentral-gyrus');
const post = gyrus('postcentral-gyrus');
const rec = (id: string, confused?: string[]): QuestionRecord => ({ structureId: id, outcome: 'correct', wrong: confused ? 1 : 0, hints: 0, latencyMs: 1, keystrokes: 1, correctKeystrokes: 1, partialChars: 0, ...(confused ? { confused } : {}) });

describe('mix-ups', () => {
  it('counts "shown A, named B" by region, in the shown region’s view', () => {
    let c = foldConfusions({}, [rec(pre.id, ['postcentral gyrus'])]);
    c = foldConfusions(c, [rec(pre.id, ['postcentral gyrus']), rec(post.id, ['precentral gyrus'])]);
    expect(c[statKey(pre)]).toEqual({ [statKey(post)]: 2 });
    expect(partnersOf(c, statKey(pre))).toEqual([{ key: statKey(post), count: 3 }]);
    expect(isConfusions(c)).toBe(true);
  });

  it('ignores names that are not structures and naming the region itself', () => {
    expect(foldConfusions({}, [rec(pre.id, ['banana', 'precentral gyrus'])])).toEqual({});
  });

  it('rejects malformed stored data', () => {
    expect(isConfusions({ a: { b: -1 } })).toBe(false);
    expect(isConfusions([])).toBe(false);
  });

  it('a due review brings along the region a due one is mixed up with', () => {
    const today = localDay(Date.now());
    const schedule: Schedule = { [statKey(pre)]: { step: 2, due: today, last: today - 3, reviews: 2, lapses: 0 } };
    const c = foldConfusions({}, [rec(pre.id, ['postcentral gyrus'])]);
    expect(dueReviewIds(schedule, today, c)).toEqual([pre.id, post.id]);
    expect(dueReviewIds(schedule, today, {})).toEqual([pre.id]);
  });
});

describe('slow but correct', () => {
  const timed = (ms: number): QuestionRecord => ({ ...rec(pre.id), firstKeyMs: ms });

  it('needs five clean answers to judge, and never counts under four seconds as slow', () => {
    expect(slowLine([timed(1000), timed(1000)])).toBe(Infinity);
    expect(slowLine([timed(800), timed(900), timed(1000), timed(1100), timed(1200)])).toBe(4000);
    expect(slowLine([timed(2000), timed(2000), timed(2000), timed(2000), timed(9000)])).toBe(5000);
  });

  it('a clean answer far slower than usual keeps its rung instead of climbing', () => {
    expect(gradeOf(timed(6000), 5000)).toBe('hard');
    expect(gradeOf(timed(4000), 5000)).toBe('good');
    expect(gradeOf(rec(pre.id), 5000)).toBe('good'); // no timing: the first question of a session
  });
});
