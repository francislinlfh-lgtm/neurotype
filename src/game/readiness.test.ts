import { describe, expect, it } from 'vitest';
import { DECKS, statKey } from '../anatomy/structures';
import { reviewLine } from './learn';
import { rushAdvice, RUSH_READY } from './readiness';
import type { StatsMap } from './order';

const lobes = [...new Set(DECKS.lobes.structures.map(statKey))];
const stat = (seen: number, firstTry: number) => ({ seen, firstTry, correct: firstTry, skipped: 0, wrong: 0, correctMs: 0, lastSeen: 1 });

describe('rush advice', () => {
  it('a deck barely played is "new": learn it in recall first', () => {
    expect(rushAdvice({}, 'lobes')).toEqual({ deck: 'lobes', firstTry: null });
    const half: StatsMap = Object.fromEntries(lobes.slice(0, 4).map((k) => [k, stat(3, 3)]));
    expect(rushAdvice(half, 'lobes')?.firstTry).toBeNull();
  });

  it('below the threshold it reports the first-try rate; at or above it there is no advice', () => {
    const weak: StatsMap = Object.fromEntries(lobes.map((k) => [k, stat(10, 6)]));
    expect(rushAdvice(weak, 'lobes')).toEqual({ deck: 'lobes', firstTry: 0.6 });
    const strong: StatsMap = Object.fromEntries(lobes.map((k) => [k, stat(10, Math.ceil(RUSH_READY * 10))]));
    expect(rushAdvice(strong, 'lobes')).toBeNull();
  });
});

describe('review line in the learn tab', () => {
  it('says where a region stands', () => {
    expect(reviewLine({ stage: 'new', inDays: null })).toMatch(/^new/);
    expect(reviewLine({ stage: 'learning', inDays: null })).toMatch(/not yet recalled/);
    expect(reviewLine({ stage: 'learning', inDays: 0 })).toBe('learning · due today');
    expect(reviewLine({ stage: 'learned', inDays: 1 })).toBe('learned · next review tomorrow');
    expect(reviewLine({ stage: 'mastered', inDays: 40 })).toBe('mastered · next review in 40 days');
  });
});
