import { findStructure, type Structure } from '../anatomy/structures';
import { judge } from './answer';
import { CATALOG } from './catalog';
import { isMilestone, LENGTHS, multiplier, RUSH, type Config, type Feedback, type QuestionRecord } from './types';

/**
 * Session state machine.
 *
 *   ready ──first keystroke / skip──▶ running ◀──esc──▶ paused
 *                                        │
 *                     last question / time up
 *                                        ▼
 *                                     finished
 *
 * Inside `running`, each question is either `answering` or `revealed` (the answer is on
 * screen after a Recall skip, or after a Rush miss or skip, until `advance`).
 *
 * Every question-scoped action carries the index of the question it was issued for. The
 * reducer drops actions whose index is stale or whose phase/status does not allow them,
 * which is what makes double Enter, key repeat and late timers harmless.
 *
 * Time is passed in on every action (`now`, a performance.now() value) so the reducer stays
 * pure and testable. Paused time is excluded from every duration.
 *
 * Rush rules (see RUSH in types.ts):
 * - one answer per region: naming the wrong structure is a miss, the combo resets, the
 *   answer is shown for a fixed lockout, and the region comes back later for half points
 * - text that names no structure at all is a typing slip: no penalty, fix it and resubmit
 * - pausing swaps the region on screen for a new one and resets the combo, so a pause can
 *   never buy thinking time
 */

export type Status = 'ready' | 'running' | 'paused' | 'finished';
export type Phase = 'answering' | 'revealed';

export interface State {
  config: Config;
  status: Status;
  phase: Phase;
  /** Planned structure ids; may grow when a skipped or missed structure is re-queued. */
  order: string[];
  index: number;
  input: string;
  startedAt: number | null;
  pausedAt: number | null;
  pausedTotal: number;
  /** Active ms at which the current question was shown. */
  shownAt: number;
  /** Active ms at which the current answer was revealed. */
  revealedAt: number;
  /** Active ms at which the session ended. */
  endedAt: number | null;
  /** Rush: active ms spent showing answers after misses, which the run's 60-second clock doesn't count. */
  frozenTotal: number;
  wrong: number;
  hints: number;
  slips: number;
  keystrokes: number;
  correctKeystrokes: number;
  /** Recall: how many leading letters of the answer have been revealed as a hint. */
  letters: number;
  /** Recall/Rush: canonical names of other structures named for this question. */
  confused: string[];
  /**
   * Active ms from the question appearing to the first character typed: recognition time,
   * without the typing (which on a phone can swamp it). Null until then, and for a session's
   * first question, whose clock only starts with that keystroke.
   */
  firstKeyMs: number | null;
  feedback: Feedback | null;
  nonce: number;
  records: QuestionRecord[];
  // Rush
  score: number;
  combo: number;
  maxCombo: number;
  /** Structures missed or skipped earlier in this run; worth less when recovered. */
  missedIds: string[];
  /** Last scoring event, for the score tick and the answer "ghost". */
  gain: { points: number; name: string; nonce: number } | null;
  milestone: { combo: number; nonce: number } | null;
  comboLost: { combo: number; nonce: number } | null;
  /** Daily challenge: the calendar day this order was dealt for. Null for every other session. */
  day: string | null;
}

export type Action =
  | { type: 'reset'; config: Config; order: string[]; day?: string | null }
  | { type: 'input'; value: string; now: number }
  | { type: 'submit'; index: number; now: number }
  | { type: 'skip'; index: number; now: number }
  | { type: 'hint'; index: number; now: number }
  | { type: 'advance'; index: number; now: number }
  | { type: 'pause'; now: number }
  | { type: 'resume'; now: number }
  | { type: 'tick'; now: number };

/** How many questions later a skipped (or, in Rush, missed) structure comes back. */
export const REQUEUE_GAP = 4;
/** A review session asks each structure at most this many times. */
export const REVIEW_MAX_ASKS = 3;

/** Recall hints reveal at most this many leading letters: half the name, rounded up. */
export function maxLetters(name: string): number {
  return Math.ceil(name.replace(/[^a-z0-9]/gi, '').length / 2);
}

/**
 * The answer with its first `letters` letters shown and the rest blanked, word lengths kept:
 * "pu_____", "ca______ ________".
 */
export function letterPattern(name: string, letters: number): string {
  let shown = 0;
  return [...name]
    .map((ch) => {
      if (!/[a-z0-9]/i.test(ch)) return ch;
      shown++;
      return shown <= letters ? ch : '_';
    })
    .join('');
}

