import { LEARNED_STEP, MASTERED_STEP } from '../game/schedule';
import { TREND_WINDOW, type Progress } from '../storage/progress';
import type { ProgressSnapshot } from './fields';

const DAY = 86_400_000;
/** Fewer answers than this in a window and its percentage means too little to report. */
const MIN_WINDOW = 20;

const pct = (bits: string) => Math.round((100 * [...bits].filter((b) => b === '1').length) / bits.length);

/**
 * What the game measured, for the feedback form: how long ago this browser started, how many
 * regions spaced review counts as learned, and first-try accuracy at the start vs lately.
 * "Lately" is reported only once the two windows no longer overlap.
 */
export function progressSnapshot(p: Progress, now: number): ProgressSnapshot {
  const steps = Object.values(p.schedule).map((e) => e.step);
  const { early, recent, answers } = p.trend;
  return {
    daysSinceStart: p.startedAt === null ? null : Math.max(0, Math.floor((now - p.startedAt) / DAY)),
    learned: steps.filter((s) => s >= LEARNED_STEP).length,
    mastered: steps.filter((s) => s >= MASTERED_STEP).length,
    firstTryEarly: early.length >= MIN_WINDOW ? pct(early) : null,
    firstTryRecent: answers >= 2 * TREND_WINDOW ? pct(recent) : null,
    answers,
  };
}
