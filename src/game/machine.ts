import { findStructure, type Structure } from '../anatomy/structures';
import { judge } from './answer';
import { CATALOG } from './catalog';
import { LENGTHS, type Config, type Feedback, type QuestionRecord } from './types';

/**
 * Session state machine.
 *
 *   ready ──first keystroke / skip──▶ running ◀──esc──▶ paused
 *                                        │
 *                     last question / time up
 *                                        ▼
 *                                     finished
 *
 * Inside `running`, each question is either `answering` or `revealed` (Recall only: the
 * answer is shown after a skip until `advance`).
 *
 * Every question-scoped action carries the index of the question it was issued for. The
 * reducer drops actions whose index is stale or whose phase/status does not allow them,
 * which is what makes double Enter, key repeat and late timers harmless.
 *
 * Time is passed in on every action (`now`, a performance.now() value) so the reducer stays
 * pure and testable. Paused time is excluded from every duration.
 */

export type Status = 'ready' | 'running' | 'paused' | 'finished';
export type Phase = 'answering' | 'revealed';

export interface State {
  config: Config;
  status: Status;
  phase: Phase;
  /** Planned structure ids; may grow when a skipped structure is re-queued. */
  order: string[];
  index: number;
  input: string;
  startedAt: number | null;
  pausedAt: number | null;
  pausedTotal: number;
  /** Active ms at which the current question was shown. */
  shownAt: number;
  /** Active ms at which the session ended. */
  endedAt: number | null;
  wrong: number;
  hints: number;
  keystrokes: number;
  correctKeystrokes: number;
  feedback: Feedback | null;
  nonce: number;
  records: QuestionRecord[];
}

export type Action =
  | { type: 'reset'; config: Config; order: string[] }
  | { type: 'input'; value: string; now: number }
  | { type: 'submit'; index: number; now: number }
  | { type: 'skip'; index: number; now: number }
  | { type: 'advance'; index: number; now: number }
  | { type: 'pause'; now: number }
  | { type: 'resume'; now: number }
  | { type: 'tick'; now: number };

/** How many questions later a skipped structure comes back (Recall). */
export const REQUEUE_GAP = 4;

export function initialState(config: Config, order: string[]): State {
  return {
    config,
    status: 'ready',
    phase: 'answering',
    order,
    index: 0,
    input: '',
    startedAt: null,
    pausedAt: null,
    pausedTotal: 0,
    shownAt: 0,
    endedAt: null,
    wrong: 0,
    hints: 0,
    keystrokes: 0,
    correctKeystrokes: 0,
    feedback: null,
    nonce: 0,
    records: [],
  };
}

export function currentStructure(state: State): Structure {
  const id = state.order[state.index];
  const s = id ? findStructure(id) : undefined;
  if (!s) throw new Error(`unknown structure at index ${state.index}: ${id}`);
  return s;
}

/** Active (unpaused) milliseconds since the session started. */
export function activeMs(state: State, now: number): number {
  if (state.endedAt !== null) return state.endedAt;
  if (state.startedAt === null) return 0;
  const reference = state.pausedAt ?? now;
  return Math.max(0, reference - state.startedAt - state.pausedTotal);
}

export function timeLimitMs(state: State): number | null {
  return LENGTHS[state.config.length].timeMs ?? null;
}

export function questionLimit(state: State): number | null {
  return LENGTHS[state.config.length].questions ?? null;
}

function start(state: State, now: number): State {
  return { ...state, status: 'running', startedAt: now, pausedAt: null, pausedTotal: 0, shownAt: 0 };
}

/** Length of the prefix of `typed` that matches `target` (case-insensitive). */
export function correctPrefix(typed: string, target: string): number {
  const a = typed.toLowerCase();
  let i = 0;
  while (i < a.length && i < target.length && a[i] === target[i]) i++;
  return i;
}

function record(state: State, now: number, outcome: QuestionRecord['outcome'], extra: Partial<QuestionRecord> = {}): QuestionRecord {
  const s = currentStructure(state);
  return {
    structureId: s.id,
    outcome,
    wrong: state.wrong,
    hints: state.hints,
    latencyMs: Math.max(0, activeMs(state, now) - state.shownAt),
    keystrokes: state.keystrokes,
    correctKeystrokes: state.correctKeystrokes,
    partialChars: 0,
    ...extra,
  };
}

/** Close the current question and move on, or finish the session. */
function next(state: State, now: number, rec: QuestionRecord, feedback: Feedback | null): State {
  const records = [...state.records, rec];
  const limit = questionLimit(state);
  const nextIndex = state.index + 1;
  const done = (limit !== null && records.length >= limit) || nextIndex >= state.order.length;
  const base: State = {
    ...state,
    records,
    input: '',
    wrong: 0,
    hints: 0,
    keystrokes: 0,
    correctKeystrokes: 0,
    phase: 'answering',
    feedback,
  };
  if (done) return { ...base, status: 'finished', endedAt: activeMs(state, now) };
  return { ...base, index: nextIndex, shownAt: activeMs(state, now) };
}

function finishOnTime(state: State, limitMs: number): State {
  const end = limitMs;
  let records = state.records;
  // A question that was on screen when time ran out is kept only if the player touched it,
  // so its keystrokes still count toward Practice accuracy.
  if (state.phase === 'answering' && (state.keystrokes > 0 || state.wrong > 0 || state.hints > 0)) {
    const s = currentStructure(state);
    records = [
      ...records,
      {
        structureId: s.id,
        outcome: 'unfinished',
        wrong: state.wrong,
        hints: state.hints,
        latencyMs: Math.max(0, end - state.shownAt),
        keystrokes: state.keystrokes,
        correctKeystrokes: state.correctKeystrokes,
        partialChars: state.config.mode === 'practice' ? correctPrefix(state.input, s.name) : 0,
      },
    ];
  }
  return { ...state, records, status: 'finished', endedAt: end, phase: 'answering', feedback: null };
}