export function initialState(config: Config, order: string[], day: string | null = null): State {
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
    revealedAt: 0,
    endedAt: null,
    frozenTotal: 0,
    wrong: 0,
    hints: 0,
    slips: 0,
    keystrokes: 0,
    correctKeystrokes: 0,
    letters: 0,
    confused: [],
    firstKeyMs: null,
    feedback: null,
    nonce: 0,
    records: [],
    score: 0,
    combo: 0,
    maxCombo: 0,
    missedIds: [],
    gain: null,
    milestone: null,
    comboLost: null,
    day,
  };
}

export function currentStructure(state: State): Structure {
  const id = state.order[state.index];
  const s = id ? findStructure(id) : undefined;
  if (!s) throw new Error(`unknown structure at index ${state.index}: ${id}`);
  return s;
}

/** The structure on screen was missed, or needed help, earlier in this session. */
export function isRetry(state: State): boolean {
  const id = state.order[state.index];
  return state.records.some((r) => r.structureId === id && (r.outcome !== 'correct' || r.wrong > 0 || r.hints > 0));
}

/** Review sessions: how many of the structures under review have been answered. */
export function reviewProgress(state: State): { done: number; total: number } | null {
  const ids = state.config.review;
  if (!ids) return null;
  const done = new Set(state.records.filter((r) => r.outcome === 'correct').map((r) => r.structureId));
  return { done: ids.filter((id) => done.has(id)).length, total: ids.length };
}

/** Active (unpaused) milliseconds since the session started. */
export function activeMs(state: State, now: number): number {
  if (state.endedAt !== null) return state.endedAt;
  if (state.startedAt === null) return 0;
  const reference = state.pausedAt ?? now;
  return Math.max(0, reference - state.startedAt - state.pausedTotal);
}

/**
 * The session clock: active time, minus (in Rush) the time spent reading answers after misses.
 * Reading a correction should never cost the player run time. Equal to activeMs elsewhere.
 */
export function clockMs(state: State, now: number): number {
  const reading = state.config.mode === 'rush' && state.phase === 'revealed' && state.endedAt === null ? activeMs(state, now) - state.revealedAt : 0;
  return Math.max(0, activeMs(state, now) - state.frozenTotal - reading);
}

export function timeLimitMs(state: State): number | null {
  if (state.config.mode === 'rush') return RUSH.durationMs;
  return LENGTHS[state.config.length].timeMs ?? null;
}

export function questionLimit(state: State): number | null {
  // A review runs until its (short) order is used up.
  if (state.config.mode === 'rush' || state.config.review) return null;
  return LENGTHS[state.config.length].questions ?? null;
}

/** Active ms left in the Rush miss lockout (0 when the answer can be dismissed). */
export function lockRemaining(state: State, now: number): number {
  if (state.config.mode !== 'rush' || state.phase !== 'revealed') return 0;
  return Math.max(0, RUSH.missLockMs - (activeMs(state, now) - state.revealedAt));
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
    ...(state.confused.length ? { confused: state.confused } : {}),
    ...(state.firstKeyMs !== null ? { firstKeyMs: state.firstKeyMs } : {}),
    ...extra,
  };
}

const freshQuestion = { input: '', wrong: 0, hints: 0, slips: 0, keystrokes: 0, correctKeystrokes: 0, letters: 0, confused: [] as string[], firstKeyMs: null, phase: 'answering' as const };

/** Move to the next question, or finish if the session is complete. */
function moveOn(state: State, now: number, feedback: Feedback | null): State {
  const limit = questionLimit(state);
  const nextIndex = state.index + 1;
  const base: State = { ...state, ...freshQuestion, feedback };
  if ((limit !== null && state.records.length >= limit) || nextIndex >= state.order.length) {
    return { ...base, status: 'finished', endedAt: activeMs(state, now) };
  }
  return { ...base, index: nextIndex, shownAt: activeMs(state, now) };
}

/** Close the current question with a record and move on. */
function next(state: State, now: number, rec: QuestionRecord, feedback: Feedback | null): State {
  return moveOn({ ...state, records: [...state.records, rec] }, now, feedback);
}

function finishOnTime(state: State, limitMs: number): State {
  // limitMs is on the session clock; endedAt (like every other time here) is active time.
  const end = limitMs + state.frozenTotal;
  let records = state.records;
  // A question that was on screen when time ran out is kept only if the player touched it,
  // so its keystrokes still count toward Practice accuracy. It is never an error.
  if (state.phase === 'answering' && (state.keystrokes > 0 || state.wrong > 0 || state.hints > 0 || state.slips > 0 || state.letters > 0)) {
    const s = currentStructure(state);
    records = [
      ...records,
      {
        structureId: s.id,
        outcome: 'unfinished',
        wrong: state.wrong,
        hints: state.hints,
        slips: state.slips,
        latencyMs: Math.max(0, end - state.shownAt),
        keystrokes: state.keystrokes,
        correctKeystrokes: state.correctKeystrokes,
        partialChars: state.config.mode === 'practice' ? correctPrefix(state.input, s.name) : 0,
        ...(state.confused.length ? { confused: state.confused } : {}),
      },
    ];
  }
  return { ...state, records, status: 'finished', endedAt: end, phase: 'answering', feedback: null };
}

