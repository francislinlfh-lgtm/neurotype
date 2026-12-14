import { findStructure, statKey, structureNamed } from '../anatomy/structures';
import type { QuestionRecord } from './types';

/**
 * Which regions a player mixes up: "shown A, named B" counts, keyed by statKey on both sides.
 * Seeing confusable things side by side helps tell them apart (contrasting cases, d ≈ 0.5),
 * so a confused pair is brought back together in reviews and pointed out in the learn tab.
 */
export type Confusions = Record<string, Record<string, number>>;

/** Pairs kept per region, so the record stays small. */
const MAX_PER_REGION = 6;

export function foldConfusions(c: Confusions, records: readonly QuestionRecord[]): Confusions {
  let out = c;
  for (const r of records) {
    if (!r.confused?.length) continue;
    const shown = findStructure(r.structureId);
    if (!shown) continue;
    const a = statKey(shown);
    for (const name of r.confused) {
      const named = structureNamed(name, shown.view);
      if (!named) continue;
      const b = statKey(named);
      if (b === a) continue;
      const row = { ...(out[a] ?? {}), [b]: (out[a]?.[b] ?? 0) + 1 };
      const kept = Object.entries(row).sort(([, x], [, y]) => y - x).slice(0, MAX_PER_REGION);
      out = { ...out, [a]: Object.fromEntries(kept) };
    }
  }
  return out;
}

/** Regions confused with `key` in either direction, most often first. */
export function partnersOf(c: Confusions, key: string): { key: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const [b, n] of Object.entries(c[key] ?? {})) counts.set(b, (counts.get(b) ?? 0) + n);
  for (const [a, row] of Object.entries(c)) if (a !== key && row[key]) counts.set(a, (counts.get(a) ?? 0) + row[key]!);
  return [...counts].map(([k, count]) => ({ key: k, count })).sort((x, y) => y.count - x.count);
}

export function isConfusions(v: unknown): v is Confusions {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.values(v).every((row) => row && typeof row === 'object' && !Array.isArray(row) && Object.values(row).every((n) => Number.isInteger(n) && (n as number) > 0));
}
