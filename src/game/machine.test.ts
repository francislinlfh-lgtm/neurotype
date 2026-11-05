import { describe, expect, it } from 'vitest';
import { findStructure } from '../anatomy/structures';
import { activeMs, initialState, reducer, REQUEUE_GAP, type Action, type State } from './machine';
import { summarize } from './scoring';
import type { Config } from './types';

const recall10: Config = { mode: 'recall', deck: 'lobes', length: 'count10' };
const practice60: Config = { mode: 'practice', deck: 'lobes', length: 'time60' };
const ORDER = ['frontal-lobe', 'parietal-lobe', 'temporal-lobe', 'occipital-lobe', 'cerebellum', 'brainstem', 'corpus-callosum', 'frontal-lobe', 'parietal-lobe', 'temporal-lobe', 'occipital-lobe', 'cerebellum'];

function run(state: State, ...actions: Action[]): State {
  return actions.reduce(reducer, state);
}

/** Type a string one character at a time, like a keyboard would. */
function typeChars(state: State, text: string, now: number): State {
  let st = state;
  for (const ch of text) st = reducer(st, { type: 'input', value: st.input + ch, now });
  return st;
}

const name = (id: string) => findStructure(id)!.name;

describe('session lifecycle', () => {
  it('starts on the first keystroke, not on load', () => {
    let st = initialState(recall10, ORDER);
    expect(st.status).toBe('ready');
    st = run(st, { type: 'tick', now: 5_000 });
    expect(st.status).toBe('ready');
    st = run(st, { type: 'input', value: 'f', now: 1_000 });
    expect(st.status).toBe('running');
    expect(st.startedAt).toBe(1_000);
  });

  it('pausing freezes active time and question latency', () => {
    let st = run(initialState(recall10, ORDER), { type: 'input', value: 'fr', now: 0 });
    st = run(st, { type: 'pause', now: 2_000 });
    expect(st.status).toBe('paused');
    expect(activeMs(st, 9_000)).toBe(2_000);
    // input while paused is ignored
    expect(run(st, { type: 'input', value: 'frontal', now: 3_000 }).input).toBe('fr');
    st = run(st, { type: 'resume', now: 10_000 }, { type: 'input', value: 'frontal lobe', now: 11_000 }, { type: 'submit', index: 0, now: 11_000 });
    expect(st.records[0]).toMatchObject({ outcome: 'correct', latencyMs: 3_000 });
  });

  it('esc outside a running session does nothing', () => {
    const st = initialState(recall10, ORDER);
    expect(run(st, { type: 'pause', now: 1 })).toBe(st);
    expect(run(st, { type: 'resume', now: 1 })).toBe(st);
  });
});

describe('recall', () => {
  it('correct answer advances immediately and records latency', () => {
    let st = run(initialState(recall10, ORDER), { type: 'input', value: 'frontal lobe', now: 100 }, { type: 'submit', index: 0, now: 1_600 });
    expect(st.index).toBe(1);
    expect(st.input).toBe('');
    expect(st.records).toEqual([expect.objectContaining({ structureId: 'frontal-lobe', outcome: 'correct', wrong: 0, latencyMs: 1_500 })]);
    // next question's clock starts at the moment it was shown
    st = run(st, { type: 'input', value: 'parietal', now: 2_000 }, { type: 'submit', index: 1, now: 2_600 });
    expect(st.records[1]!.latencyMs).toBe(1_000);
  });

  it('wrong answers stay on the question and count attempts', () => {
    let st = run(initialState(recall10, ORDER), { type: 'input', value: 'parietal lobe', now: 0 }, { type: 'submit', index: 0, now: 500 });
    expect(st.index).toBe(0);
    expect(st.wrong).toBe(1);
    expect(st.feedback).toMatchObject({ kind: 'wrong', namedOther: true, guess: 'parietal lobe' });
    expect(st.input).toBe(''); // cleared for the next try; the guess is echoed in feedback
    st = run(st, { type: 'input', value: 'frontal', now: 700 }, { type: 'submit', index: 0, now: 900 });
    expect(st.records[0]).toMatchObject({ outcome: 'correct', wrong: 1 });
  });

  it('ignores duplicate and stale submits', () => {
    let st = run(initialState(recall10, ORDER), { type: 'input', value: 'frontal lobe', now: 0 });
    st = run(st, { type: 'submit', index: 0, now: 10 }, { type: 'submit', index: 0, now: 11 });
    expect(st.records).toHaveLength(1);
    expect(st.index).toBe(1);
    // an empty Enter on the new question does nothing
    const before = st;
    expect(run(st, { type: 'submit', index: 1, now: 12 })).toBe(before);
  });

  it('skip reveals the answer, then advance moves on exactly once', () => {
    let st = run(initialState(recall10, ORDER), { type: 'input', value: 'x', now: 0 }, { type: 'skip', index: 0, now: 1_000 });
    expect(st.phase).toBe('revealed');
    expect(st.records).toEqual([expect.objectContaining({ outcome: 'skipped' })]);
    // typing and submitting are blocked while revealed
    expect(run(st, { type: 'input', value: 'abc', now: 1_100 }).input).toBe('');
    expect(run(st, { type: 'submit', index: 0, now: 1_100 })).toBe(st);
    st = run(st, { type: 'advance', index: 0, now: 2_000 }, { type: 'advance', index: 0, now: 2_001 });
    expect(st.index).toBe(1);
    expect(st.phase).toBe('answering');
    expect(st.records).toHaveLength(1);
  });

  it('re-queues a skipped structure a few questions later', () => {
    const st = run(initialState(recall10, ORDER), { type: 'skip', index: 0, now: 0 });
    expect(st.order[REQUEUE_GAP + 1]).toBe('frontal-lobe');
    expect(st.order.filter((id) => id === 'frontal-lobe').length).toBe(ORDER.filter((id) => id === 'frontal-lobe').length + 1);
  });

  it('skip from the ready state starts the session', () => {
    const st = run(initialState(recall10, ORDER), { type: 'skip', index: 0, now: 500 });
    expect(st.status).toBe('running');
    expect(st.startedAt).toBe(500);
  });

  it('related answers give a hint without counting as wrong', () => {
    const order = ['precentral-gyrus', 'postcentral-gyrus'];
    const st = run(initialState({ mode: 'recall', deck: 'gyri', length: 'count10' }, order), { type: 'input', value: 'primary motor cortex', now: 0 }, { type: 'submit', index: 0, now: 1 });
    expect(st.feedback?.kind).toBe('hint');
    expect(st.wrong).toBe(0);
    expect(st.hints).toBe(1);
  });

  it('finishes after ten resolved questions', () => {
    let st = initialState(recall10, ORDER);
    for (let i = 0; i < 10; i++) {
      st = run(st, { type: 'input', value: name(st.order[st.index]!), now: i * 1000 }, { type: 'submit', index: st.index, now: i * 1000 + 500 });
    }
    expect(st.status).toBe('finished');
    expect(st.records).toHaveLength(10);
    const s = summarize(st.config, st.records, st.endedAt!);
    expect(s).toMatchObject({ mode: 'recall', accuracy: 1, identified: 10, resolved: 10, attempts: 10 });
  });

  it('finishes on a skip that is the tenth question, after the reveal', () => {
    let st = initialState(recall10, ORDER);
    for (let i = 0; i < 9; i++) st = run(st, { type: 'input', value: name(st.order[st.index]!), now: i }, { type: 'submit', index: st.index, now: i });
    st = run(st, { type: 'skip', index: st.index, now: 100 });
    expect(st.status).toBe('running');
    st = run(st, { type: 'advance', index: st.index, now: 200 });
    expect(st.status).toBe('finished');
    const s = summarize(st.config, st.records, st.endedAt!);
    expect(s).toMatchObject({ identified: 9, resolved: 10, attempts: 10 });
    expect(s.mode === 'recall' && s.accuracy).toBeCloseTo(0.9);
  });
});

