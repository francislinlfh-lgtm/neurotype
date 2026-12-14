import { beforeEach, describe, expect, it } from 'vitest';
import {
  claimPrompt,
  eligible,
  EMPTY_STATE,
  PROMPT_RULES,
  readState,
  recordDismissed,
  recordFinishedSession,
  recordSubmitted,
  resetMemoryFlag,
  SESSION_FLAG,
  STORAGE_KEY,
  type PromptStorage,
} from './prompt';

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 10, 13, 12);

function memory(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

let storage: PromptStorage;
beforeEach(() => {
  storage = { local: memory(), session: memory() };
  resetMemoryFlag();
});

/** Finish `n` sessions; returns the prompt decision of the last one. */
function finish(n: number, at = T0): boolean {
  let prompt = false;
  for (let i = 0; i < n; i++) prompt = recordFinishedSession(storage, {}, true, at).prompt;
  return prompt;
}

/** A week after the first session: the earliest the form can open by itself. */
const WEEK = T0 + 7 * DAY;

/** Five sessions on day one, so the sixth (at `at`) is the first that can prompt. */
function almostReady() {
  finish(5, T0);
}

describe('first eligibility', () => {
  it('needs six completed sessions and a week since the first', () => {
    expect(PROMPT_RULES.minSessions).toBe(6);
    expect(PROMPT_RULES.minAgeMs).toBe(7 * DAY);
    expect(finish(5)).toBe(false);
    // The sixth session on day one: enough sessions, too soon to judge improvement.
    expect(finish(1, T0 + DAY)).toBe(false);
    expect(finish(1, WEEK - 1)).toBe(false);
    expect(finish(1, WEEK)).toBe(true);
  });

  it('a week alone is not enough', () => {
    finish(2, T0);
    expect(finish(1, WEEK + DAY)).toBe(false);
    expect(readState(storage).firstAt).toBe(T0);
  });

  it('a session with no answers does not count', () => {
    finish(2);
    expect(recordFinishedSession(storage, {}, false, T0)).toEqual({ counted: false, prompt: false });
    expect(readState(storage).sessions).toBe(2);
    expect(readState(storage).firstAt).toBe(T0);
  });

  it('a browser counted before firstAt existed starts its week at the next session', () => {
    storage.local!.setItem(STORAGE_KEY, JSON.stringify({ sessions: 20, lastPromptAt: null, lastDismissAt: null, lastSubmitAt: null }));
    expect(finish(1, T0)).toBe(false);
    expect(readState(storage).firstAt).toBe(T0);
    expect(finish(1, WEEK)).toBe(true);
  });
});

describe('duplicate completion callbacks', () => {
  it('the same finished session is counted once, however often it is reported', () => {
    const token = {};
    almostReady();
    expect(recordFinishedSession(storage, token, true, WEEK)).toEqual({ counted: true, prompt: true });
    expect(recordFinishedSession(storage, token, true, WEEK)).toEqual({ counted: false, prompt: false });
    expect(recordFinishedSession(storage, token, true, WEEK)).toEqual({ counted: false, prompt: false });
    expect(readState(storage).sessions).toBe(6);
  });

  it('claiming the prompt twice opens it once', () => {
    almostReady();
    finish(1, WEEK);
    expect(claimPrompt(storage, WEEK)).toBe(true);
    expect(claimPrompt(storage, WEEK)).toBe(false);
  });
});

describe('cooldowns', () => {
  it('at most once per browser session', () => {
    almostReady();
    finish(1, WEEK);
    expect(claimPrompt(storage, WEEK)).toBe(true);
    // Even long after, the same browser session never gets a second automatic prompt.
    expect(finish(1, WEEK + 40 * DAY)).toBe(false);
    expect(storage.session?.getItem(SESSION_FLAG)).toBe('1');
  });

  it('a new browser session still waits 7 days after the last prompt', () => {
    almostReady();
    finish(1, WEEK);
    claimPrompt(storage, WEEK);
    newBrowserSession();
    expect(finish(1, WEEK + 6 * DAY)).toBe(false);
    expect(finish(1, WEEK + 7 * DAY)).toBe(true);
  });

  it('7 days after a dismissal', () => {
    almostReady();
    finish(1, WEEK);
    claimPrompt(storage, WEEK);
    recordDismissed(storage, WEEK);
    newBrowserSession();
    expect(finish(1, WEEK + 7 * DAY - 1)).toBe(false);
    expect(finish(1, WEEK + 7 * DAY)).toBe(true);
  });

  it('30 days after feedback was sent, automatic or manual, to ask again whether it still helps', () => {
    almostReady();
    recordSubmitted(storage, WEEK);
    newBrowserSession();
    expect(finish(1, WEEK + 8 * DAY)).toBe(false);
    expect(finish(1, WEEK + 30 * DAY - 1)).toBe(false);
    expect(finish(1, WEEK + 30 * DAY)).toBe(true);
  });

  it('a stale decision is re-checked when the prompt would open', () => {
    almostReady();
    expect(finish(1, WEEK)).toBe(true);
    recordSubmitted(storage, WEEK); // e.g. sent manually in another tab meanwhile
    expect(claimPrompt(storage, WEEK + 1000)).toBe(false);
  });
});

describe('storage problems', () => {
  it('without localStorage it never prompts and never throws', () => {
    storage = { local: null, session: null };
    expect(finish(8, WEEK)).toBe(false);
    expect(claimPrompt(storage, WEEK)).toBe(false);
    expect(() => recordDismissed(storage, T0)).not.toThrow();
  });

  it('a throwing localStorage is treated as empty', () => {
    const broken = memory();
    broken.getItem = () => {
      throw new Error('denied');
    };
    broken.setItem = () => {
      throw new Error('quota');
    };
    storage = { local: broken, session: memory() };
    expect(() => finish(3)).not.toThrow();
    expect(readState(storage)).toEqual(EMPTY_STATE);
  });

  it('corrupt stored data is ignored field by field', () => {
    storage.local!.setItem(STORAGE_KEY, JSON.stringify({ sessions: -4, firstAt: 'monday', lastPromptAt: 'yesterday', lastSubmitAt: T0 }));
    expect(readState(storage)).toEqual({ sessions: 0, firstAt: null, lastPromptAt: null, lastDismissAt: null, lastSubmitAt: T0 });
    storage.local!.setItem(STORAGE_KEY, '{not json');
    expect(readState(storage)).toEqual(EMPTY_STATE);
  });
});

describe('eligible()', () => {
  it('needs every rule to pass', () => {
    const base = { ...EMPTY_STATE, sessions: 6, firstAt: T0 };
    expect(eligible(base, WEEK, false)).toBe(true);
    expect(eligible(base, WEEK, true)).toBe(false);
    expect(eligible({ ...base, sessions: 5 }, WEEK, false)).toBe(false);
    expect(eligible({ ...base, firstAt: null }, WEEK, false)).toBe(false);
    expect(eligible(base, WEEK - 1, false)).toBe(false);
    expect(eligible({ ...base, lastPromptAt: WEEK - DAY }, WEEK, false)).toBe(false);
  });
});

function newBrowserSession() {
  storage = { local: storage.local, session: memory() };
  resetMemoryFlag();
}
