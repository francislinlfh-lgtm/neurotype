import { describe, expect, it } from 'vitest';
import { locatedIds, whereIs } from '../anatomy/landmarks';
import { DECKS, findStructure, structureNamed } from '../anatomy/structures';
import { emptyProgress, recordSession } from '../storage/progress';
import { judge } from './answer';
import { CATALOG } from './catalog';
import { namedGuess, visibleFact } from './facts';
import { currentStructure, initialState, isRetry, letterPattern, maxLetters, reducer, reviewProgress, REVIEW_MAX_ASKS, type Action, type State } from './machine';
import { summarize } from './scoring';
import type { Config } from './types';
import { deal } from './useGame';

const all = Object.values(DECKS).flatMap((d) => d.structures);
const run = (st: State, ...actions: Action[]) => actions.reduce(reducer, st);
const answer = (st: State, text: string, now: number) => run(st, { type: 'input', value: text, now }, { type: 'submit', index: st.index, now: now + 1 });
const skip = (st: State, now: number) => run(st, { type: 'skip', index: st.index, now });
const advance = (st: State, now: number) => run(st, { type: 'advance', index: st.index, now });
const hint = (st: State, now: number) => run(st, { type: 'hint', index: st.index, now });
const S = (id: string) => findStructure(id)!;

const recall: Config = { mode: 'recall', deck: 'lobes', length: 'time60' };
const rush: Config = { mode: 'rush', deck: 'lobes', length: 'time60' };
const LOBES = ['frontal-lobe', 'parietal-lobe', 'temporal-lobe', 'occipital-lobe', 'cerebellum', 'brainstem', 'corpus-callosum', 'frontal-lobe-medial'];

describe('location cues', () => {
  it('every structure has one', () => {
    for (const s of all) expect(whereIs(s), s.id).toBeTruthy();
  });

  it('every entry belongs to a real structure', () => {
    const ids = new Set(all.map((s) => s.id));
    for (const id of locatedIds()) expect(ids.has(id), id).toBe(true);
  });

  it('with its name in front, every line fits one row on a desktop screen', () => {
    for (const s of all) expect(`${s.name} · ${whereIs(s)!}`.length, s.id).toBeLessThanOrEqual(110);
  });

  it('every line reads as a fragment: no capital start, no final full stop', () => {
    for (const s of all) {
      const t = whereIs(s)!;
      expect(t[0], s.id).toBe(t[0]!.toLowerCase());
      expect(t.endsWith('.'), s.id).toBe(false);
    }
  });

  it('never names the structure it locates', () => {
    for (const s of all) expect(` ${whereIs(s)!} `.includes(` ${s.name} `), s.id).toBe(false);
  });
});

