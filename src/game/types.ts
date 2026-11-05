import type { DeckId } from '../anatomy/structures';

export type Mode = 'practice' | 'recall';
export type LengthId = 'time60' | 'count10';

export interface Config {
  mode: Mode;
  deck: DeckId;
  length: LengthId;
}

export const LENGTHS: Record<LengthId, { label: string; timeMs?: number; questions?: number }> = {
  time60: { label: '60s', timeMs: 60_000 },
  count10: { label: '10', questions: 10 },
};

export type Outcome = 'correct' | 'skipped' | 'unfinished';

/** One resolved (or cut-off) question. */
export interface QuestionRecord {
  structureId: string;
  outcome: Outcome;
  /** Recall: rejected submissions before resolution. */
  wrong: number;
  /** Recall: "related" answers (functional names etc.) that earned a hint. */
  hints: number;
  /** Recall: what was typed when a misspelling was accepted. */
  spelling?: string;
  /** Active (unpaused) time from the question appearing to its resolution. */
  latencyMs: number;
  /** Practice: characters typed and how many matched the prompt. */
  keystrokes: number;
  correctKeystrokes: number;
  /** Practice: correctly typed prefix length when the question was cut off by the timer. */
  partialChars: number;
}

export type Feedback =
  | { kind: 'wrong'; namedOther: boolean; guess: string; nonce: number }
  | { kind: 'hint'; text: string; guess: string; nonce: number }
  | { kind: 'spelling'; typed: string; correct: string; nonce: number }
  | { kind: 'incomplete'; nonce: number };
