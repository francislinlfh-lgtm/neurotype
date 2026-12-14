import { MIN_FILL_MS, type DeviceType, type FeedbackPayload, type FeedbackResponse, type ImprovementPayload } from './fields';

export const FEEDBACK_URL = '/api/feedback';
/** A little longer than the Worker's own wait for Apps Script, so the Worker answers first. */
export const CLIENT_TIMEOUT_MS = 25_000;

/** Broad device class from the input method and screen size. Nothing else is read. */
export function deviceType(): DeviceType {
  try {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const shortSide = Math.min(window.screen?.width ?? window.innerWidth, window.screen?.height ?? window.innerHeight);
    if (!coarse) return 'desktop';
    return shortSide >= 600 ? 'tablet' : 'mobile';
  } catch {
    return 'desktop';
  }
}

export function newFeedbackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // RFC 4122 v4 from getRandomValues, for older browsers without randomUUID.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Hands out one Feedback ID per distinct answer. Retrying the same answers reuses the ID, so
 * the backend sees a repeat and adds no second row. Changing the answers after a failed try
 * makes it a new submission with a new ID.
 */
export class IdempotencyKeys {
  private readonly keys = new Map<string, string>();
  constructor(private readonly make: () => string = newFeedbackId) {}

  keyFor(answers: unknown): string {
    const fingerprint = JSON.stringify(answers);
    let key = this.keys.get(fingerprint);
    if (!key) {
      key = this.make();
      this.keys.set(fingerprint, key);
    }
    return key;
  }
}

export type SendOutcome = { ok: true } | { ok: false; error: 'invalid' | 'rate_limited' | 'unavailable' | 'network' | 'timeout' };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Posts to the same-origin Worker. Success means the backend confirmed the row (or that it
 * already had it). Never throws.
 */
export async function sendFeedback(payload: FeedbackPayload | ImprovementPayload, openedAt: number, fetcher: typeof fetch = fetch): Promise<SendOutcome> {
  // The server drops forms filled faster than a person could; never let a fast click look like one.
  const elapsed = performance.now() - openedAt;
  if (elapsed < MIN_FILL_MS + 100) await wait(MIN_FILL_MS + 100 - elapsed);
  const body = JSON.stringify({ ...payload, elapsedMs: Math.round(performance.now() - openedAt) });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
  try {
    const res = await fetcher(FEEDBACK_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      signal: controller.signal,
      credentials: 'omit',
      cache: 'no-store',
    });
    let data: FeedbackResponse | null = null;
    try {
      data = (await res.json()) as FeedbackResponse;
    } catch {
      data = null;
    }
    if (res.ok && data?.ok === true) return { ok: true };
    if (data && data.ok === false && ['invalid', 'rate_limited', 'unavailable'].includes(data.error)) return { ok: false, error: data.error };
    if (res.status === 429) return { ok: false, error: 'rate_limited' };
    return { ok: false, error: 'unavailable' };
  } catch (e) {
    return { ok: false, error: e instanceof DOMException && e.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}
