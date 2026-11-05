import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { DECKS } from '../anatomy/structures';
import type { Progress } from '../storage/progress';
import { initialState, lockRemaining, reducer, type State } from './machine';
import { buildOrder } from './order';
import { LENGTHS, type Config } from './types';

/** How long a skipped answer stays on screen before the next question (Enter skips the wait). */
export const REVEAL_MS = 1600;
/** Timed sessions are dealt far more questions than anyone can answer in 60 s. */
const TIMED_ORDER_LENGTH = 240;

function makeOrder(config: Config, progress: Progress): string[] {
  const deck = DECKS[config.deck].structures;
  const n = config.mode === 'rush' ? TIMED_ORDER_LENGTH : (LENGTHS[config.length].questions ?? TIMED_ORDER_LENGTH);
  const seed = (Math.random() * 2 ** 32) >>> 0;
  return buildOrder(deck, progress.stats, n, seed, progress.settings.adaptive);
}

const now = () => performance.now();

/**
 * Wires the pure state machine to the browser: clocks, the reveal timer, auto-pause when
 * the tab is hidden, and a single finish callback per session.
 */
export function useGame(config: Config, progress: Progress, onFinish: (s: State) => void) {
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const [state, dispatch] = useReducer(reducer, undefined, () => initialState(config, makeOrder(config, progress)));
  const [clock, setClock] = useState(now);

  const restart = useCallback((next: Config) => {
    dispatch({ type: 'reset', config: next, order: makeOrder(next, progressRef.current) });
  }, []);

  // Session clock. Only timed sessions can end on a tick, but the display needs a clock in both.
  useEffect(() => {
    if (state.status !== 'running') return;
    const id = window.setInterval(() => {
      const t = now();
      dispatch({ type: 'tick', now: t });
      setClock(t);
    }, 100);
    return () => window.clearInterval(id);
  }, [state.status]);

  // After a skip (or a Rush miss), show the answer briefly, then move on. Rush waits out the
  // exact lockout the reducer enforces, measured in active time.
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    if (state.phase !== 'revealed' || state.status !== 'running') return;
    const index = state.index;
    const delay = state.config.mode === 'rush' ? lockRemaining(stateRef.current, now()) + 15 : REVEAL_MS;
    const id = window.setTimeout(() => dispatch({ type: 'advance', index, now: now() }), delay);
    return () => window.clearTimeout(id);
  }, [state.phase, state.status, state.index, state.config.mode]);

  // Never let the clock run while the page is hidden.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) dispatch({ type: 'pause', now: now() });
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Report each finished session exactly once.
  const reported = useRef<unknown>(null);
  useEffect(() => {
    if (state.status !== 'finished' || reported.current === state.records) return;
    reported.current = state.records;
    onFinishRef.current(state);
  }, [state]);

  return { state, dispatch, restart, clock };
}

export { now as clockNow };
