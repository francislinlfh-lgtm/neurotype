import { describe, expect, it } from 'vitest';
import { DECKS, findStructure } from '../anatomy/structures';
import { emptyProgress, recordSession } from '../storage/progress';
import { activeMs, clockMs, currentStructure, initialState, lockRemaining, reducer, REQUEUE_GAP, type Action, type State } from './machine';
import { summarize, type RushSummary } from './scoring';
import { multiplier, RUSH, type Config } from './types';

const rushLobes: Config = { mode: 'rush', deck: 'lobes', length: 'count10' }; // length is ignored by Rush
const LOBES = DECKS.lobes.structures.map((s) => s.id);
/** A long order with no immediate repeats. */
const ORDER = Array.from({ length: 120 }, (_, i) => LOBES[i % LOBES.length]!);

const run = (st: State, ...actions: Action[]) => actions.reduce(reducer, st);
const name = (st: State) => currentStructure(st).name;
/** A real structure that is not the current target. */
const otherName = (st: State) => findStructure(LOBES.find((id) => id !== currentStructure(st).id)!)!.name;

function answer(st: State, text: string, now: number): State {
  return run(st, { type: 'input', value: text, now }, { type: 'submit', index: st.index, now });
}

function correctStreak(st: State, n: number, now: number): State {
  for (let i = 0; i < n; i++) st = answer(st, name(st), now + i);
  return st;
}

const summary = (st: State) => summarize(st.config, st.records, st.endedAt ?? activeMs(st, 0), { maxCombo: st.maxCombo }) as RushSummary;