describe('practice', () => {
  it('auto-advances when the term is typed exactly', () => {
    let st = typeChars(initialState(practice60, ORDER), 'frontal lob', 0);
    expect(st.index).toBe(0);
    st = typeChars(st, 'e', 2_000);
    expect(st.index).toBe(1);
    expect(st.records[0]).toMatchObject({ outcome: 'correct', keystrokes: 12, correctKeystrokes: 12 });
  });

  it('counts wrong keystrokes even after they are corrected', () => {
    let st = typeChars(initialState(practice60, ORDER), 'fx', 0);
    st = run(st, { type: 'input', value: 'f', now: 1 }); // backspace
    st = typeChars(st, 'rontal lobe', 2);
    expect(st.records[0]).toMatchObject({ keystrokes: 13, correctKeystrokes: 12 });
  });

  it('is case-insensitive and ignores a leading space', () => {
    let st = typeChars(initialState(practice60, ORDER), 'Frontal Lobe', 0);
    expect(st.index).toBe(1);
    st = run(st, { type: 'input', value: ' ', now: 1 });
    expect(st.input).toBe('');
    expect(st.keystrokes).toBe(0);
  });

  it('enter on an incomplete term flags it without advancing', () => {
    const st = run(typeChars(initialState(practice60, ORDER), 'front', 0), { type: 'submit', index: 0, now: 1 });
    expect(st.index).toBe(0);
    expect(st.feedback?.kind).toBe('incomplete');
  });

  it('time-up ends the session and keeps the partial term for accuracy', () => {
    let st = typeChars(initialState(practice60, ORDER), 'frontal lobe', 0); // started at 0
    st = typeChars(st, 'parx', 30_000);
    st = run(st, { type: 'tick', now: 59_999 });
    expect(st.status).toBe('running');
    st = run(st, { type: 'tick', now: 60_000 });
    expect(st.status).toBe('finished');
    expect(st.endedAt).toBe(60_000);
    expect(st.records[1]).toMatchObject({ outcome: 'unfinished', keystrokes: 4, correctKeystrokes: 3, partialChars: 3 });
    const s = summarize(st.config, st.records, st.endedAt!);
    // (12 chars + 1 separator + 3 partial) / 5 / 1 minute
    expect(s.mode === 'practice' && s.wpm).toBeCloseTo(16 / 5);
    expect(s.mode === 'practice' && s.accuracy).toBeCloseTo(15 / 16);
  });

  it('paused time does not count toward the 60 seconds', () => {
    let st = typeChars(initialState(practice60, ORDER), 'f', 0);
    st = run(st, { type: 'pause', now: 10_000 }, { type: 'resume', now: 40_000 }, { type: 'tick', now: 65_000 });
    expect(st.status).toBe('running');
    st = run(st, { type: 'tick', now: 90_000 });
    expect(st.status).toBe('finished');
  });

  it('skip in practice moves straight on', () => {
    const st = run(initialState(practice60, ORDER), { type: 'skip', index: 0, now: 0 });
    expect(st.index).toBe(1);
    expect(st.phase).toBe('answering');
    expect(st.records[0]!.outcome).toBe('skipped');
  });
});
