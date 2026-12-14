/**
 * When the feedback form may open by itself. Every rule lives here; the app only reports
 * finished sessions and what the player did with the form.
 *
 * - Never during a game: the app only asks on a results screen.
 * - The form asks whether the game is helping, which takes time to judge: not before the
 *   sixth completed session, and not before a week after the first one.
 * - At most once per browser session, and at most once in any 7 days.
 * - 7 days after it was dismissed, 30 days after feedback was sent (manually or not), so a
 *   player can say again a month later whether it is still helping.
 * - If localStorage is unavailable the cooldowns can't be kept, so it never opens by itself.
 *   The manual entry points always work.
 */

const DAY = 24 * 60 * 60 * 1000;

export const PROMPT_RULES = {
  /** The form can first open on the results of this completed session. */
  minSessions: 6,
  /** …and only this long after the first completed session. */
  minAgeMs: 7 * DAY,
  /** At most one automatic prompt in this window, however it ended. */
  promptGapMs: 7 * DAY,
  dismissCooldownMs: 7 * DAY,
  submitCooldownMs: 30 * DAY,
} as const;

export const STORAGE_KEY = 'neurotype:feedback:v1';
export const SESSION_FLAG = 'neurotype:feedback:prompted';

export interface FeedbackState {
  /** Completed sessions with at least one answer. */
  sessions: number;
  /** When the first of them finished. */
  firstAt: number | null;
  lastPromptAt: number | null;
  lastDismissAt: number | null;
  lastSubmitAt: number | null;
}

export const EMPTY_STATE: FeedbackState = { sessions: 0, firstAt: null, lastPromptAt: null, lastDismissAt: null, lastSubmitAt: null };

/** The two storages the rules need, so tests can pass in fakes. */
export interface PromptStorage {
  local: Pick<Storage, 'getItem' | 'setItem'> | null;
  session: Pick<Storage, 'getItem' | 'setItem'> | null;
}

/** The browser's storages, or null where access throws (privacy modes, sandboxed frames). */
export function browserStorage(): PromptStorage {
  const probe = (get: () => Storage): Storage | null => {
    try {
      const s = get();
      const k = '__neurotype_probe__';
      s.setItem(k, '1');
      s.removeItem(k);
      return s;
    } catch {
      return null;
    }
  };
  return { local: probe(() => window.localStorage), session: probe(() => window.sessionStorage) };
}

const timeOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

export function readState(storage: PromptStorage): FeedbackState {
  try {
    const raw = storage.local?.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_STATE };
    const p = JSON.parse(raw) as Partial<FeedbackState>;
    return {
      sessions: typeof p.sessions === 'number' && Number.isInteger(p.sessions) && p.sessions >= 0 ? p.sessions : 0,
      firstAt: timeOrNull(p.firstAt),
      lastPromptAt: timeOrNull(p.lastPromptAt),
      lastDismissAt: timeOrNull(p.lastDismissAt),
      lastSubmitAt: timeOrNull(p.lastSubmitAt),
    };
  } catch {
    return { ...EMPTY_STATE };
  }
}

export function writeState(storage: PromptStorage, state: FeedbackState): void {
  try {
    storage.local?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota or privacy mode: nothing to do; the prompt just won't open by itself.
  }
}

/** Shown once already in this browser session (sessionStorage, or memory as a fallback). */
let promptedInMemory = false;

export function promptedThisBrowserSession(storage: PromptStorage): boolean {
  if (promptedInMemory) return true;
  try {
    return storage.session?.getItem(SESSION_FLAG) === '1';
  } catch {
    return false;
  }
}

function markBrowserSession(storage: PromptStorage): void {
  promptedInMemory = true;
  try {
    storage.session?.setItem(SESSION_FLAG, '1');
  } catch {
    /* memory flag still holds */
  }
}

/** For tests: forget the in-memory "already prompted" flag. */
export function resetMemoryFlag(): void {
  promptedInMemory = false;
}

/** Pure rule check. */
export function eligible(state: FeedbackState, now: number, promptedThisSession: boolean): boolean {
  if (promptedThisSession) return false;
  if (state.sessions < PROMPT_RULES.minSessions) return false;
  if (state.firstAt === null || now - state.firstAt < PROMPT_RULES.minAgeMs) return false;
  const since = (t: number | null) => (t === null ? Infinity : now - t);
  if (since(state.lastPromptAt) < PROMPT_RULES.promptGapMs) return false;
  if (since(state.lastDismissAt) < PROMPT_RULES.dismissCooldownMs) return false;
  if (since(state.lastSubmitAt) < PROMPT_RULES.submitCooldownMs) return false;
  return true;
}

/**
 * Counts one finished session, at most once per `token` (the finished game state), so React
 * Strict Mode, re-renders and repeated completion callbacks can't count it twice. Returns
 * whether the form should open on this session's results.
 */
const counted = new WeakSet<object>();

export function recordFinishedSession(storage: PromptStorage, token: object, answered: boolean, now: number): { counted: boolean; prompt: boolean } {
  if (counted.has(token)) return { counted: false, prompt: false };
  counted.add(token);
  if (!answered || !storage.local) return { counted: false, prompt: false };
  const state = readState(storage);
  // Browsers counted before firstAt existed start their week from the next session.
  const next = { ...state, sessions: state.sessions + 1, firstAt: state.firstAt ?? now };
  writeState(storage, next);
  return { counted: true, prompt: eligible(next, now, promptedThisBrowserSession(storage)) };
}

/** The form actually opened by itself. Re-checks the rules so a stale decision can't slip through. */
export function claimPrompt(storage: PromptStorage, now: number): boolean {
  if (!storage.local) return false;
  const state = readState(storage);
  if (!eligible(state, now, promptedThisBrowserSession(storage))) return false;
  writeState(storage, { ...state, lastPromptAt: now });
  markBrowserSession(storage);
  return true;
}

export function recordDismissed(storage: PromptStorage, now: number): void {
  writeState(storage, { ...readState(storage), lastDismissAt: now });
}

export function recordSubmitted(storage: PromptStorage, now: number): void {
  writeState(storage, { ...readState(storage), lastSubmitAt: now });
}

export function sessionCount(storage: PromptStorage): number {
  return readState(storage).sessions;
}
