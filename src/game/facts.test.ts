import { describe, expect, it } from 'vitest';
import { describedNames, regionFunction } from '../anatomy/functions';
import { DECKS } from '../anatomy/structures';
import { acceptedAnswers, normalize } from './answer';
import { visibleFact } from './facts';
import { initialState, reducer, type State } from './machine';
import type { Config } from './types';

const all = Object.values(DECKS).flatMap((d) => d.structures);
const config = (mode: Config['mode'], deck: Config['deck'] = 'deep'): Config => ({ mode, deck, length: 'count10' });
const start = (mode: Config['mode'], order: string[]): State => initialState(config(mode), order, null);

function answer(s: State, text: string, now: number): State {
  const typed = reducer(s, { type: 'input', value: text, now });
  return reducer(typed, { type: 'submit', index: typed.index, now: now + 1 });
}

describe('region functions', () => {
  it('every structure has one', () => {
    for (const s of all) expect(regionFunction(s.name), s.name).toBeTruthy();
  });

  it('every entry belongs to a real structure', () => {
    const names = new Set(all.map((s) => s.name));
    for (const n of describedNames()) expect(names.has(n), n).toBe(true);
  });

  it('every line is short enough to read at a glance', () => {
    for (const n of describedNames()) expect(regionFunction(n)!.length, n).toBeLessThanOrEqual(84);
  });

  it('with its name in front, every line fits one row on a desktop screen', () => {
    // 58rem of 14px DM Mono holds 110 characters.
    for (const n of describedNames()) expect(`${n} · ${regionFunction(n)!}`.length, n).toBeLessThanOrEqual(110);
  });

  it('every line reads as a fragment: no capital start, no final full stop', () => {
    for (const n of describedNames()) {
      const t = regionFunction(n)!;
      expect(t[0], n).toBe(t[0]!.toLowerCase());
      expect(t.endsWith('.'), n).toBe(false);
    }
  });
});

describe('visibleFact', () => {
  it('practice describes the region being typed, without repeating its name', () => {
    const fact = visibleFact(start('practice', ['hippocampus', 'amygdala']));
    expect(fact).toMatchObject({ name: null, text: regionFunction('hippocampus') });
  });

  it('recall shows nothing until something has been answered', () => {
    expect(visibleFact(start('recall', ['hippocampus', 'amygdala']))).toBeNull();
  });

  it('recall describes the region just answered, never the one on screen', () => {
    const s = answer(start('recall', ['hippocampus', 'amygdala']), 'hippocampus', 10);
    expect(visibleFact(s)).toMatchObject({ name: 'hippocampus', text: regionFunction('hippocampus') });
  });

  it('rush describes the region just answered', () => {
    const s = answer(start('rush', ['thalamus', 'putamen']), 'thalamus', 10);
    expect(visibleFact(s)).toMatchObject({ name: 'thalamus', text: regionFunction('thalamus') });
  });

  it('a revealed answer is explained straight away', () => {
    const s = reducer(start('recall', ['hippocampus', 'amygdala', 'putamen', 'thalamus', 'caudate-nucleus']), { type: 'skip', index: 0, now: 5 });
    expect(s.phase).toBe('revealed');
    expect(visibleFact(s)).toMatchObject({ name: 'hippocampus', text: regionFunction('hippocampus') });
  });

  it('stays quiet when the last line would name the current question', () => {
    // The fourth ventricle's line mentions the brainstem and cerebellum.
    const s = answer(start('recall', ['fourth-ventricle', 'deep-cerebellum']), 'fourth ventricle', 10);
    expect(s.index).toBe(1);
    expect(visibleFact(s)).toBeNull();
  });

  it('stays quiet when the same name is asked next in another view', () => {
    const s = answer(start('recall', ['occipital-lobe', 'occipital-lobe-medial']), 'occipital lobe', 10);
    expect(s.index).toBe(1);
    expect(visibleFact(s)).toBeNull();
  });

  it('stays quiet when the answered name contains an accepted answer for the next one', () => {
    // "temporal" alone is accepted for the temporal lobe.
    const s = answer(start('recall', ['temporal-pole', 'temporal-lobe']), 'temporal pole', 10);
    expect(s.index).toBe(1);
    expect(visibleFact(s)).toBeNull();
  });

  it('does not treat part of a longer word as naming the question', () => {
    // The subparietal sulcus's line says "precuneus", which contains "cuneus" but isn't it.
    const s = answer(start('recall', ['subparietal-sulcus', 'cuneus']), 'subparietal sulcus', 10);
    expect(visibleFact(s)?.name).toBe('subparietal sulcus');
  });

  it('never appears once the session is over', () => {
    const s = { ...start('practice', ['hippocampus']), status: 'finished' as const };
    expect(visibleFact(s)).toBeNull();
  });
});

it('across every pair of regions, a line never names the question on screen', () => {
  for (const a of all)
    for (const b of all) {
      const s = answer(start('recall', [a.id, b.id]), a.name, 10);
      if (s.index !== 1) continue;
      const fact = visibleFact(s);
      if (!fact) continue;
      const text = ` ${normalize(`${fact.name} ${fact.text}`)} `;
      for (const accepted of acceptedAnswers(b)) expect(text.includes(` ${accepted} `), `${a.id} → ${b.id}: "${accepted}"`).toBe(false);
    }
});