describe('judge names the structure a wrong answer points at', () => {
  it('by a misspelling of another structure', () => {
    expect(judge('cerebelum', S('frontal-lobe'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'cerebellum' });
  });

  it('but not by a functional name two structures share', () => {
    expect(judge('broca’s area', S('precentral-gyrus'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true });
  });

  it('prefers the copy of a name drawn on the same view', () => {
    expect(structureNamed('frontal lobe', 'medial')?.id).toBe('frontal-lobe-medial');
    expect(structureNamed('frontal lobe', 'sagittal')?.id).toBe('frontal-lobe');
  });
});

describe('a wrong name in recall is shown, not just rejected', () => {
  it('on the same figure, minus anything that is part of the answer', () => {
    // precentral gyrus on the lateral surface; "frontal lobe" includes it
    const st = answer(initialState(recall, ['precentral-gyrus', 'frontal-lobe']), 'frontal lobe', 0);
    const g = namedGuess(st);
    expect(g?.kind).toBe('same');
    if (g?.kind === 'same') {
      expect(g.parcels).not.toContain('precentral');
      expect(g.parcels).toContain('superiorfrontal');
    }
    expect(st.confused).toEqual(['frontal lobe']);
  });

  it('as part of the answer when it lies inside it', () => {
    const st = answer(initialState(recall, ['frontal-lobe', 'cerebellum']), 'precentral gyrus', 0);
    expect(namedGuess(st)?.kind).toBe('part');
  });

  it('beside the figure when it lives on another view', () => {
    const st = answer(initialState(recall, ['occipital-lobe', 'cerebellum']), 'cerebellum', 0);
    const g = namedGuess(st);
    expect(g).toMatchObject({ kind: 'other', structure: { id: 'cerebellum' } });
    // ...and the notes say where that structure really is
    expect(visibleFact(st)).toMatchObject({ label: 'you named', name: 'cerebellum', where: whereIs(S('cerebellum')) });
  });

  it('is kept on the record for the results screen', () => {
    let st = answer(initialState(recall, ['occipital-lobe', 'cerebellum']), 'cerebellum', 0);
    st = answer(st, 'occipital', 10);
    expect(st.records[0]).toMatchObject({ structureId: 'occipital-lobe', outcome: 'correct', confused: ['cerebellum'] });
    const summary = summarize(recall, st.records, 20);
    expect(summary.regions.find((r) => r.structureId === 'occipital-lobe')?.confused).toEqual(['cerebellum']);
  });

  it('rush misses keep it too', () => {
    const st = answer(initialState(rush, LOBES), 'cerebellum', 0);
    expect(st.records[0]).toMatchObject({ outcome: 'missed', confused: ['cerebellum'] });
  });
});

describe('a region answered only after help comes back', () => {
  it('after a wrong name', () => {
    let st = answer(initialState(recall, LOBES), 'parietal', 0);
    st = answer(st, 'frontal', 10);
    expect(st.order.slice(st.index + 1)).toContain('frontal-lobe');
    // ...and says why when it does
    while (st.order[st.index] !== 'frontal-lobe') st = answer(st, currentStructure(st).name, 20);
    expect(isRetry(st)).toBe(true);
  });

  it('not after a clean answer', () => {
    const st = answer(initialState(recall, LOBES), 'frontal', 0);
    expect(st.order).toEqual(LOBES);
    expect(isRetry(st)).toBe(false);
  });
});

describe('letter hints in recall', () => {
  it('reveal the answer a letter at a time, up to half of it', () => {
    let st = initialState(recall, ['cerebellum', 'brainstem']);
    st = hint(st, 0);
    expect(st.status).toBe('running');
    expect(letterPattern('cerebellum', st.letters)).toBe('c_________');
    for (let i = 0; i < 10; i++) st = hint(st, i);
    expect(st.letters).toBe(maxLetters('cerebellum'));
    expect(letterPattern('cerebellum', st.letters)).toBe('cereb_____');
  });

  it('keep the shape of multi-word names', () => {
    expect(letterPattern('corpus callosum', 3)).toBe('cor___ ________');
    expect(letterPattern('parieto-occipital sulcus', 9)).toBe('parieto-oc_______ ______');
  });

  it('cost the first-try credit once, and bring the region back later', () => {
    let st = initialState(recall, LOBES);
    st = hint(hint(st, 0), 1);
    expect(st.hints).toBe(1);
    st = answer(st, 'frontal', 10);
    expect(st.records[0]).toMatchObject({ outcome: 'correct', hints: 1 });
    expect(st.order.slice(1)).toContain('frontal-lobe');
  });

  it('are recall only', () => {
    const st = hint(initialState(rush, LOBES), 0);
    expect(st.letters).toBe(0);
    expect(st.status).toBe('ready');
  });
});

describe('review sessions', () => {
  const ids = ['cerebellum', 'brainstem', 'parietal-lobe'];
  const review: Config = { mode: 'recall', deck: 'lobes', length: 'count10', review: ids };

  it('deal exactly the regions under review', () => {
    const d = deal(review, emptyProgress());
    expect([...d.order].sort()).toEqual([...ids].sort());
    expect(d.day).toBeNull();
  });

  it('run untimed until every region is answered', () => {
    let st = initialState(review, ['cerebellum', 'brainstem', 'parietal-lobe']);
    st = answer(st, 'cerebellum', 0);
    expect(reviewProgress(st)).toEqual({ done: 1, total: 3 });
    st = answer(answer(st, 'brainstem', 10), 'parietal', 20);
    expect(st.status).toBe('finished');
    expect(reviewProgress(st)).toEqual({ done: 3, total: 3 });
  });

  it('bring a skipped region back, but not forever', () => {
    let st = initialState(review, ['cerebellum', 'brainstem']);
    for (let i = 0; i < 20 && st.status !== 'finished'; i++) st = advance(skip(st, i * 10), i * 10 + 5_000);
    expect(st.status).toBe('finished');
    expect(st.records.filter((r) => r.structureId === 'cerebellum')).toHaveLength(REVIEW_MAX_ASKS);
  });

  it('count toward region stats, never toward bests or history', () => {
    let st = initialState(review, ['cerebellum', 'brainstem', 'parietal-lobe']);
    st = answer(answer(answer(st, 'cerebellum', 0), 'brainstem', 10), 'parietal', 20);
    const p = emptyProgress();
    const out = recordSession(p, review, summarize(review, st.records, 30), st.records, 1);
    expect(out.isNewBest).toBe(false);
    expect(out.progress.bests).toEqual({});
    expect(out.progress.recent).toEqual([]);
    expect(Object.keys(out.progress.stats)).toHaveLength(3);
  });
});

describe('notes under the answer', () => {
  it('practice gives where the region is and what it does', () => {
    const fact = visibleFact(initialState({ mode: 'practice', deck: 'deep', length: 'count10' }, ['putamen', 'thalamus']));
    expect(fact).toMatchObject({ label: null, where: whereIs(S('putamen')) });
    expect(fact?.text).toBeTruthy();
  });

  it('labels the previous answer as such', () => {
    const st = answer(initialState({ mode: 'recall', deck: 'deep', length: 'count10' }, ['putamen', 'thalamus']), 'putamen', 0);
    expect(visibleFact(st)).toMatchObject({ label: 'previous answer', name: 'putamen', where: null });
  });

  it('a skipped recall answer is located once revealed', () => {
    const st = skip(initialState({ mode: 'recall', deck: 'deep', length: 'count10' }, ['putamen', 'thalamus']), 0);
    expect(visibleFact(st)).toMatchObject({ label: null, name: 'putamen', where: whereIs(S('putamen')) });
  });
});
