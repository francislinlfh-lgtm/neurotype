import { describe, expect, it } from 'vitest';
import { DECKS, findStructure, statKey } from './structures';
import { VIEWS } from './views';
import { acceptedAnswers, editDistance, judge, typoTolerance } from '../game/answer';
import { CATALOG } from '../game/catalog';

const all = Object.values(DECKS).flatMap((d) => d.structures);

describe('anatomy data ↔ atlas geometry', () => {
  it('every highlighted parcel exists in the structure’s view', () => {
    for (const s of all) {
      const parcels = VIEWS[s.view].atlas.parcels;
      for (const p of s.parcels) expect(parcels[p], `${s.id}: parcel "${p}" missing from ${s.view}`).toBeTypeOf('string');
    }
  });

  it('structure ids are unique and resolvable', () => {
    const ids = all.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(findStructure(id)?.id).toBe(id);
  });

  it('no two structures in a deck share a highlight', () => {
    for (const deck of Object.values(DECKS)) {
      const seen = new Map<string, string>();
      for (const s of deck.structures) {
        const key = `${s.view}:${[...s.parcels].sort().join('+')}`;
        expect(seen.get(key), `${s.id} duplicates ${seen.get(key)}`).toBeUndefined();
        seen.set(key, s.id);
      }
    }
  });

  it('the same name always means the same highlight across decks', () => {
    const byName = new Map<string, string>();
    for (const s of all) {
      const sig = `${s.view}:${[...s.parcels].sort().join('+')}`;
      const prev = byName.get(s.name);
      if (prev) expect(sig).toBe(prev);
      byName.set(s.name, sig);
      expect(statKey(s)).toBe(`${s.name}@${s.view}`);
    }
  });

  it('lobes do not overlap within the lateral panel', () => {
    const lobes = DECKS.lobes.structures.filter((s) => s.view === 'lateral');
    const owner = new Map<string, string>();
    for (const s of lobes)
      for (const p of s.parcels) {
        expect(owner.get(p), `${p} in ${s.id} and ${owner.get(p)}`).toBeUndefined();
        owner.set(p, s.id);
      }
  });
});

describe('answers are unambiguous', () => {
  it('no accepted answer belongs to two different structures', () => {
    const owner = new Map<string, string>();
    for (const s of CATALOG)
      for (const a of acceptedAnswers(s)) {
        const o = owner.get(a);
        expect(o === undefined || o === s.name, `"${a}" accepted for ${o} and ${s.name}`).toBe(true);
        owner.set(a, s.name);
      }
  });

  it('a correct answer for one structure is never within typo tolerance of another', () => {
    const answers = CATALOG.flatMap((s) => acceptedAnswers(s).map((a) => ({ a, name: s.name })));
    for (const x of answers)
      for (const y of answers) {
        if (x.name === y.name) continue;
        expect(editDistance(x.a, y.a) > typoTolerance(y.a), `"${x.a}" vs "${y.a}"`).toBe(true);
      }
  });

  it('typing any structure’s answer never counts as identifying a different one', () => {
    for (const target of CATALOG)
      for (const other of CATALOG) {
        if (other.name === target.name) continue;
        for (const a of acceptedAnswers(other)) expect(judge(a, target, CATALOG).kind, `"${a}" for ${target.name}`).toBe('wrong');
      }
  });
});
