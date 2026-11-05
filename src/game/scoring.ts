import { findStructure } from '../anatomy/structures';
import type { Config, QuestionRecord } from './types';

export interface RegionResult {
  structureId: string;
  name: string;
  asked: number;
  correct: number;
  firstTry: number;
  skipped: number;
  wrong: number;
  /** Mean latency of correct answers (Recall) or completed terms (Practice), ms. */
  meanMs: number | null;
  /** Practice: character accuracy for this term. */
  charAccuracy: number | null;
  spelling: string[];
}

export interface PracticeSummary {
  mode: 'practice';
  /** Words per minute: (completed characters + one separator per term) / 5 / active minutes. */
  wpm: number;
  /** Correct keystrokes / all keystrokes. */
  accuracy: number;
  completed: number;
  skipped: number;
  durationMs: number;
  regions: RegionResult[];
}

export interface RecallSummary {
  mode: 'recall';
  /** Correct answers / (all submitted answers + skips). Hints and accepted misspellings are not errors. */
  accuracy: number;
  identified: number;
  /** Questions resolved (identified or skipped). */
  resolved: number;
  firstTry: number;
  /** Every submission that was judged, plus skips. */
  attempts: number;
  meanCorrectMs: number | null;
  durationMs: number;
  regions: RegionResult[];
}

export type Summary = PracticeSummary | RecallSummary;

function mean(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

function regions(records: QuestionRecord[]): RegionResult[] {
  const by = new Map<string, QuestionRecord[]>();
  for (const r of records) by.set(r.structureId, [...(by.get(r.structureId) ?? []), r]);
  return [...by.entries()].map(([id, rs]) => {
    const correct = rs.filter((r) => r.outcome === 'correct');
    const keys = rs.reduce((a, r) => a + r.keystrokes, 0);
    const good = rs.reduce((a, r) => a + r.correctKeystrokes, 0);
    return {
      structureId: id,
      name: findStructure(id)?.name ?? id,
      asked: rs.length,
      correct: correct.length,
      firstTry: correct.filter((r) => r.wrong === 0 && r.hints === 0).length,
      skipped: rs.filter((r) => r.outcome === 'skipped').length,
      wrong: rs.reduce((a, r) => a + r.wrong, 0),
      meanMs: mean(correct.map((r) => r.latencyMs)),
      charAccuracy: keys ? good / keys : null,
      spelling: rs.flatMap((r) => (r.spelling ? [r.spelling] : [])),
    };
  });
}

export function summarize(config: Config, records: QuestionRecord[], durationMs: number): Summary {
  if (config.mode === 'practice') {
    const completed = records.filter((r) => r.outcome === 'correct');
    const chars =
      completed.reduce((a, r) => a + (findStructure(r.structureId)?.name.length ?? 0) + 1, 0) +
      records.reduce((a, r) => a + (r.outcome === 'unfinished' ? r.partialChars : 0), 0);
    const keys = records.reduce((a, r) => a + r.keystrokes, 0);
    const good = records.reduce((a, r) => a + r.correctKeystrokes, 0);
    const minutes = durationMs / 60_000;
    return {
      mode: 'practice',
      wpm: minutes > 0 ? chars / 5 / minutes : 0,
      accuracy: keys ? good / keys : 0,
      completed: completed.length,
      skipped: records.filter((r) => r.outcome === 'skipped').length,
      durationMs,
      regions: regions(records),
    };
  }

  const correct = records.filter((r) => r.outcome === 'correct');
  const skipped = records.filter((r) => r.outcome === 'skipped').length;
  const wrong = records.reduce((a, r) => a + r.wrong, 0);
  const attempts = correct.length + wrong + skipped;
  return {
    mode: 'recall',
    accuracy: attempts ? correct.length / attempts : 0,
    identified: correct.length,
    resolved: correct.length + skipped,
    firstTry: correct.filter((r) => r.wrong === 0 && r.hints === 0).length,
    attempts,
    meanCorrectMs: mean(correct.map((r) => r.latencyMs)),
    durationMs,
    regions: regions(records),
  };
}

/** Regions that went well vs. ones to revisit, for the results screen. */
export function splitRegions(summary: Summary): { strong: RegionResult[]; weak: RegionResult[] } {
  const strong: RegionResult[] = [];
  const weak: RegionResult[] = [];
  for (const r of summary.regions) {
    const isWeak =
      summary.mode === 'recall'
        ? r.skipped > 0 || r.wrong > 0 || r.correct < r.asked
        : (r.charAccuracy !== null && r.charAccuracy < 0.9) || r.skipped > 0 || r.correct < r.asked;
    (isWeak ? weak : strong).push(r);
  }
  return { strong, weak };
}

/** Comparable single score for personal bests. Higher is better. */
export function bestScore(config: Config, s: Summary): { value: number; label: string } {
  if (s.mode === 'practice') return { value: Math.round(s.wpm), label: `${Math.round(s.wpm)} wpm` };
  if (config.length === 'time60') return { value: s.identified * 1000 + Math.round(s.accuracy * 999), label: `${s.identified} identified` };
  // Ten questions: accuracy first, then speed.
  const speed = s.meanCorrectMs === null ? 0 : Math.max(0, 999 - Math.round(s.meanCorrectMs / 100));
  return { value: Math.round(s.accuracy * 1000) * 1000 + speed, label: `${Math.round(s.accuracy * 100)}%` };
}
