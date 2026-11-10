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
    expect(judge('parietal lobe', frontal, CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'parietal lobe' });
    expect(judge('thalamus', frontal, CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'thalamus' });
    expect(judge('banana', frontal, CATALOG)).toEqual({ kind: 'wrong', namedOther: false });
  });

  it('accepts small misspellings but records them', () => {
    expect(judge('cerebelum', S('cerebellum'), CATALOG)).toEqual({ kind: 'correct', spelling: true, typed: 'cerebelum' });
    expect(judge('hippocampas', S('hippocampus'), CATALOG)).toMatchObject({ kind: 'correct', spelling: true });
  });

  it('does not let a typo land on the target when it is a real other structure', () => {
    expect(judge('cuneus', S('precuneus'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'cuneus' });
    expect(judge('precentral gyrus', S('postcentral-gyrus'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'precentral gyrus' });
    expect(judge('3rd ventricle', S('fourth-ventricle'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'third ventricle' });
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
    expect(judge('primary motor cortex', S('postcentral-gyrus'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'precentral gyrus' });
  });
});

describe('judge: sulci and tracts', () => {
  it('accepts classic eponyms', () => {
    expect(judge('Sylvian fissure', S('lateral-sulcus'), CATALOG).kind).toBe('correct');
    expect(judge('fissure of Rolando', S('central-sulcus'), CATALOG).kind).toBe('correct');
    expect(judge("Heschl's gyrus", S('transverse-temporal-gyrus'), CATALOG).kind).toBe('correct');
    expect(judge('pyramidal tract', S('corticospinal-tract'), CATALOG).kind).toBe('correct');
  });

  it('a gyrus is not its neighbouring sulcus', () => {
    expect(judge('precentral gyrus', S('precentral-sulcus'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'precentral gyrus' });
    expect(judge('superior temporal gyrus', S('superior-temporal-sulcus'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'superior temporal gyrus' });
  });

  it('the cortex and the sulcus it lines point at each other with hints', () => {
    expect(judge('calcarine sulcus', S('pericalcarine-cortex'), CATALOG).kind).toBe('related');
    expect(judge('pericalcarine cortex', S('calcarine-sulcus'), CATALOG).kind).toBe('related');
  });

  it('naming the whole cingulum for its parahippocampal part earns a hint, not a miss', () => {
    expect(judge('cingulum', S('parahippocampal-cingulum'), CATALOG).kind).toBe('related');
    expect(judge('cingulum', S('cingulum'), CATALOG).kind).toBe('correct');
    expect(judge('parahippocampal cingulum', S('cingulum'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'parahippocampal cingulum' });
  });

  it('forceps major and minor are two edits apart, so each tolerates only one', () => {
    expect(judge('forceps majr', S('forceps-major'), CATALOG).kind).toBe('correct');
    expect(judge('forceps mnor', S('forceps-minor'), CATALOG).kind).toBe('correct');
    // equally close to both: never credited
    expect(judge('forceps mijor', S('forceps-major'), CATALOG).kind).toBe('wrong');
    expect(judge('forceps minor', S('forceps-major'), CATALOG)).toEqual({ kind: 'wrong', namedOther: true, named: 'forceps minor' });
  });
});
