import { describe, expect, it } from 'vitest';
import { DECKS, findStructure } from '../anatomy/structures';
import { bestKey, emptyProgress, recordSession, withDaily, type DailyEntry } from '../storage/progress';
import { dailySeed, dayKey, dayNumber, isDaily, msUntilNextDay, shareText, shareUrl } from './daily';
import { activeMs, currentStructure, initialState, reducer, type Action, type State } from './machine';
import type { StatsMap } from './order';
import { summarize, type RushSummary } from './scoring';
import type { Config } from './types';
import { deal } from './useGame';

const daily: Config = { mode: 'rush', deck: 'lobes', length: 'time60', daily: true };
const free: Config = { ...daily, daily: false };
const NOV6 = new Date(2026, 10, 6, 9, 30);
const NOV7 = new Date(2026, 10, 7, 9, 30);

const run = (st: State, ...actions: Action[]) => actions.reduce(reducer, st);
const answer = (st: State, text: string, now: number) => run(st, { type: 'input', value: text, now }, { type: 'submit', index: st.index, now });

/** A full daily run: `pattern` is a string of c (correct), m (wrong structure) and s (skip). */
function play(pattern: string, today = NOV6): State {
  const d = deal(daily, emptyProgress(), today);
  let st = initialState(daily, d.order, d.day);
  let t = 0;
  for (const p of pattern) {
    const target = currentStructure(st);
    const other = DECKS.lobes.structures.find((s) => s.id !== target.id)!;
    if (p === 's') st = run(st, { type: 'skip', index: st.index, now: t });
    else st = answer(st, p === 'c' ? target.name : other.name, t);
    t += 2_000; // longer than the miss lockout
    if (st.phase === 'revealed') st = run(st, { type: 'advance', index: st.index, now: t });
  }
  // Time spent reading corrections is off the clock, so run it well past 60 s of active time.
  return run(st, { type: 'tick', now: t + 60_000 });
}
const summary = (st: State) => summarize(st.config, st.records, st.endedAt ?? activeMs(st, 0), { maxCombo: st.maxCombo }) as RushSummary;

describe('daily calendar', () => {
  it('keys a challenge by the local calendar date', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 10, 6, 0, 0))).toBe('2026-11-06');
  });

  it('numbers days from the first daily, unaffected by DST', () => {
    expect(dayNumber('2026-11-06')).toBe(1);
    expect(dayNumber('2026-11-07')).toBe(2);
    expect(dayNumber('2027-03-29')).toBe(144); // after the spring DST change in most zones
    expect(dayNumber('2027-11-06')).toBe(366);
  });

  it('counts down to local midnight', () => {
    expect(msUntilNextDay(new Date(2026, 10, 6, 23, 0, 0))).toBe(3_600_000);
  });

  it('only applies to rush', () => {
    expect(isDaily(daily)).toBe(true);
    expect(isDaily(free)).toBe(false);
    expect(isDaily({ ...daily, mode: 'recall' })).toBe(false);
  });
});

describe('daily deal', () => {
  const struggling: StatsMap = Object.fromEntries(
    DECKS.lobes.structures.map((s, i) => [`${s.name}@${s.view}`, { seen: 10, firstTry: i % 2 ? 0 : 10, correct: 5, skipped: 5, wrong: 9, correctMs: 0, lastSeen: 0 }]),
  );

  it('is the same for every player, whatever their history or settings', () => {
    const a = deal(daily, emptyProgress(), NOV6);
    const b = deal(daily, { stats: struggling, settings: { ...emptyProgress().settings, adaptive: true } }, NOV6);
    const c = deal(daily, { stats: struggling, settings: { ...emptyProgress().settings, adaptive: false } }, new Date(2026, 10, 6, 23, 59));
    expect(a.day).toBe('2026-11-06');
    expect(b.order).toEqual(a.order);
    expect(c.order).toEqual(a.order);
  });

  it('changes with the day and the deck', () => {
    const a = deal(daily, emptyProgress(), NOV6).order;
    expect(deal(daily, emptyProgress(), NOV7).order).not.toEqual(a);
    expect(deal({ ...daily, deck: 'gyri' }, emptyProgress(), NOV6).order).not.toEqual(a);
    expect(dailySeed('2026-11-06', 'lobes')).not.toBe(dailySeed('2026-11-06', 'gyri'));
  });

  it('deals every structure in the deck and never the same one twice in a row', () => {
    for (const deck of Object.keys(DECKS) as (keyof typeof DECKS)[]) {
      const { order } = deal({ ...daily, deck }, emptyProgress(), NOV6);
      expect(new Set(order)).toEqual(new Set(DECKS[deck].structures.map((s) => s.id)));
      for (let i = 1; i < order.length; i++) expect(order[i]).not.toBe(order[i - 1]);
    }
  });

  it('leaves free runs random and unmarked', () => {
    const a = deal(free, emptyProgress(), NOV6);
    expect(a.day).toBeNull();
    expect(deal(free, emptyProgress(), NOV6).order).not.toEqual(a.order);
  });

  it('carries the day through the state machine', () => {
    const d = deal(daily, emptyProgress(), NOV6);
    expect(initialState(daily, d.order, d.day).day).toBe('2026-11-06');
    expect(initialState(free, d.order).day).toBeNull();
    const st = run(initialState(free, d.order), { type: 'reset', config: daily, order: d.order, day: d.day });
    expect(st.day).toBe('2026-11-06');
  });
});

