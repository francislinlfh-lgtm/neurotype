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
export function typoTolerance(answer: string): number {
  if (/\d/.test(answer)) return 0;
  if (answer.length < 6) return 0;
  if (answer.length < 13) return 1;
  return 2;
}

export type Verdict =
  | { kind: 'empty' }
  | { kind: 'correct'; spelling: false }
  | { kind: 'correct'; spelling: true; typed: string }
  | { kind: 'related'; hint: string }
  | { kind: 'wrong'; namedOther: boolean };

/**
 * Judge a Recall answer.
 *
 * - exact match of the target's name or alias → correct
 * - exact match of another structure's answer → wrong (a real misidentification)
 * - a "related" answer (e.g. a functional area) → hint, not counted against knowledge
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

  const others = catalog.filter((s) => s.name !== target.name);
  if (others.some((s) => acceptedAnswers(s).includes(guess))) return { kind: 'wrong', namedOther: true };

  const related = target.related?.find((r) => normalize(r.answer) === guess);
  if (related) return { kind: 'related', hint: related.hint };
  // A functional name that belongs to some other structure is still a misidentification.
  if (others.some((s) => s.related?.some((r) => normalize(r.answer) === guess))) return { kind: 'wrong', namedOther: true };

  // A typo is credited only when it is within tolerance of the target and strictly closer to
  // the target than to anything else the player could have meant.
  const nearTarget = targetAnswers.filter((a) => editDistance(guess, a) <= typoTolerance(a));
  if (nearTarget.length) {
    const dTarget = Math.min(...nearTarget.map((a) => editDistance(guess, a)));
    const dOther = Math.min(Infinity, ...others.flatMap((s) => acceptedAnswers(s).map((a) => editDistance(guess, a))));
    if (dTarget < dOther) return { kind: 'correct', spelling: true, typed: input.trim() };
  }
  // A misspelling of some other structure still names that structure. (Without this, typing
  // misspelt candidates would be a free way to probe for the answer.)
  const nearOther = others.some((s) => acceptedAnswers(s).some((a) => editDistance(guess, a) <= typoTolerance(a)));
  return { kind: 'wrong', namedOther: nearOther };
}
