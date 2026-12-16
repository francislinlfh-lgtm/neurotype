import { describe, expect, it } from 'vitest';
import { DECK_ORDER, DECKS, statKey } from '../anatomy/structures';
import { learnCard, learnList, step } from './learn';

describe('learn tab', () => {
  it('a deck lists its structures in order', () => {
    expect(learnList('gyri').map((s) => s.id)).toEqual(DECKS.gyri.structures.map((s) => s.id));
  });

  it('"all" covers every deck once, without repeating a structure asked in two decks', () => {
    const all = learnList('all');
    const keys = all.map(statKey);
    expect(new Set(keys).size).toBe(keys.length);
    const every = new Set(DECK_ORDER.flatMap((d) => DECKS[d].structures.map(statKey)));
    expect(new Set(keys)).toEqual(every);
    // The cerebellum is asked in lobes and deep on the same figure: it appears once, from lobes.
    expect(all.filter((s) => s.name === 'cerebellum').map((s) => s.id)).toEqual(['cerebellum']);
  });

  it('every card has a location and a function line', () => {
    for (const s of learnList('all')) {
      const c = learnCard(s);
      expect(c.where, s.id).toBeTruthy();
      expect(c.does, s.id).toBeTruthy();
    }
  });

  it('lists what the player mixes a region up with, most often first', () => {
    const [a, b, c] = DECKS.gyri.structures;
    expect(learnCard(a!).mixups).toEqual([]);
    const mixed = { [statKey(a!)]: { [statKey(b!)]: 1, [statKey(c!)]: 3 } };
    expect(learnCard(a!, mixed).mixups.map((m) => m.name)).toEqual([c!.name, b!.name]);
  });

  it('browsing wraps at both ends', () => {
    expect(step(0, -1, 5)).toBe(4);
    expect(step(4, 1, 5)).toBe(0);
    expect(step(2, 1, 5)).toBe(3);
  });
});
