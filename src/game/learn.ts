import { regionFunction } from '../anatomy/functions';
import { whereIs } from '../anatomy/landmarks';
import { DECK_ORDER, DECKS, statKey, type DeckId, type Structure } from '../anatomy/structures';
import type { StatsMap } from './order';
import { partnersOf, type Confusions } from './confusions';
import { stageOf, structureForKey, type Schedule, type Stage } from './schedule';

/** What the learn tab browses: one deck, or every deck in order. */
export type LearnDeck = DeckId | 'all';

/**
 * The structures to study, in deck order. "all" walks every deck, skipping a structure already
 * listed in the same view (the cerebellum is asked in both lobes and deep, on the same figure).
 */
export function learnList(deck: LearnDeck): Structure[] {
  if (deck !== 'all') return [...DECKS[deck].structures];
  const seen = new Set<string>();
  const out: Structure[] = [];
  for (const d of DECK_ORDER) {
    for (const s of DECKS[d].structures) {
      const k = statKey(s);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(s);
    }
  }
  return out;
}

export interface LearnCard {
  structure: Structure;
  where: string | null;
  does: string | null;
  /** The player's own recall and rush record for this structure, if they have one. */
  record: { seen: number; correct: number } | null;
  /** Where it stands in spaced review, and days until it is next due (0: today or overdue). */
  review: { stage: Stage; inDays: number | null };
  /** Regions the player has mixed up with this one, most often first. */
  mixups: { name: string; count: number }[];
}

export function learnCard(s: Structure, stats: StatsMap, schedule: Schedule = {}, today = 0, confusions: Confusions = {}): LearnCard {
  const st = stats[statKey(s)];
  const e = schedule[statKey(s)];
  return {
    structure: s,
    where: whereIs(s) ?? null,
    does: regionFunction(s.name) ?? null,
    record: st && st.seen > 0 ? { seen: st.seen, correct: st.correct } : null,
    review: { stage: stageOf(e), inDays: e && e.step > 0 ? Math.max(0, e.due - today) : null },
    mixups: partnersOf(confusions, statKey(s))
      .slice(0, 3)
      .flatMap((p) => {
        const other = structureForKey(p.key);
        return other ? [{ name: other.name, count: p.count }] : [];
      }),
  };
}

/** One line on where a region stands in spaced review. */
export function reviewLine(r: LearnCard['review']): string {
  if (r.stage === 'new') return 'new: recall it once without help to start its reviews';
  if (r.inDays === null) return 'learning: not yet recalled without help';
  const when = r.inDays === 0 ? 'due today' : r.inDays === 1 ? 'next review tomorrow' : `next review in ${r.inDays} days`;
  return `${r.stage} · ${when}`;
}

/** Index after a step of `by`, wrapping at both ends. */
export function step(index: number, by: number, length: number): number {
  return (((index + by) % length) + length) % length;
}
