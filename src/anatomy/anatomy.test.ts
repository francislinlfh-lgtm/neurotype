import { describe, expect, it } from 'vitest';
import { DECKS, findStructure, statKey } from './structures';
import { VIEWS } from './views';
import { acceptedAnswers, editDistance, judge, normalize, typoTolerance } from '../game/answer';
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

  it('the same name in the same view always means the same highlight across decks', () => {
    const byKey = new Map<string, string>();
    for (const s of all) {
      const sig = [...s.parcels].sort().join('+');
      const prev = byKey.get(statKey(s));
      if (prev) expect(sig, s.id).toBe(prev);
      byKey.set(statKey(s), sig);
      expect(statKey(s)).toBe(`${s.name}@${s.view}`);
    }
  });

  it('a name used in several views always has the same accepted answers', () => {
    const byName = new Map<string, string>();
    for (const s of all) {
      const sig = acceptedAnswers(s).sort().join('|');
      const prev = byName.get(s.name);
      if (prev) expect(sig, s.id).toBe(prev);
      byName.set(s.name, sig);
    }
  });

  it('lobes do not overlap within a panel', () => {
    for (const view of ['lateral', 'medial'] as const) {
      const owner = new Map<string, string>();
      for (const s of DECKS.lobes.structures.filter((x) => x.view === view))
        for (const p of s.parcels) {
          expect(owner.get(p), `${view}: ${p} in ${s.id} and ${owner.get(p)}`).toBeUndefined();
          owner.set(p, s.id);
        }
    }
  });

  it('the paracentral lobule and cingulate cortex are never lit as part of a lobe', () => {
    const lobeParcels = DECKS.lobes.structures.filter((s) => s.view === 'medial').flatMap((s) => s.parcels);
    for (const p of ['paracentral', 'rostralanteriorcingulate', 'caudalanteriorcingulate', 'posteriorcingulate', 'isthmuscingulate']) expect(lobeParcels).not.toContain(p);
  });

  it('bilateral tracts light both hemispheres', () => {
    for (const s of DECKS.tracts.structures) {
      const sides = s.parcels.map((p) => (p.endsWith('-left') ? 'L' : p.endsWith('-right') ? 'R' : 'C'));
      if (sides.includes('L') || sides.includes('R')) expect(sides.sort(), s.id).toEqual(['L', 'R']);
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
    const answers = CATALOG.flatMap((s) => acceptedAnswers(s).map((a) => ({ a, name: s.name, tolerance: typoTolerance(a, s.name, CATALOG) })));
    // Collected and asserted once: an assertion for every pair takes seconds on its own.
    const clashes: string[] = [];
    for (const x of answers)
      for (const y of answers) if (x.name !== y.name && editDistance(x.a, y.a) <= y.tolerance) clashes.push(`"${x.a}" vs "${y.a}"`);
    expect(answers.length).toBeGreaterThan(CATALOG.length);
    expect(clashes).toEqual([]);
  });

  it('typing any structure’s answer never counts as identifying a different one', () => {
    const wrong: string[] = [];
    for (const target of CATALOG)
      for (const other of CATALOG) {
        if (other.name === target.name) continue;
        for (const a of acceptedAnswers(other)) {
          const kind = judge(a, target, CATALOG).kind;
          // Only a hint the target explicitly lists (e.g. "cingulum" for its parahippocampal part) may soften this.
          const listed = target.related?.some((r) => normalize(r.answer) === a) ?? false;
          if (kind !== (listed ? 'related' : 'wrong')) wrong.push(`"${a}" for ${target.name}: ${kind}`);
        }
      }
    expect(wrong).toEqual([]);
  });
});