function requeue(order: string[], index: number, id: string, review = false): string[] {
  // A review is short: come back sooner, and give up on a structure after a few tries.
  if (review) {
    if (order.filter((x) => x === id).length >= REVIEW_MAX_ASKS) return order;
    const at = Math.min(order.length, index + 1 + Math.min(REQUEUE_GAP, Math.max(1, order.length - index - 1)));
    if (order.slice(index + 1, at).includes(id)) return order;
    return [...order.slice(0, at), id, ...order.slice(at)];
  }
  const at = Math.min(order.length, index + 1 + REQUEUE_GAP);
  // Skip if the structure is already coming up soon anyway.
  if (order.slice(index + 1, at + 1).includes(id)) return order;
  return [...order.slice(0, at), id, ...order.slice(at)];
}

// ── Rush ───────────────────────────────────────────────────────────────────────────────

function rushCorrect(state: State, now: number, s: Structure, nonce: number, spelling: string | null): State {
  const recovered = state.missedIds.includes(s.id);
  const combo = state.combo + 1;
  const points = (recovered ? RUSH.recoveredBase : RUSH.base) * multiplier(combo);
  const rec = record(state, now, 'correct', { points, combo, slips: state.slips, ...(spelling ? { spelling } : {}) });
  const st: State = {
    ...state,
    nonce,
    // Only the first comeback is discounted; after that the region is worth full points again.
    missedIds: recovered ? state.missedIds.filter((id) => id !== s.id) : state.missedIds,
    score: state.score + points,
    combo,
    maxCombo: Math.max(state.maxCombo, combo),
    gain: { points, name: s.name, nonce },
    milestone: isMilestone(combo) ? { combo, nonce } : state.milestone,
  };
  const fb: Feedback | null = spelling ? { kind: 'spelling', typed: spelling, correct: s.name, nonce } : null;
  return next(st, now, rec, fb);
}

/** A miss (wrong structure named) or a skip: combo resets and the answer is shown. */
function rushMiss(state: State, now: number, outcome: 'missed' | 'skipped', guess: string, nonce: number, named?: string): State {
  const s = currentStructure(state);
  const rec = record(state, now, outcome, {
    wrong: outcome === 'missed' ? 1 : 0,
    points: 0,
    combo: 0,
    slips: state.slips,
    ...(guess ? { guess } : {}),
    ...(named ? { confused: [named] } : {}),
  });
  return {
    ...state,
    nonce,
    phase: 'revealed',
    revealedAt: activeMs(state, now),
    input: '',
    feedback: { kind: 'miss', guess, nonce },
    combo: 0,
    comboLost: state.combo > 0 ? { combo: state.combo, nonce } : state.comboLost,
    missedIds: state.missedIds.includes(s.id) ? state.missedIds : [...state.missedIds, s.id],
    order: requeue(state.order, state.index, s.id),
    records: [...state.records, rec],
  };
}

/** Rush resume: the region seen before pausing is swapped out and the combo resets. */
function rushResume(state: State, now: number): State {
  if (state.phase !== 'answering') return state;
  const s = currentStructure(state);
  let order = requeue(state.order, state.index, s.id);
  if (state.index + 1 >= order.length) order = [...order, s.id];
  const nonce = state.nonce + 1;
  return {
    ...state,
    ...freshQuestion,
    order,
    index: state.index + 1,
    shownAt: activeMs(state, now),
    feedback: null,
    nonce,
    combo: 0,
    comboLost: state.combo > 0 ? { combo: state.combo, nonce } : state.comboLost,
  };
}

// ── Reducer ────────────────────────────────────────────────────────────────────────────