function requeue(order: string[], index: number, id: string): string[] {
  const at = Math.min(order.length, index + 1 + REQUEUE_GAP);
  // Skip if the structure is already coming up soon anyway.
  if (order.slice(index + 1, at + 1).includes(id)) return order;
  return [...order.slice(0, at), id, ...order.slice(at)];
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'reset':
      return initialState(action.config, action.order);

    case 'tick': {
      if (state.status !== 'running') return state;
      const limit = timeLimitMs(state);
      if (limit !== null && activeMs(state, action.now) >= limit) return finishOnTime(state, limit);
      return state;
    }

    case 'pause':
      if (state.status !== 'running') return state;
      return { ...state, status: 'paused', pausedAt: action.now };

    case 'resume': {
      if (state.status !== 'paused' || state.pausedAt === null) return state;
      return { ...state, status: 'running', pausedTotal: state.pausedTotal + (action.now - state.pausedAt), pausedAt: null };
    }

    case 'input': {
      if (state.status === 'paused' || state.status === 'finished') return state;
      if (state.phase !== 'answering') return state;
      const s = currentStructure(state);
      const practice = state.config.mode === 'practice';
      // Leading whitespace is never meaningful (and is what a habitual space/enter after
      // finishing a term produces).
      let value = action.value.replace(/^\s+/, '');
      if (practice) value = value.slice(0, s.name.length + 8);
      if (value === state.input) return state;

      let st = state.status === 'ready' ? start(state, action.now) : state;

      if (practice) {
        // Count newly typed characters (anything after the common prefix of old and new).
        let common = 0;
        while (common < st.input.length && common < value.length && st.input[common] === value[common]) common++;
        let typed = 0;
        let good = 0;
        for (let i = common; i < value.length; i++) {
          typed++;
          if (value[i]!.toLowerCase() === s.name[i]) good++;
        }
        st = { ...st, input: value, keystrokes: st.keystrokes + typed, correctKeystrokes: st.correctKeystrokes + good, feedback: null };
        if (value.toLowerCase() === s.name) {
          return next(st, action.now, record(st, action.now, 'correct'), null);
        }
        return st;
      }

      // Keep the last message visible while the player types their next try.
      return { ...st, input: value };
    }

    case 'submit': {
      if (state.status !== 'running' || state.phase !== 'answering' || action.index !== state.index) return state;
      const s = currentStructure(state);
      const nonce = state.nonce + 1;

      if (state.config.mode === 'practice') {
        if (state.input.trim().toLowerCase() === s.name) return next(state, action.now, record(state, action.now, 'correct'), null);
        if (!state.input.trim()) return state;
        return { ...state, nonce, feedback: { kind: 'incomplete', nonce } };
      }

      const verdict = judge(state.input, s, CATALOG);
      switch (verdict.kind) {
        case 'empty':
          return state;
        case 'correct': {
          const rec = record(state, action.now, 'correct', verdict.spelling ? { spelling: verdict.typed } : {});
          const fb: Feedback | null = verdict.spelling ? { kind: 'spelling', typed: verdict.typed, correct: s.name, nonce } : null;
          return next({ ...state, nonce }, action.now, rec, fb);
        }
        // Rejected answers clear the input (retyping is faster than editing) and are echoed
        // back in the feedback line so the player can see what they tried.
        case 'related':
          return { ...state, nonce, input: '', hints: state.hints + 1, feedback: { kind: 'hint', text: verdict.hint, guess: state.input.trim(), nonce } };
        case 'wrong':
          return { ...state, nonce, input: '', wrong: state.wrong + 1, feedback: { kind: 'wrong', namedOther: verdict.namedOther, guess: state.input.trim(), nonce } };
      }
      return state;
    }

    case 'skip': {
      if (action.index !== state.index || state.phase !== 'answering') return state;
      if (state.status !== 'running' && state.status !== 'ready') return state;
      const st = state.status === 'ready' ? start(state, action.now) : state;
      const s = currentStructure(st);
      const rec = record(st, action.now, 'skipped');
      if (st.config.mode === 'practice') return next(st, action.now, rec, null);
      // Recall: show the answer, then come back to this structure a few questions later.
      return {
        ...st,
        phase: 'revealed',
        input: '',
        feedback: null,
        order: requeue(st.order, st.index, s.id),
        // Stash the record; it is committed on advance so the reveal is part of this question.
        records: [...st.records, rec],
      };
    }

    case 'advance': {
      if (state.status !== 'running' || state.phase !== 'revealed' || action.index !== state.index) return state;
      // The skip record was already committed; move on without adding another.
      const records = state.records;
      const limit = questionLimit(state);
      const nextIndex = state.index + 1;
      const base: State = { ...state, phase: 'answering', input: '', wrong: 0, hints: 0, keystrokes: 0, correctKeystrokes: 0, feedback: null };
      if ((limit !== null && records.length >= limit) || nextIndex >= state.order.length) {
        return { ...base, status: 'finished', endedAt: activeMs(state, action.now) };
      }
      return { ...base, index: nextIndex, shownAt: activeMs(state, action.now) };
    }
  }
}
