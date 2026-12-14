import { describe, expect, it } from 'vitest';
import { currentStreak, EMPTY_STREAK, foldStreak, isStreak, STREAK_FREEZES, type Streak } from './streak';
import { emptyProgress, parseProgress, recordSession } from '../storage/progress';
import { summarize } from './scoring';
import { localDay } from './schedule';
import { DECKS } from '../anatomy/structures';
import type { Config, QuestionRecord } from './types';

const play = (s: Streak, ...days: number[]) => days.reduce((acc, d) => foldStreak(acc, d, true), s);

describe('forgiving streak', () => {
  it('counts consecutive days once each', () => {
    const s = play(EMPTY_STREAK, 100, 100, 101, 102);
    expect(s).toMatchObject({ days: 3, last: 102 });
  });

  it('bridges up to two missed days, then starts again quietly', () => {
    const s = play(EMPTY_STREAK, 100, 101);
    expect(play(s, 104)).toMatchObject({ days: 3, freezes: 0 }); // 102 and 103 missed: both freezes used
    expect(play(s, 105)).toMatchObject({ days: 1, freezes: STREAK_FREEZES }); // 3 missed: a fresh start
  });

  it('earns a freeze back every 7 days, up to two', () => {
    let s = play(EMPTY_STREAK, 1, 2, 4); // one freeze used on day 3
    expect(s.freezes).toBe(1);
    s = play(s, 5, 6, 7, 8);
    expect(s).toMatchObject({ days: 7, freezes: 2 });
  });

  it('is shown while the missed days still fit in the freezes left', () => {
    const s = play(EMPTY_STREAK, 10, 11, 12);
    expect(currentStreak(s, 12)).toBe(3);
    expect(currentStreak(s, 15)).toBe(3);
    expect(currentStreak(s, 16)).toBe(0);
    expect(currentStreak(EMPTY_STREAK, 16)).toBe(0);
  });

  it('a day that does not count changes nothing, and the clock running backwards is ignored', () => {
    const s = play(EMPTY_STREAK, 10);
    expect(foldStreak(s, 11, false)).toBe(s);
    expect(foldStreak(s, 9, true)).toBe(s);
  });

  it('validates stored values', () => {
    expect(isStreak({ days: 3, last: 5, freezes: 1 })).toBe(true);
    expect(isStreak({ days: 3, last: 5, freezes: 9 })).toBe(false);
    const bad = { ...emptyProgress(), streak: { days: -1 } };
    expect(parseProgress(JSON.stringify(bad))!.streak).toEqual(EMPTY_STREAK);
  });
});

describe('a session counts toward the streak', () => {
  const id = DECKS.lobes.structures[0]!.id;
  const rec: QuestionRecord = { structureId: id, outcome: 'correct', wrong: 0, hints: 0, latencyMs: 1, keystrokes: 1, correctKeystrokes: 1, partialChars: 0 };
  const recall: Config = { mode: 'recall', deck: 'lobes', length: 'count10' };
  const now = new Date(2026, 11, 20, 10).getTime();

  it('when nothing is left due afterwards; practice never counts', () => {
    const out = recordSession(emptyProgress(), recall, summarize(recall, [rec], 1000), [rec], now);
    expect(out.progress.streak).toMatchObject({ days: 1, last: localDay(now) });
    const practice: Config = { ...recall, mode: 'practice' };
    expect(recordSession(emptyProgress(), practice, summarize(practice, [rec], 1000), [rec], now).progress.streak).toEqual(EMPTY_STREAK);
  });

  it('not while regions are still due', () => {
    const p = { ...emptyProgress(), schedule: { 'parietal lobe@lateral': { step: 2, due: localDay(now) - 1, last: localDay(now) - 4, reviews: 2, lapses: 0 } } };
    expect(recordSession(p, recall, summarize(recall, [rec], 1000), [rec], now).progress.streak).toEqual(EMPTY_STREAK);
  });
});