describe('rush basics', () => {
  it('is always a 60-second session regardless of the stored length', () => {
    let st = answer(initialState(rushLobes, ORDER), name(initialState(rushLobes, ORDER)), 0);
    for (let i = 0; i < 15; i++) st = answer(st, name(st), 100 + i);
    expect(st.status).toBe('running'); // a count10 config would have finished at 10
    st = run(st, { type: 'tick', now: 59_999 });
    expect(st.status).toBe('running');
    st = run(st, { type: 'tick', now: 60_000 });
    expect(st.status).toBe('finished');
    expect(st.endedAt).toBe(RUSH.durationMs);
  });

  it('a correct answer advances immediately and scores base × multiplier', () => {
    let st = initialState(rushLobes, ORDER);
    st = answer(st, name(st), 0);
    expect(st.index).toBe(1);
    expect(st.phase).toBe('answering');
    expect(st.score).toBe(100);
    expect(st.combo).toBe(1);
    expect(st.gain).toMatchObject({ points: 100 });
  });

  it('the combo multiplier steps up at 5, 10 and 20', () => {
    expect([1, 4, 5, 9, 10, 19, 20, 50].map(multiplier)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    const st = correctStreak(initialState(rushLobes, ORDER), 12, 0);
    // 4×100 + 5×200 + 3×300
    expect(st.score).toBe(400 + 1000 + 900);
    expect(st.combo).toBe(12);
    expect(st.milestone?.combo).toBe(10);
  });
});

describe('misses and combo resets', () => {
  it('naming another structure is a miss: combo resets, answer shown, no points', () => {
    let st = correctStreak(initialState(rushLobes, ORDER), 6, 0);
    const before = st.score;
    const target = currentStructure(st).id;
    st = answer(st, otherName(st), 1_000);
    expect(st.phase).toBe('revealed');
    expect(st.combo).toBe(0);
    expect(st.comboLost?.combo).toBe(6);
    expect(st.score).toBe(before);
    expect(st.records.at(-1)).toMatchObject({ structureId: target, outcome: 'missed', points: 0, wrong: 1 });
    expect(st.feedback).toMatchObject({ kind: 'miss' });
  });

  it('a misspelling of another structure is still a miss', () => {
    let st = initialState(rushLobes, ['parietal-lobe', 'frontal-lobe', 'temporal-lobe']);
    st = answer(st, 'frontl lobe', 0);
    expect(st.records.at(-1)?.outcome).toBe('missed');
  });

  it('the miss lockout cannot be skipped with Enter', () => {
    let st = answer(initialState(rushLobes, ORDER), 'x', 0); // starts the clock at 0
    st = answer(st, otherName(st), 1_000);
    expect(lockRemaining(st, 1_000)).toBe(RUSH.missLockMs);
    st = run(st, { type: 'advance', index: st.index, now: 1_000 + RUSH.missLockMs - 1 });
    expect(st.phase).toBe('revealed');
    st = run(st, { type: 'advance', index: st.index, now: 1_000 + RUSH.missLockMs });
    expect(st.phase).toBe('answering');
  });

  it('typing during the lockout is ignored', () => {
    let st = answer(initialState(rushLobes, ORDER), otherName(initialState(rushLobes, ORDER)), 0);
    st = run(st, { type: 'input', value: 'fron', now: 100 });
    expect(st.input).toBe('');
  });

  it('skipping is a miss too (no free skips to protect a combo)', () => {
    let st = correctStreak(initialState(rushLobes, ORDER), 3, 0);
    st = run(st, { type: 'skip', index: st.index, now: 10 });
    expect(st.combo).toBe(0);
    expect(st.phase).toBe('revealed');
    expect(st.records.at(-1)?.outcome).toBe('skipped');
  });

  it('a missed region comes back later and is worth half', () => {
    let st = initialState(rushLobes, ORDER);
    const missedId = currentStructure(st).id;
    st = answer(st, otherName(st), 0);
    expect(st.order[st.index + 1 + REQUEUE_GAP]).toBe(missedId);
    st = run(st, { type: 'advance', index: st.index, now: RUSH.missLockMs });
    for (let i = 0; i < REQUEUE_GAP; i++) st = answer(st, name(st), 2_000 + i);
    expect(currentStructure(st).id).toBe(missedId);
    const before = st.score;
    st = answer(st, name(st), 3_000);
    // combo was 4 → 5th straight correct is ×2, on the reduced base
    expect(st.score - before).toBe(RUSH.recoveredBase * 2);
    expect(summary(st).recovered).toBe(1);
    // only the first comeback is discounted
    while (currentStructure(st).id !== missedId) st = answer(st, name(st), 4_000);
    const again = st.score;
    st = answer(st, name(st), 5_000);
    expect(st.score - again).toBe(RUSH.base * multiplier(st.combo));
    expect(summary(st).recovered).toBe(1);
  });
});

describe('typing slips are not knowledge errors', () => {
  it('unrecognised text keeps the input, keeps the combo, costs nothing', () => {
    let st = correctStreak(initialState(rushLobes, ORDER), 3, 0);
    st = answer(st, 'qwerty', 10);
    expect(st.phase).toBe('answering');
    expect(st.input).toBe('qwerty');
    expect(st.combo).toBe(3);
    expect(st.feedback?.kind).toBe('unrecognised');
    st = answer(st, name(st), 20);
    expect(st.combo).toBe(4);
    const s = summary({ ...st, endedAt: 1_000 });
    expect(s.slips).toBe(1);
    expect(s.accuracy).toBe(1);
  });

  it('accepted misspellings of the target keep the combo going', () => {
    let st = initialState(rushLobes, ['cerebellum', 'frontal-lobe']);
    st = answer(st, 'cerebelum', 0);
    expect(st.combo).toBe(1);
    expect(st.records[0]).toMatchObject({ outcome: 'correct', spelling: 'cerebelum' });
  });
});

describe('scores cannot be inflated', () => {
  it('a repeated submission is judged once; the next question is a different region', () => {
    let st = initialState(rushLobes, ORDER);
    const first = name(st);
    st = run(st, { type: 'input', value: first, now: 0 }, { type: 'submit', index: 0, now: 1 }, { type: 'submit', index: 0, now: 2 });
    expect(st.records).toHaveLength(1);
    expect(st.score).toBe(100);
    // submitting the same name again on the next region is a miss, not more points
    st = answer(st, first, 3);
    expect(st.records.at(-1)?.outcome).toBe('missed');
    expect(st.score).toBe(100);
  });

  it('spamming one answer scores far less than knowing the regions', () => {
    // Bot A types "frontal lobe" for everything; bot B knows every answer. Same 60 s.
    const spam = (() => {
      let st = initialState(rushLobes, ORDER);
      let t = 0;
      while (st.status !== 'finished') {
        if (st.phase === 'revealed') {
          t += RUSH.missLockMs;
          st = run(st, { type: 'advance', index: st.index, now: t }, { type: 'tick', now: t });
          continue;
        }
        t += 400;
        st = run(st, ...[{ type: 'input', value: 'frontal lobe', now: t } as Action, { type: 'submit', index: st.index, now: t } as Action, { type: 'tick', now: t } as Action]);
      }
      return summary(st);
    })();
    const expert = (() => {
      let st = initialState(rushLobes, ORDER);
      let t = 0;
      while (st.status !== 'finished') {
        t += 1_500; // slower per answer than the spammer
        st = run(st, { type: 'input', value: name(st), now: t }, { type: 'submit', index: st.index, now: t }, { type: 'tick', now: t });
      }
      return summary(st);
    })();
    expect(spam.maxCombo).toBeLessThanOrEqual(1);
    expect(spam.accuracy).toBeLessThan(0.35);
    expect(expert.score).toBeGreaterThan(spam.score * 5);
  });

  it('pausing swaps the region and resets the combo, so a pause never buys thinking time', () => {
    let st = correctStreak(initialState(rushLobes, ORDER), 4, 0);
    const seen = currentStructure(st).id;
    st = run(st, { type: 'pause', now: 100 }, { type: 'resume', now: 30_100 });
    expect(currentStructure(st).id).not.toBe(seen);
    expect(st.combo).toBe(0);
    expect(st.comboLost?.combo).toBe(4);
    expect(st.order.slice(st.index)).toContain(seen); // it comes back later
    // the pause itself is not counted against the clock
    expect(activeMs(st, 30_100)).toBe(100);
  });
});

describe('rush summary and personal bests', () => {
  function finishedRun(correct: number, misses: number): State {
    let st = initialState(rushLobes, ORDER);
    let t = 0;
    st = correctStreak(st, correct, t);
    for (let i = 0; i < misses; i++) {
      st = answer(st, otherName(st), (t += 10));
      st = run(st, { type: 'advance', index: st.index, now: (t += RUSH.missLockMs) });
    }
    return run(st, { type: 'tick', now: 60_000 + t });
  }

  it('summarises score, accuracy, combo and the trail', () => {
    const st = finishedRun(6, 2);
    const s = summary(st);
    expect(s.score).toBe(st.score);
    expect(s.identified).toBe(6);
    expect(s.missed).toBe(2);
    expect(s.accuracy).toBeCloseTo(6 / 8);
    expect(s.maxCombo).toBe(6);
    expect(s.trail.map((m) => m.mark)).toEqual(['hit', 'hit', 'hit', 'hit', 'hit', 'hit', 'miss', 'miss']);
    expect(s.trail[4]?.milestone).toBe(true); // 5th in a row
  });

  it('stores score and combo bests per deck and reports the comparison', () => {
    const first = finishedRun(8, 1);
    const s1 = summary(first);
    const o1 = recordSession(emptyProgress(), first.config, s1, first.records, 1);
    expect(o1.isNewBest).toBe(true);
    expect(o1.previousBest).toBeNull();
    expect(o1.progress.bests['rush:lobes']?.value).toBe(s1.score);
    expect(o1.progress.combos['rush:lobes']).toBe(8);

    const second = finishedRun(3, 0);
    const s2 = summary(second);
    const o2 = recordSession(o1.progress, second.config, s2, second.records, 2);
    expect(o2.isNewBest).toBe(false);
    expect(o2.previousBest?.value).toBe(s1.score);
    expect(o2.isNewComboBest).toBe(false);
    expect(o2.previousComboBest).toBe(8);
    // Rush results also train the adaptive order
    expect(Object.keys(o2.progress.stats).length).toBeGreaterThan(0);
    // and a different deck keeps separate bests
    const gyri = { ...second, config: { ...second.config, deck: 'gyri' as const } };
    const o3 = recordSession(o2.progress, gyri.config, s2, gyri.records, 3);
    expect(o3.isNewBest).toBe(true);
  });

  it('an empty run never sets a best', () => {
    const st = run(initialState(rushLobes, ORDER), { type: 'skip', index: 0, now: 0 }, { type: 'tick', now: 60_000 });
    const o = recordSession(emptyProgress(), st.config, summary(st), st.records, 1);
    expect(o.isNewBest).toBe(false);
    expect(o.progress.bests['rush:lobes']).toBeUndefined();
  });
});

describe('reading a correction is off the clock', () => {
  it('the 60-second clock stops while a miss is shown, and the run ends 60 s of play later', () => {
    let st = initialState(rushLobes, ORDER);
    st = answer(st, name(st), 0); // starts the run
    st = answer(st, otherName(st), 10_000); // a miss at 10 s
    expect(st.phase).toBe('revealed');
    expect(clockMs(st, 10_000)).toBe(10_000);
    expect(clockMs(st, 10_000 + RUSH.missLockMs)).toBe(10_000); // frozen while the answer is up
    st = run(st, { type: 'advance', index: st.index, now: 10_000 + RUSH.missLockMs });
    expect(st.phase).toBe('answering');
    expect(clockMs(st, 20_000 + RUSH.missLockMs)).toBe(20_000);
    // 60 s of active time is not enough: the run has 1.5 s left.
    st = run(st, { type: 'tick', now: 60_000 });
    expect(st.status).toBe('running');
    st = run(st, { type: 'tick', now: 60_000 + RUSH.missLockMs });
    expect(st.status).toBe('finished');
    expect(clockMs(st, 0)).toBe(RUSH.durationMs);
  });

  it('the answer stays up for at least 1.5 s', () => {
    expect(RUSH.missLockMs).toBeGreaterThanOrEqual(1_500);
  });
});
