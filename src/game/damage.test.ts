import { describe, expect, it } from 'vitest';
import { LESIONS } from '../anatomy/lesions';
import { findStructure } from '../anatomy/structures';
import { VIEWS } from '../anatomy/views';
import { acceptedAnswers, normalize } from './answer';
import { COMEBACK, damageReducer, damageRound, dealRound, foldLesions, judgeLesion, lesionById, litParcels, parseLesionStats, ROUND, scored, signOf, solvedCount, tapped, targetOf, type DamageAction, type DamageState, type LesionStats } from './damage';

const card = (id: string) => lesionById(id)!;
const run = (s: DamageState, ...actions: DamageAction[]) => actions.reduce(damageReducer, s);
const say = (text: string): DamageAction => ({ type: 'answer', text });

describe('the cards', () => {
  it('have unique ids, text short enough to read at a glance, and a source', () => {
    expect(new Set(LESIONS.map((l) => l.id)).size).toBe(LESIONS.length);
    for (const l of LESIONS) {
      expect(l.prompt.length, l.id).toBeLessThanOrEqual(100);
      expect(l.why.length, l.id).toBeLessThanOrEqual(125);
      expect(l.side.length, l.id).toBeLessThanOrEqual(34);
      expect(l.sources.length, l.id).toBeGreaterThan(0);
      for (const u of l.sources) expect(u, l.id).toMatch(/^https:\/\/(www|pmc|pubmed)\.ncbi\.nlm\.nih\.gov\//);
    }
  });

  it('point at real structures, and light only parcels on the figure shown', () => {
    for (const l of LESIONS) {
      for (const id of [l.target, ...(l.accept ?? []), ...(l.lit ?? [])]) expect(findStructure(id), `${l.id}: ${id}`).toBeDefined();
      const { parcels } = VIEWS[targetOf(l).view].atlas;
      for (const p of litParcels(l)) expect(parcels[p], `${l.id}: ${p}`).toBeTypeOf('string');
    }
  });

  it('hyphenated entries in broad and near are structure ids, not typos', () => {
    for (const l of LESIONS) for (const e of [...(l.broad ?? []), ...(l.near ?? [])]) if (e.includes('-')) expect(findStructure(e), `${l.id}: ${e}`).toBeDefined();
  });

  it('never give the answer away in the symptom or the side', () => {
    for (const l of LESIONS) {
      const text = ` ${normalize(`${l.prompt} ${l.side}`)} `;
      const answers = [targetOf(l), ...(l.accept ?? []).map((id) => findStructure(id)!)].flatMap(acceptedAnswers).concat((l.also ?? []).map(normalize));
      for (const a of answers) expect(text.includes(` ${a} `), `${l.id}: "${a}"`).toBe(false);
    }
  });

  it('accept every right answer, and nudge for every broad or near one', () => {
    for (const l of LESIONS) {
      const right = [targetOf(l), ...(l.accept ?? []).map((id) => findStructure(id)!)].flatMap((s) => [s.name, ...s.aliases]).concat(l.also ?? []);
      for (const a of right) expect(judgeLesion(a, l).kind, `${l.id}: ${a}`).toBe('correct');
      for (const e of l.broad ?? []) expect(judgeLesion(findStructure(e)?.name ?? e, l).kind, `${l.id}: ${e}`).toBe('broad');
      for (const e of l.near ?? []) expect(judgeLesion(findStructure(e)?.name ?? e, l).kind, `${l.id}: ${e}`).toBe('near');
    }
  });
});

describe('judging', () => {
  it('takes functional names and typos, and names what was said instead', () => {
    expect(judgeLesion('Broca’s area', card('broca')).kind).toBe('correct');
    expect(judgeLesion('hipocampus', card('amnesia')).kind).toBe('correct');
    expect(judgeLesion('cerebellum', card('broca'))).toEqual({ kind: 'wrong', named: 'cerebellum' });
    expect(judgeLesion("broca's area", card('wernicke')).kind).toBe('wrong');
    expect(judgeLesion('asdfgh', card('broca')).kind).toBe('unknown');
    expect(judgeLesion('  ', card('broca')).kind).toBe('empty');
  });

  it('says what damage to the named region would do', () => {
    expect(signOf('precentral gyrus')).toMatch(/face and arm/);
    expect(signOf('pars triangularis')).toBe('Broca’s aphasia');
    expect(signOf('superior frontal sulcus')).toBeNull();
  });
});

describe('tapping the figure', () => {
  const tap = (id: string, parcel: string) => tapped(card(id), targetOf(card(id)).view, parcel);

  it('means the region under the finger, not its lobe, even where another figure teaches it', () => {
    expect(tap('broca', 'parstriangularis')).toBe('pars opercularis');
    expect(tap('face-arm', 'superiortemporal')).toBe('superior temporal gyrus');
    expect(tap('face-arm', 'inferiorparietal')).toBe('angular gyrus');
    expect(tap('gerstmann', 'G_pariet_inf-Supramar')).toBe('supramarginal gyrus');
    expect(tap('chorea', 'ventraldc-left')).toBeNull();
  });

  it('doesn’t give credit for the wrong part of a right lobe or gyrus', () => {
    expect(judgeLesion(tap('neglect', 'postcentral')!, card('neglect')).kind).toBe('wrong');
    // The back of the cingulate: right gyrus, wrong part.
    expect(judgeLesion(tap('akinetic-mutism', 'posteriorcingulate')!, card('akinetic-mutism')).kind).toBe('broad');
  });

  it('every card can be solved by tapping its lit region, and every named tap is understood', () => {
    for (const l of LESIONS) {
      const { view } = targetOf(l);
      for (const p of litParcels(l)) expect(judgeLesion(tapped(l, view, p)!, l).kind, `${l.id}: ${p}`).toBe('correct');
      for (const p of Object.keys(VIEWS[view].atlas.parcels)) {
        const name = tapped(l, view, p);
        if (name) expect(['correct', 'broad', 'near', 'wrong'], `${l.id}: ${p} → ${name}`).toContain(judgeLesion(name, l).kind);
      }
    }
  });

  it('answers the card; a part with no name costs nothing', () => {
    expect(run(damageRound(['ataxia']), { type: 'tap', parcel: 'cerebellum-cortex' }).results[0]).toMatchObject({ outcome: 'right' });
    expect(run(damageRound(['chorea']), { type: 'tap', parcel: 'ventraldc-left' })).toMatchObject({ phase: 'asking', named: [], message: { kind: 'unnamed' } });
  });
});

describe('a round', () => {
  const start = () => damageRound(['broca', 'ataxia', 'amnesia', 'faces', 'deaf']);

  it('first try is right; a second try is helped; nudges and typing slips cost nothing', () => {
    let s = run(start(), say('frontal lobe'), say('qwerty'), say('pars orbitalis'));
    expect(s).toMatchObject({ phase: 'asking', named: [], message: { kind: 'near' } });
    s = run(s, say("broca's area"));
    expect(s.results[0]).toMatchObject({ outcome: 'right', named: [] });
    s = run(s, { type: 'next' }, say('thalamus'));
    expect(s).toMatchObject({ phase: 'asking', named: ['thalamus'], message: { kind: 'wrong', named: 'thalamus' } });
    s = run(s, say('cerebellum'));
    expect(s.results[1]).toMatchObject({ outcome: 'helped', named: ['thalamus'] });
  });

  it('two wrong regions show the answer, and the card comes back once a few cards later', () => {
    let s = run(start(), say('thalamus'), say('amygdala'));
    expect(s.phase).toBe('revealed');
    expect(s.results[0]).toMatchObject({ outcome: 'missed', comeback: false });
    expect(s.order.indexOf('broca', 1)).toBe(1 + COMEBACK);
    s = run(s, { type: 'next' }, say('cerebellum'), { type: 'next' }, say('hippocampus'), { type: 'next' }, say('fusiform'), { type: 'next' });
    expect(s.order[s.index]).toBe('broca');
    // Missed again: shown, but not queued a third time, and not part of the score.
    s = run(s, { type: 'reveal' });
    expect(s.order.filter((x) => x === 'broca')).toHaveLength(2);
    expect(scored(s.results)).toHaveLength(4);
  });

  it('ends after the last card, and ignores answers while the answer is showing', () => {
    let s = run(damageRound(['ataxia']), say('cerebellum'));
    expect(run(s, say('thalamus'))).toBe(s);
    s = run(s, { type: 'next' });
    expect(s.phase).toBe('done');
    expect(run(s, say('cerebellum'))).toBe(s);
  });
});

describe('dealing and the record', () => {
  it('deals ten different cards, new ones first', () => {
    const ids = dealRound({}, 7);
    expect(ids).toHaveLength(ROUND);
    expect(new Set(ids).size).toBe(ROUND);
    const seen: LesionStats = Object.fromEntries(ids.map((id) => [id, { seen: 1, right: 1, last: 5, ok: true }]));
    expect(dealRound(seen, 8).some((id) => ids.includes(id))).toBe(false);
  });

  it('brings back what was missed last time, and mixes in the oldest once all are seen', () => {
    const all: LesionStats = Object.fromEntries(LESIONS.map((l, i) => [l.id, { seen: 1, right: 1, last: i, ok: true }]));
    all.deaf = { seen: 1, right: 0, last: 99, ok: false };
    const ids = dealRound(all, 3);
    expect(ids).toContain('deaf');
    expect(ids).toContain(LESIONS[0]!.id);
  });

  it('records first appearances only', () => {
    const s = run(damageRound(['broca']), { type: 'reveal' }, { type: 'next' }, say('broca'), { type: 'next' });
    expect(s.phase).toBe('done');
    const stats = foldLesions({}, s.results, 42);
    expect(stats).toEqual({ broca: { seen: 1, right: 0, last: 42, ok: false } });
    expect(solvedCount(stats)).toBe(0);
  });

  it('reads stored records defensively', () => {
    const good = { seen: 2, right: 1, last: 3, ok: true };
    expect(parseLesionStats({ broca: good, gone: good, deaf: { seen: -1 }, faces: null })).toEqual({ broca: good });
    expect(parseLesionStats('x')).toEqual({});
  });
});
