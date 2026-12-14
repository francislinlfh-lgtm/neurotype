/**
 * A forgiving daily streak, tied to spaced review rather than to playing anything at all.
 * A day counts when the player clears what was due (or plays when nothing was), or finishes the
 * daily challenge. Up to two missed days are bridged automatically ("freezes", one earned back
 * every 7 days), and a lost streak simply starts again: no "you broke your streak" message,
 * since that kind of message makes people give up (Silverman & Barasch 2023).
 */
export interface Streak {
  days: number;
  /** Local day number of the last day that counted, or null. */
  last: number | null;
  freezes: number;
}

export const STREAK_FREEZES = 2;
export const EMPTY_STREAK: Streak = { days: 0, last: null, freezes: STREAK_FREEZES };

export function foldStreak(s: Streak, today: number, counts: boolean): Streak {
  if (!counts || s.last === today || (s.last !== null && today < s.last)) return s;
  const missed = s.last === null ? Infinity : today - s.last - 1;
  let days: number;
  let freezes = s.freezes;
  if (missed <= 0) days = s.days + 1;
  else if (missed <= freezes) {
    days = s.days + 1;
    freezes -= missed;
  } else {
    days = 1;
    freezes = STREAK_FREEZES;
  }
  if (days % 7 === 0) freezes = Math.min(STREAK_FREEZES, freezes + 1);
  return { days, last: today, freezes };
}

/** The streak as it stands today: still alive if the missed days fit in the freezes left. */
export function currentStreak(s: Streak, today: number): number {
  if (s.last === null) return 0;
  return today - s.last - 1 <= s.freezes ? s.days : 0;
}

export function isStreak(v: unknown): v is Streak {
  if (!v || typeof v !== 'object') return false;
  const x = v as Record<string, unknown>;
  return Number.isInteger(x.days) && (x.days as number) >= 0 && (x.last === null || Number.isInteger(x.last)) && Number.isInteger(x.freezes) && (x.freezes as number) >= 0 && (x.freezes as number) <= STREAK_FREEZES;
}