export function reducer(state: State, action: Action): State {
  const rush = state.config.mode === 'rush';
  switch (action.type) {
    case 'reset':
      return initialState(action.config, action.order, action.day ?? null);

    case 'tick': {
      if (state.status !== 'running') return state;
      const limit = timeLimitMs(state);
      if (limit !== null && clockMs(state, action.now) >= limit) return finishOnTime(state, limit);
      return state;
    }

    case 'pause':
      if (state.status !== 'running') return state;
      return { ...state, status: 'paused', pausedAt: action.now };

    case 'resume': {
      if (state.status !== 'paused' || state.pausedAt === null) return state;
      const resumed: State = { ...state, status: 'running', pausedTotal: state.pausedTotal + (action.now - state.pausedAt), pausedAt: null };
      return rush ? rushResume(resumed, action.now) : resumed;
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
      if (state.status !== 'ready' && st.firstKeyMs === null && value.length > 0) {
        st = { ...st, firstKeyMs: Math.max(0, activeMs(st, action.now) - st.shownAt) };
      }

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
      const guess = state.input.trim();

      if (rush) {
        switch (verdict.kind) {
          case 'empty':
            return state;
          case 'correct':
            return rushCorrect(state, action.now, s, nonce, verdict.spelling ? verdict.typed : null);
          case 'related':
            return { ...state, nonce, input: '', hints: state.hints + 1, feedback: { kind: 'hint', text: verdict.hint, guess, nonce } };
          case 'wrong':
            if (verdict.namedOther) return rushMiss(state, action.now, 'missed', guess, nonce, verdict.named);
            // Not a structure at all: a typing slip. Keep the text so it can be fixed.
            return { ...state, nonce, slips: state.slips + 1, feedback: { kind: 'unrecognised', nonce } };
        }
      }

      switch (verdict.kind) {
        case 'empty':
          return state;
        case 'correct': {
          const rec = record(state, action.now, 'correct', verdict.spelling ? { spelling: verdict.typed } : {});
          const fb: Feedback | null = verdict.spelling ? { kind: 'spelling', typed: verdict.typed, correct: s.name, nonce } : null;
          // Got there only after a wrong name or a letter hint: ask again a few questions
          // later, to check it sticks without help.
          const order = state.wrong > 0 || state.letters > 0 ? requeue(state.order, state.index, s.id, !!state.config.review) : state.order;
          return next({ ...state, nonce, order }, action.now, rec, fb);
        }
        // Rejected answers clear the input (retyping is faster than editing) and are echoed
        // back in the feedback line so the player can see what they tried.
        case 'related':
          return { ...state, nonce, input: '', hints: state.hints + 1, feedback: { kind: 'hint', text: verdict.hint, guess, nonce } };
        case 'wrong': {
          const { named } = verdict;
          const confused = named && !state.confused.includes(named) ? [...state.confused, named] : state.confused;
          return {
            ...state,
            nonce,
            input: '',
            wrong: state.wrong + 1,
            confused,
            feedback: { kind: 'wrong', namedOther: verdict.namedOther, guess, nonce, ...(named ? { named } : {}) },
          };
        }
      }
      return state;
    }

    case 'skip': {
      if (action.index !== state.index || state.phase !== 'answering') return state;
      if (state.status !== 'running' && state.status !== 'ready') return state;
      const st = state.status === 'ready' ? start(state, action.now) : state;
      if (rush) return rushMiss(st, action.now, 'skipped', '', st.nonce + 1);
      const s = currentStructure(st);
      const rec = record(st, action.now, 'skipped');
      if (st.config.mode === 'practice') return next(st, action.now, rec, null);
      // Recall: show the answer, then come back to this structure a few questions later.
      return {
        ...st,
        phase: 'revealed',
        revealedAt: activeMs(st, action.now),
        input: '',
        feedback: null,
        order: requeue(st.order, st.index, s.id, !!st.config.review),
        // The record is committed now; `advance` only moves on.
        records: [...st.records, rec],
      };
    }

    case 'hint': {
      // Recall only: a step between copying the name (Practice) and recalling it unaided.
      if (state.config.mode !== 'recall' || action.index !== state.index || state.phase !== 'answering') return state;
      if (state.status !== 'running' && state.status !== 'ready') return state;
      if (state.letters >= maxLetters(currentStructure(state).name)) return state;
      const st = state.status === 'ready' ? start(state, action.now) : state;
      const nonce = st.nonce + 1;
      // The first letter costs the first-try credit, like any other help.
      return { ...st, nonce, letters: st.letters + 1, hints: st.letters === 0 ? st.hints + 1 : st.hints, feedback: { kind: 'letters', nonce } };
    }

    case 'advance': {
      if (state.status !== 'running' || state.phase !== 'revealed' || action.index !== state.index) return state;
      // In Rush the answer stays up for the full lockout, with the run's clock stopped: a miss
      // costs the combo and the points, never the time to read the correction.
      if (lockRemaining(state, action.now) > 0) return state;
      // The run's clock was stopped while the answer was up.
      const frozen = rush ? state.frozenTotal + Math.max(0, activeMs(state, action.now) - state.revealedAt) : state.frozenTotal;
      return moveOn({ ...state, frozenTotal: frozen }, action.now, null);
    }
  }
}