describe('share text', () => {
  it('reports the run without naming any structure', () => {
    const s = summary(play('cccmcsccc'));
    const text = shareText({ day: '2026-11-06', deck: 'lobes', summary: s, complete: true, url: null });
    const lines = text.split('\n');
    expect(lines[0]).toBe('neurotype daily #1 · lobes');
    expect(lines[1]).toBe(`${s.score.toLocaleString('en-US')} · 7 identified · 78% · max combo 3`);
    expect(lines[2]).toBe('🟩🟩🟩🟥🟩⬜🟩🟩🟩');
    expect(lines).toHaveLength(3);
    for (const st of Object.values(DECKS).flatMap((d) => d.structures)) expect(text.toLowerCase()).not.toContain(st.name);
  });

  it('wraps the trail at ten marks and flags runs left early', () => {
    const s = summary(play('c'.repeat(23)));
    const lines = shareText({ day: '2026-11-08', deck: 'lobes', summary: s, complete: false, url: 'https://neurotype.example/' }).split('\n');
    expect(lines[0]).toBe('neurotype daily #3 · lobes · ended early');
    expect(lines.slice(2, 5).map((l) => [...l].length)).toEqual([10, 10, 3]);
    expect(lines[5]).toBe('https://neurotype.example/');
  });

  it('only links to a public address', () => {
    const at = (href: string) => {
      const u = new URL(href);
      return shareUrl({ protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname });
    };
    expect(at('http://localhost:5173/')).toBeNull();
    expect(at('http://127.0.0.1:5179/')).toBeNull();
    expect(at('http://app.localhost/')).toBeNull();
    expect(at('file:///C:/neurotype/index.html')).toBeNull();
    expect(at('https://neurotype.example/')).toBe('https://neurotype.example/');
    expect(at('https://example.github.io/neurotype/index.html')).toBe('https://example.github.io/neurotype/');
  });
});

describe('daily progress', () => {
  it('keeps daily bests apart from free rush bests', () => {
    expect(bestKey(daily)).toBe('daily:lobes');
    expect(bestKey(free)).toBe('rush:lobes');
    expect(bestKey({ mode: 'rush', deck: 'lobes', length: 'time60' })).toBe('rush:lobes');
    const st = play('ccccc');
    const out = recordSession(emptyProgress(), daily, summary(st), st.records, 1);
    expect(out.isNewBest).toBe(true);
    expect(out.progress.bests['daily:lobes']?.value).toBe(summary(st).score);
    expect(out.progress.bests['rush:lobes']).toBeUndefined();
  });

  it('keeps only the most recent days of attempts', () => {
    const s = summary(play('c'));
    let p = emptyProgress();
    for (let d = 1; d <= 9; d++) {
      for (const deck of ['lobes', 'gyri'] as const) {
        const e: DailyEntry = { day: `2026-12-0${d}`, deck, at: d, complete: true, summary: s, comparison: null };
        p = withDaily(p, e);
      }
    }
    const keys = Object.keys(p.daily).sort();
    expect(keys).toHaveLength(15);
    expect(keys[0]).toBe('2026-12-02:lobes');
    expect(keys.at(-1)).toBe('2026-12-09:lobes');
  });

  it('records misses and skips the same way free rush does', () => {
    const st = play('cmcs');
    const s = summary(st);
    expect([s.identified, s.missed, s.skipped]).toEqual([2, 1, 1]);
    expect(findStructure(st.records[1]!.structureId)).toBeDefined();
  });
});
