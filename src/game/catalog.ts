import { DECKS, type Structure } from '../anatomy/structures';

/**
 * Every distinct structure the game knows, across all decks. Recall answers are judged
 * against the whole catalog, so naming a real structure from another deck is recognised
 * as a misidentification rather than as gibberish.
 */
export const CATALOG: readonly Structure[] = (() => {
  const byName = new Map<string, Structure>();
  for (const deck of Object.values(DECKS)) for (const s of deck.structures) if (!byName.has(s.name)) byName.set(s.name, s);
  return [...byName.values()];
})();
