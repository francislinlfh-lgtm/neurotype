import { statKey, type Structure } from '../anatomy/structures';

/** Persisted Recall history for one structure. */
export interface StructureStats {
  /** Questions resolved (correct or skipped). */
  seen: number;
  /** Resolved correctly on the first submission with no hint. */
  firstTry: number;
  correct: number;
  skipped: number;
  /** Rejected submissions. */
  wrong: number;
  /** Sum of latencies of correct answers, for the running mean. */
  correctMs: number;
  lastSeen: number;
}

export type StatsMap = Record<string, StructureStats>;

/** Laplace-smoothed probability that this structure is missed (not right first time). */
export function missRate(st: StructureStats | undefined): number {
  if (!st) return 0.5;
  return (st.seen - st.firstTry + 1) / (st.seen + 2);
}

/**
 * Ordering weight within a bag. Unseen structures sit in the middle; a structure that keeps
 * getting missed weighs ~5× one that is reliably known, so it tends to be dealt first.
 */
export function weight(st: StructureStats | undefined): number {
  return 0.4 + 2.6 * missRate(st);
}

/** Small deterministic PRNG so orders are reproducible in tests. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Weighted random permutation (Efraimidis–Spirakis): heavier items tend to come first. */
function weightedShuffle<T>(items: T[], w: (t: T) => number, rand: () => number): T[] {
  return items
    .map((item) => ({ item, key: Math.pow(rand() || Number.MIN_VALUE, 1 / Math.max(w(item), 1e-6)) }))
    .sort((a, b) => b.key - a.key)
    .map((x) => x.item);
}

/**
 * Build the question order for a session.
 *
 * The deck is dealt in "bags": every structure appears once per bag, and structures that
 * are missed more often than not appear twice. Within a bag the order is weighted toward
 * frequently missed structures. The same structure never appears twice in a row.
 */
export function buildOrder(structures: readonly Structure[], stats: StatsMap, length: number, seed: number, adaptive = true): string[] {
  if (structures.length === 0) return [];
  const rand = mulberry32(seed);
  const w = (s: Structure) => (adaptive ? weight(stats[statKey(s)]) : 1);
  const out: string[] = [];
  while (out.length < length) {
    let bag = [...structures];
    if (adaptive) {
      for (const s of structures) {
        const st = stats[statKey(s)];
        if (st && st.seen >= 2 && missRate(st) > 0.5) bag.push(s);
      }
    }
    bag = weightedShuffle(bag, w, rand);
    for (const s of bag) out.push(s.id);
  }
  return spreadRepeats(out.slice(0, Math.max(length, 1)));
}

/** Swap items forward so no id directly follows itself. */
export function spreadRepeats(order: string[]): string[] {
  const o = [...order];
  const n = o.length;
  for (let i = 1; i < n; i++) {
    const a = o[i]!;
    if (a !== o[i - 1]) continue;
    for (let j = i + 1; j < n; j++) {
      const b = o[j]!;
      if (b === a) continue;
      // b moves to i: its new right neighbour must differ (unless that neighbour is j itself).
      if (j > i + 1 && o[i + 1] === b) continue;
      // a moves to j: its new neighbours must differ.
      if (j > i + 1 && o[j - 1] === a) continue;
      if (j + 1 < n && o[j + 1] === a) continue;
      o[i] = b;
      o[j] = a;
      break;
    }
  }
  return o;
}
