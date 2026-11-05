import { describe, expect, it } from 'vitest';
import { DECKS, statKey } from '../anatomy/structures';
import { buildOrder, missRate, spreadRepeats, type StatsMap } from './order';

const lobes = DECKS.lobes.structures;

describe('buildOrder', () => {
  it('is deterministic for a seed and has the requested length', () => {
    const a = buildOrder(lobes, {}, 40, 42);
    expect(a).toEqual(buildOrder(lobes, {}, 40, 42));
    expect(a).toHaveLength(40);
  });

  it('covers the whole deck before repeating when nothing is known', () => {
    const o = buildOrder(lobes, {}, lobes.length, 7);
    expect(new Set(o).size).toBe(lobes.length);
  });

  it('never repeats a structure back to back', () => {
    for (let seed = 0; seed < 200; seed++) {
      const o = buildOrder(lobes, {}, 60, seed);
      for (let i = 1; i < o.length; i++) expect(o[i]).not.toBe(o[i - 1]);
    }
  });

  it('draws frequently missed structures more often', () => {
    const weak = lobes.find((s) => s.id === 'cerebellum')!;
    const stats: StatsMap = { [statKey(weak)]: { seen: 10, firstTry: 1, correct: 6, skipped: 4, wrong: 9, correctMs: 0, lastSeen: 0 } };
    let weakFirst = 0;
    let weakCount = 0;
    for (let seed = 0; seed < 300; seed++) {
      const o = buildOrder(lobes, stats, 10, seed);
      if (o.slice(0, 3).includes('cerebellum')) weakFirst++;
      weakCount += o.filter((id) => id === 'cerebellum').length;
    }
    // uniform would put it in the first three ~43% of the time
    expect(weakFirst / 300).toBeGreaterThan(0.6);
    // and it appears twice per bag
    expect(weakCount / 300).toBeGreaterThan(1.6);
    // adaptive off → back to uniform bags
    const flat = buildOrder(lobes, stats, 7, 1, false);
    expect(new Set(flat).size).toBe(7);
  });

  it('missRate is smoothed', () => {
    expect(missRate(undefined)).toBe(0.5);
    expect(missRate({ seen: 0, firstTry: 0, correct: 0, skipped: 0, wrong: 0, correctMs: 0, lastSeen: 0 })).toBe(0.5);
    expect(missRate({ seen: 8, firstTry: 8, correct: 8, skipped: 0, wrong: 0, correctMs: 0, lastSeen: 0 })).toBeCloseTo(0.1);
  });
});

describe('spreadRepeats', () => {
  it('separates adjacent duplicates when possible', () => {
    expect(spreadRepeats(['a', 'a', 'b', 'c'])).toEqual(['a', 'b', 'a', 'c']);
    expect(spreadRepeats(['a', 'a'])).toEqual(['a', 'a']); // impossible; left alone
  });
});
