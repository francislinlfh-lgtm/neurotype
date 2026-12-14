import type { DeckId } from '../anatomy/structures';

export type Mode = 'practice' | 'recall' | 'rush';
export type LengthId = 'time60' | 'count10';

export interface Config {
  mode: Mode;
  deck: DeckId;
  /** Ignored by Rush, which is always 60 seconds. */
  length: LengthId;
  /** Rush only: today's daily challenge instead of a free run. */
  daily?: boolean;
  /**
   * A review of the regions missed in the session just played: these structure ids, untimed,
   * each until it has been answered (or asked three times). Never saved as the player's
   * settings and never sets a personal best.
   */
  review?: readonly string[];
  /** With review: these are the regions due today across all decks, not one session's misses. */
  due?: boolean;
}

export const LENGTHS: Record<LengthId, { label: string; timeMs?: number; questions?: number }> = {
  time60: { label: '60s', timeMs: 60_000 },
  count10: { label: '10', questions: 10 },
};

/** Rush rules. */
export const RUSH = {
  durationMs: 60_000,
  /** Points for a correct answer before the combo multiplier. */
  base: 100,
  /** Points for the first correct answer after a structure was missed in the same run. */
  recoveredBase: 50,
  /** A miss shows the answer for this long; it cannot be skipped. The run's clock stops meanwhile. */
  missLockMs: 1500,
} as const;

/** Combo → multiplier. The 5th straight correct answer is the first worth ×2. */
export function multiplier(combo: number): number {
  if (combo >= 20) return 4;
  if (combo >= 10) return 3;
  if (combo >= 5) return 2;
  return 1;
}

/** Combo counts that get a milestone cue: each new multiplier, then every 10. */
export function isMilestone(combo: number): boolean {
  return combo === 5 || combo === 10 || combo === 20 || (combo > 20 && combo % 10 === 0);
}

/**
 * - correct: identified
 * - skipped: given up (Recall/Practice skip, or Rush skip)
 * - missed: Rush only, named the wrong structure (one answer per region)
 * - unfinished: on screen and touched when time ran out
 */
export type Outcome = 'correct' | 'skipped' | 'missed' | 'unfinished';

/** One resolved (or cut-off) question. */
export interface QuestionRecord {
  structureId: string;
  outcome: Outcome;
  /** Recall: rejected submissions before resolution. Rush: 1 for a miss. */
  wrong: number;
  /** Recall/Rush: "related" answers (functional names etc.) that earned a hint. */
  hints: number;
  /** Recall/Rush: what was typed when a misspelling was accepted. */
  spelling?: string;
  /** Rush: the wrong structure that was named. */
  guess?: string;
  /** Recall/Rush: canonical names of the other structures this one was mistaken for. */
  confused?: string[];
  /** Rush: unrecognised submissions (typing slips), never counted as errors. */
  slips?: number;
  /** Rush: points earned, and the combo after this question. */
  points?: number;
  combo?: number;
  /** Active (unpaused) time from the question appearing to its resolution. */
  latencyMs: number;
  /** Active time from the question appearing to the first character typed (absent when unknown). */
  firstKeyMs?: number;
  /** Practice: characters typed and how many matched the prompt. */
  keystrokes: number;
  correctKeystrokes: number;
  /** Practice: correctly typed prefix length when the question was cut off by the timer. */
  partialChars: number;
}

export type Feedback =
  /** `named`: the structure the guess names, so it can be pointed out on the figure. */
  | { kind: 'wrong'; namedOther: boolean; named?: string; guess: string; nonce: number }
  /** Recall: the first letters of the answer were revealed (see State.letters). */
  | { kind: 'letters'; nonce: number }
  | { kind: 'hint'; text: string; guess: string; nonce: number }
  | { kind: 'spelling'; typed: string; correct: string; nonce: number }
  | { kind: 'incomplete'; nonce: number }
  /** Rush: input kept so the slip can be fixed; no penalty. */
  | { kind: 'unrecognised'; nonce: number }
  /** Rush: a miss or a skip; the answer is being shown. */
  | { kind: 'miss'; guess: string; nonce: number };
