import { regionFunction } from '../anatomy/functions';
import { whereIs } from '../anatomy/landmarks';
import { DECK_ORDER, DECKS, statKey, type DeckId, type Structure } from '../anatomy/structures';
import { partnersOf, type Confusions } from './confusions';
import { structureForKey } from './schedule';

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
  /** Regions the player has mixed up with this one, most often first. */
  mixups: { name: string; count: number }[];
}

export function learnCard(s: Structure, confusions: Confusions = {}): LearnCard {
  return {
    structure: s,
    where: whereIs(s) ?? null,
    does: regionFunction(s.name) ?? null,
    mixups: partnersOf(confusions, statKey(s))
      .slice(0, 3)
      .flatMap((p) => {
        const other = structureForKey(p.key);
        return other ? [{ name: other.name, count: p.count }] : [];
      }),
  };
}

/** Index after a step of `by`, wrapping at both ends. */
export function step(index: number, by: number, length: number): number {
  return (((index + by) % length) + length) % length;
}
