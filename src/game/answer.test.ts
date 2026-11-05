import { describe, expect, it } from 'vitest';
import { findStructure } from '../anatomy/structures';
import { editDistance, judge, normalize } from './answer';
import { CATALOG } from './catalog';

const S = (id: string) => {
  const s = findStructure(id);
  if (!s) throw new Error(id);
  return s;
};

describe('normalize', () => {
  it('folds case, punctuation, diacritics and whitespace', () => {
    expect(normalize('  Corpus   Callosum ')).toBe('corpus callosum');
    expect(normalize("Broca's area")).toBe('brocas area');
    expect(normalize('brain-stem')).toBe('brain stem');
    expect(normalize('Amýgdala')).toBe('amygdala');
  });
});

describe('editDistance', () => {
  it('counts transpositions as one edit', () => {
    expect(editDistance('putamen', 'puatmen')).toBe(1);
    expect(editDistance('cuneus', 'precuneus')).toBe(3);
    expect(editDistance('', 'abc')).toBe(3);
  });
});

describe('judge', () => {
  const frontal = S('frontal-lobe');
  it('accepts the name and aliases', () => {
    expect(judge('frontal lobe', frontal, CATALOG)).toEqual({ kind: 'correct', spelling: false });
    expect(judge('Frontal', frontal, CATALOG)).toEqual({ kind: 'correct', spelling: false });
    expect(judge('brain stem', S('brainstem'), CATALOG)).toEqual({ kind: 'correct', spelling: false });
  });

  it('ignores empty input', () => {
    expect(judge('   ', frontal, CATALOG)).toEqual({ kind: 'empty' });
  });

  it('flags naming a different structure', () => {
    expect(judge('parietal lobe', frontal, CATALOG)).toEqual({ kind: 'wrong', namedOther: true });
    expect(judge('thalamus', frontal, CATALOG)).toEqual({ kind: 'wrong', namedOther: true });
    expect(judge('banana', frontal, CATALOG)).toEqual({ kind: 'wrong', namedOther: false });
  });

  it('accepts small misspellings but records them', () => {
    expect(judge('cerebelum', S('cerebellum'), CATALOG)).toEqual({ kind: 'correct', spelling: true, typed: 'cerebelum' });
    expect(judge('hippocampas', S('hippocampus'), CATALOG)).toMatchObject({ kind: 'correct', spelling: true });
  });

  it('does not let a typo land on the target when it is a real other structure', () => {
    expect(judge('cuneus', S('precuneus'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true });
    expect(judge('precentral gyrus', S('postcentral-gyrus'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true });
    expect(judge('3rd ventricle', S('fourth-ventricle'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true });
  });

  it('resolves a typo to the strictly nearest structure, and rejects ties', () => {
    // one edit from postcentral, two from precentral
    expect(judge('pstcentral gyrus', S('postcentral-gyrus'), CATALOG).kind).toBe('correct');
    expect(judge('pstcentral gyrus', S('precentral-gyrus'), CATALOG).kind).toBe('wrong');
  });

  it('short answers must be exact', () => {
    expect(judge('cunes', S('cuneus'), CATALOG).kind).toBe('correct'); // 6 letters → 1 typo
    expect(judge('putamn', S('putamen'), CATALOG).kind).toBe('correct');
    expect(judge('3th ventricle', S('fourth-ventricle'), CATALOG).kind).toBe('wrong');
  });

  it('gives a hint for related functional names', () => {
    expect(judge('primary motor cortex', S('precentral-gyrus'), CATALOG).kind).toBe('related');
    expect(judge("Broca's area", S('pars-triangularis'), CATALOG).kind).toBe('related');
  });

  it('a functional name of a different structure is a misidentification', () => {
    expect(judge('primary motor cortex', S('postcentral-gyrus'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true });
  });
});
