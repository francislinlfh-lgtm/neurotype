import { findStructure } from '../anatomy/structures';
import { isMilestone, type Config, type QuestionRecord } from './types';

export interface RegionResult {
  structureId: string;
  name: string;
  asked: number;
  correct: number;
  firstTry: number;
  skipped: number;
  /** Rush: times the wrong structure was named. */
  missed: number;
  wrong: number;
  /** Mean latency of correct answers (Recall/Rush) or completed terms (Practice), ms. */
  meanMs: number | null;
  /** Practice: character accuracy for this term. */
  charAccuracy: number | null;
  spelling: string[];
  /** Rush: the wrong names given for this structure. */
  guesses: string[];
  /** Other structures this one was mistaken for (canonical names, most recent first, no repeats). */
  confused: string[];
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

export type TrailMark = 'hit' | 'miss' | 'skip';

export interface RushSummary {
  mode: 'rush';
  /** Sum of points; every point comes from a correct identification. */
  score: number;
  identified: number;
  missed: number;
  skipped: number;
  /** Correct / (correct + missed + skipped). Typing slips and hints are not errors. */
  accuracy: number;
  maxCombo: number;
  /** Correct answers given for a structure already missed in this run (half points). */
  recovered: number;
  /** Unrecognised submissions: typing slips, reported separately from knowledge. */
  slips: number;
  meanCorrectMs: number | null;
  durationMs: number;
  /** The run in order, for the results trail. Milestone hits are flagged. */
  trail: { mark: TrailMark; milestone: boolean }[];
  regions: RegionResult[];
}

export type Summary = PracticeSummary | RecallSummary | RushSummary;

/** One mark per resolved Rush question, in order. */
export function rushTrail(records: readonly QuestionRecord[]): RushSummary['trail'] {
  return records
    .filter((r) => r.outcome !== 'unfinished')
    .map((r) => ({
      mark: r.outcome === 'correct' ? 'hit' : r.outcome === 'missed' ? 'miss' : 'skip',
      milestone: r.outcome === 'correct' && isMilestone(r.combo ?? 0),
    }));
}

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
      missed: rs.filter((r) => r.outcome === 'missed').length,
      wrong: rs.reduce((a, r) => a + r.wrong, 0),
      meanMs: mean(correct.map((r) => r.latencyMs)),
      charAccuracy: keys ? good / keys : null,
      spelling: rs.flatMap((r) => (r.spelling ? [r.spelling] : [])),
      guesses: rs.flatMap((r) => (r.guess ? [r.guess] : [])),
      confused: [...new Set(rs.flatMap((r) => r.confused ?? []).reverse())],
    };
  });
}

export function summarize(config: Config, records: QuestionRecord[], durationMs: number, run?: { maxCombo: number }): Summary {
  if (config.mode === 'rush') {
    const resolved = records.filter((r) => r.outcome !== 'unfinished');
    const correct = resolved.filter((r) => r.outcome === 'correct');
    const missed = resolved.filter((r) => r.outcome === 'missed').length;
    const skipped = resolved.filter((r) => r.outcome === 'skipped').length;
    const seenMiss = new Set<string>();
    let recovered = 0;
    for (const r of resolved) {
      if (r.outcome !== 'correct') seenMiss.add(r.structureId);
      else if (seenMiss.delete(r.structureId)) recovered++;
    }
    const denom = correct.length + missed + skipped;
    return {
      mode: 'rush',
      score: resolved.reduce((a, r) => a + (r.points ?? 0), 0),
      identified: correct.length,
      missed,
      skipped,
      accuracy: denom ? correct.length / denom : 0,
      maxCombo: run?.maxCombo ?? Math.max(0, ...resolved.map((r) => r.combo ?? 0)),
      recovered,
      slips: records.reduce((a, r) => a + (r.slips ?? 0), 0),
      meanCorrectMs: mean(correct.map((r) => r.latencyMs)),
      durationMs,
      trail: rushTrail(resolved),
      regions: regions(resolved),
    };
  }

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
      summary.mode === 'practice'
        ? (r.charAccuracy !== null && r.charAccuracy < 0.9) || r.skipped > 0 || r.correct < r.asked
        : r.skipped > 0 || r.wrong > 0 || r.correct < r.asked;
    (isWeak ? weak : strong).push(r);
  }
  return { strong, weak };
}

/** Comparable single score for personal bests. Higher is better. */
export function bestScore(config: Config, s: Summary): { value: number; label: string } {
  if (s.mode === 'rush') return { value: s.score, label: formatScore(s.score) };
  if (s.mode === 'practice') return { value: Math.round(s.wpm), label: `${Math.round(s.wpm)} wpm` };
  if (config.length === 'time60') return { value: s.identified * 1000 + Math.round(s.accuracy * 999), label: `${s.identified} identified` };
  // Ten questions: accuracy first, then speed.
  const speed = s.meanCorrectMs === null ? 0 : Math.max(0, 999 - Math.round(s.meanCorrectMs / 100));
  return { value: Math.round(s.accuracy * 1000) * 1000 + speed, label: `${Math.round(s.accuracy * 100)}%` };
}

export function formatScore(n: number): string {
  return n.toLocaleString('en-US');
}
