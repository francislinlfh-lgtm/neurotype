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

describe('first eligibility', () => {
  it('never on the first or second completed session', () => {
    expect(finish(1)).toBe(false);
    expect(finish(1)).toBe(false);
    expect(readState(storage).sessions).toBe(2);
  });

  it('first on the third completed session', () => {
    finish(2);
    expect(finish(1)).toBe(true);
    expect(PROMPT_RULES.minSessions).toBe(3);
  });

  it('a session with no answers does not count', () => {
    finish(2);
    expect(recordFinishedSession(storage, {}, false, T0)).toEqual({ counted: false, prompt: false });
    expect(readState(storage).sessions).toBe(2);
  });
});

describe('duplicate completion callbacks', () => {
  it('the same finished session is counted once, however often it is reported', () => {
    const token = {};
    finish(2);
    expect(recordFinishedSession(storage, token, true, T0)).toEqual({ counted: true, prompt: true });
    expect(recordFinishedSession(storage, token, true, T0)).toEqual({ counted: false, prompt: false });
    expect(recordFinishedSession(storage, token, true, T0)).toEqual({ counted: false, prompt: false });
    expect(readState(storage).sessions).toBe(3);
  });

  it('claiming the prompt twice opens it once', () => {
    finish(3);
    expect(claimPrompt(storage, T0)).toBe(true);
    expect(claimPrompt(storage, T0)).toBe(false);
  });
});

describe('cooldowns', () => {
  it('at most once per browser session', () => {
    finish(3);
    expect(claimPrompt(storage, T0)).toBe(true);
    // Even long after, the same browser session never gets a second automatic prompt.
    expect(finish(1, T0 + 30 * DAY)).toBe(false);
    expect(storage.session?.getItem(SESSION_FLAG)).toBe('1');
  });

  it('a new browser session still waits 7 days after the last prompt', () => {
    finish(3);
    claimPrompt(storage, T0);
    newBrowserSession();
    expect(finish(1, T0 + 6 * DAY)).toBe(false);
    expect(finish(1, T0 + 7 * DAY)).toBe(true);
  });

  it('7 days after a dismissal', () => {
    finish(3);
    claimPrompt(storage, T0);
    recordDismissed(storage, T0);
    newBrowserSession();
    expect(finish(1, T0 + 7 * DAY - 1)).toBe(false);
    expect(finish(1, T0 + 7 * DAY)).toBe(true);
  });

  it('60 days after feedback was sent, automatic or manual', () => {
    finish(3);
    recordSubmitted(storage, T0);
    newBrowserSession();
    expect(finish(1, T0 + 8 * DAY)).toBe(false);
    expect(finish(1, T0 + 59 * DAY)).toBe(false);
    expect(finish(1, T0 + 60 * DAY)).toBe(true);
  });

  it('a stale decision is re-checked when the prompt would open', () => {
    finish(2);
    expect(finish(1)).toBe(true);
    recordSubmitted(storage, T0); // e.g. sent manually in another tab meanwhile
    expect(claimPrompt(storage, T0 + 1000)).toBe(false);
  });
});

describe('storage problems', () => {
  it('without localStorage it never prompts and never throws', () => {
    storage = { local: null, session: null };
    expect(finish(5)).toBe(false);
    expect(claimPrompt(storage, T0)).toBe(false);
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
    storage.local!.setItem(STORAGE_KEY, JSON.stringify({ sessions: -4, lastPromptAt: 'yesterday', lastSubmitAt: T0 }));
    expect(readState(storage)).toEqual({ sessions: 0, lastPromptAt: null, lastDismissAt: null, lastSubmitAt: T0 });
    storage.local!.setItem(STORAGE_KEY, '{not json');
    expect(readState(storage)).toEqual(EMPTY_STATE);
  });
});

describe('eligible()', () => {
  it('needs every rule to pass', () => {
    const base = { ...EMPTY_STATE, sessions: 3 };
    expect(eligible(base, T0, false)).toBe(true);
    expect(eligible(base, T0, true)).toBe(false);
    expect(eligible({ ...base, sessions: 2 }, T0, false)).toBe(false);
    expect(eligible({ ...base, lastPromptAt: T0 - DAY }, T0, false)).toBe(false);
  });
});

function newBrowserSession() {
  storage = { local: storage.local, session: memory() };
  resetMemoryFlag();
}
