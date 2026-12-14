import { DECKS, statKey, type DeckId } from '../anatomy/structures';
import type { StatsMap } from './order';

/**
 * Rush is a speed drill for a deck the player already knows. Timed recall has no proven
 * learning benefit and high pressure has lowered retention, so until a deck is known the game
 * points to recall instead. 85% first-try is a judgement call, not a published threshold.
 */
export const RUSH_READY = 0.85;
/** Share of a deck's regions that must have been played before its first-try rate means much. */
const COVERED = 0.8;

export interface RushAdvice {
  deck: string;
  /** First-try rate across the deck in recall and rush, or null when too little of it has been played. */
  firstTry: number | null;
}

/** Null when the deck is ready for rush; otherwise what to tell the player before a run. */
export function rushAdvice(stats: StatsMap, deck: DeckId): RushAdvice | null {
  const keys = [...new Set(DECKS[deck].structures.map(statKey))];
  let covered = 0;
  let seen = 0;
  let firstTry = 0;
  for (const k of keys) {
    const st = stats[k];
    if (!st || st.seen <= 0) continue;
    covered++;
    seen += st.seen;
    firstTry += st.firstTry;
  }
  const label = DECKS[deck].label;
  if (covered < keys.length * COVERED) return { deck: label, firstTry: null };
  const rate = firstTry / seen;
  return rate >= RUSH_READY ? null : { deck: label, firstTry: rate };
}
