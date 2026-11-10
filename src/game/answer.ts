import type { Structure } from '../anatomy/structures';

/** Lowercase, strip diacritics and punctuation, collapse whitespace. */
export function normalize(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function acceptedAnswers(s: Structure): string[] {
  return [s.name, ...s.aliases].map(normalize);
}

/** Optimal string alignment distance (Damerau-Levenshtein with adjacent transpositions). */
export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => {
    const row = new Array<number>(n + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= n; j++) d[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[m]![n]!;
}

/** Typos tolerated for an answer of this length. Short names must be exact. */
export function lengthTolerance(answer: string): number {
  if (/\d/.test(answer)) return 0;
  if (answer.length < 6) return 0;
  if (answer.length < 13) return 1;
  return 2;
}

const toleranceCache = new Map<string, number>();

/**
 * Typos tolerated for one accepted answer, given the rest of the catalog: the length-based
 * allowance, capped so it never reaches another structure's answer. ("forceps major" and
 * "forceps minor" are two edits apart, so each tolerates one.)
 */
export function typoTolerance(answer: string, owner?: string, catalog?: readonly Structure[]): number {
  const base = lengthTolerance(answer);
  if (!catalog || base === 0) return base;
  const key = `${owner}\u0000${answer}`;
  const cached = toleranceCache.get(key);
  if (cached !== undefined) return cached;
  let nearest = Infinity;
  for (const s of catalog) {
    if (s.name === owner) continue;
    for (const a of acceptedAnswers(s)) nearest = Math.min(nearest, editDistance(answer, a));
  }
  const tol = Math.max(0, Math.min(base, nearest - 1));
  toleranceCache.set(key, tol);
  return tol;
}

export type Verdict =
  | { kind: 'empty' }
  | { kind: 'correct'; spelling: false }
  | { kind: 'correct'; spelling: true; typed: string }
  | { kind: 'related'; hint: string }
  /** `named`: the canonical name of the other structure the answer names, when there is exactly one. */
  | { kind: 'wrong'; namedOther: boolean; named?: string };

/**
 * Judge a Recall answer.
 *
 * - exact match of the target's name or alias → correct
 * - a "related" answer listed on the target (a functional area, or the parent of a part,
 *   such as "cingulum" for the parahippocampal cingulum) → hint, not counted against knowledge
 * - exact match of another structure's answer → wrong (a real misidentification)
 * - within typo tolerance of the target and of no other structure → correct, spelling flagged
 * - anything else → wrong
 *
 * `catalog` is every structure the player could be expected to name; it is used to make
 * sure a typo is never resolved in favour of the target when it is equally close to
 * something else.
 */
export function judge(input: string, target: Structure, catalog: readonly Structure[]): Verdict {
  const guess = normalize(input);
  if (!guess) return { kind: 'empty' };

  const targetAnswers = acceptedAnswers(target);
  if (targetAnswers.includes(guess)) return { kind: 'correct', spelling: false };

  // Curated hints come first: they may deliberately name a neighbouring structure.
  const related = target.related?.find((r) => normalize(r.answer) === guess);
  if (related) return { kind: 'related', hint: related.hint };

  const others = catalog.filter((s) => s.name !== target.name);
  const exact = others.find((s) => acceptedAnswers(s).includes(guess));
  if (exact) return { kind: 'wrong', namedOther: true, named: exact.name };

  // A functional name that belongs to some other structure is still a misidentification.
  // ("broca's area" is listed on two structures, so it names neither in particular.)
  const owners = others.filter((s) => s.related?.some((r) => normalize(r.answer) === guess));
  if (owners.length) return { kind: 'wrong', namedOther: true, ...(owners.length === 1 ? { named: owners[0]!.name } : {}) };

  // A typo is credited only when it is within tolerance of the target and strictly closer to
  // the target than to anything else the player could have meant.
  const nearTarget = targetAnswers.filter((a) => editDistance(guess, a) <= typoTolerance(a, target.name, catalog));
  if (nearTarget.length) {
    const dTarget = Math.min(...nearTarget.map((a) => editDistance(guess, a)));
    const dOther = Math.min(Infinity, ...others.flatMap((s) => acceptedAnswers(s).map((a) => editDistance(guess, a))));
    if (dTarget < dOther) return { kind: 'correct', spelling: true, typed: input.trim() };
  }
  // A misspelling of some other structure still names that structure. (Without this, typing
  // misspelt candidates would be a free way to probe for the answer.)
  let nearest: { name: string; d: number } | null = null;
  for (const s of others) {
    for (const a of acceptedAnswers(s)) {
      const d = editDistance(guess, a);
      if (d <= typoTolerance(a, s.name, catalog) && (nearest === null || d < nearest.d)) nearest = { name: s.name, d };
    }
  }
  return nearest ? { kind: 'wrong', namedOther: true, named: nearest.name } : { kind: 'wrong', namedOther: false };
}
