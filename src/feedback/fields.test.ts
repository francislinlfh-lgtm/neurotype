import { describe, expect, it } from 'vitest';
import { COMMENT_MAX, isImprovement, validatePayload } from './fields';
import { IdempotencyKeys, sendFeedback } from './submit';

const GOOD = {
  id: '3f1c2a9e-8b7d-4c3e-9a1b-2c3d4e5f6a7b',
  rating: 4,
  purpose: 'medical_school',
  improvements: ['gameplay', 'bugs'],
  comment: 'More tracts please',
  mode: 'recall',
  session: 7,
  device: 'desktop',
  source: 'manual',
  version: '1.0.0+4ca4d55',
  elapsedMs: 5000,
  website: '',
};

describe('validatePayload', () => {
  it('accepts a full submission and keeps only known fields', () => {
    const r = validatePayload({ ...GOOD, ip: '1.2.3.4', name: 'x' });
    expect(r).toEqual({ ok: true, spam: false, record: { ...GOOD, elapsedMs: undefined, website: undefined } });
    if (r.ok) {
      expect(r.record).not.toHaveProperty('ip');
      expect(r.record).not.toHaveProperty('elapsedMs');
      expect(r.record).not.toHaveProperty('website');
    }
  });

  it('only the rating is required', () => {
    const r = validatePayload({ ...GOOD, purpose: null, improvements: [], comment: '' });
    expect(r.ok).toBe(true);
  });

  it.each([
    ['rating 0', { rating: 0 }],
    ['rating 6', { rating: 6 }],
    ['fractional rating', { rating: 3.5 }],
    ['string rating', { rating: '5' }],
    ['unknown purpose', { purpose: 'job' }],
    ['unknown improvement', { improvements: ['speed'] }],
    ['improvements not a list', { improvements: 'gameplay' }],
    ['bad id', { id: 'not-a-uuid' }],
    ['uuid v1', { id: '3f1c2a9e-8b7d-1c3e-9a1b-2c3d4e5f6a7b' }],
    ['unknown mode', { mode: 'arcade' }],
    ['negative session', { session: -1 }],
    ['unknown device', { device: 'watch' }],
    ['unknown source', { source: 'email' }],
    ['version with spaces', { version: '1.0 beta' }],
    ['comment too long', { comment: 'x'.repeat(COMMENT_MAX + 1) }],
    ['comment not text', { comment: 42 }],
  ])('rejects %s', (_, patch) => {
    expect(validatePayload({ ...GOOD, ...patch }).ok).toBe(false);
  });

  it('rejects non-objects', () => {
    for (const v of [null, 'x', 3, [GOOD]]) expect(validatePayload(v).ok).toBe(false);
  });

  it('counts characters, not UTF-16 units, against the limit', () => {
    expect(validatePayload({ ...GOOD, comment: '🧠'.repeat(COMMENT_MAX) }).ok).toBe(true);
  });

  it('dedupes improvement categories and trims the comment', () => {
    const r = validatePayload({ ...GOOD, improvements: ['bugs', 'bugs'], comment: '  hi \r\n there  ' });
    expect(r.ok && 'improvements' in r.record && r.record.improvements).toEqual(['bugs']);
    expect(r.ok && r.record.comment).toBe('hi \n there');
  });

  it('flags a filled honeypot or an impossibly fast form as spam', () => {
    expect(validatePayload({ ...GOOD, website: 'http://spam' })).toMatchObject({ ok: true, spam: true });
    expect(validatePayload({ ...GOOD, elapsedMs: 200 })).toMatchObject({ ok: true, spam: true });
    expect(validatePayload({ ...GOOD, elapsedMs: undefined })).toMatchObject({ ok: true, spam: true });
  });
});

describe('IdempotencyKeys', () => {
  it('reuses the key for the same answers and makes a new one when they change', () => {
    let n = 0;
    const keys = new IdempotencyKeys(() => `k${++n}`);
    const a = { rating: 4, comment: 'x' };
    expect(keys.keyFor(a)).toBe('k1');
    expect(keys.keyFor({ ...a })).toBe('k1');
    expect(keys.keyFor({ ...a, comment: 'y' })).toBe('k2');
    expect(keys.keyFor(a)).toBe('k1');
  });
});

describe('sendFeedback', () => {
  const payload = { ...GOOD } as Parameters<typeof sendFeedback>[0];
  const longAgo = -60_000; // opened long enough ago that no minimum wait applies
  const respond = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('succeeds only when the server confirms', async () => {
    expect(await sendFeedback(payload, longAgo, respond(200, { ok: true }) as typeof fetch)).toEqual({ ok: true });
    expect(await sendFeedback(payload, longAgo, respond(200, { ok: false, error: 'invalid' }) as typeof fetch)).toEqual({ ok: false, error: 'invalid' });
    expect(await sendFeedback(payload, longAgo, respond(500, 'boom') as typeof fetch)).toEqual({ ok: false, error: 'unavailable' });
  });

  it('maps rate limiting and network failures', async () => {
    expect(await sendFeedback(payload, longAgo, respond(429, { ok: false, error: 'rate_limited' }) as typeof fetch)).toEqual({ ok: false, error: 'rate_limited' });
    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    expect(await sendFeedback(payload, longAgo, offline)).toEqual({ ok: false, error: 'network' });
  });

  it('a non-JSON reply (HTML error page) is a failure, not a success', async () => {
    const html = (async () => new Response('<html>oops</html>', { status: 200 })) as typeof fetch;
    expect(await sendFeedback(payload, longAgo, html)).toEqual({ ok: false, error: 'unavailable' });
  });

  it('sends the elapsed time and the payload as JSON to the same-origin endpoint', async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const spy = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response('{"ok":true}', { status: 200 });
    }) as unknown as typeof fetch;
    await sendFeedback(payload, longAgo, spy);
    expect(seen!.url).toBe('/api/feedback');
    const body = JSON.parse(String(seen!.init.body));
    expect(body.id).toBe(GOOD.id);
    expect(body.elapsedMs).toBeGreaterThan(1000);
    expect(seen!.init.credentials).toBe('omit');
  });
});

const IMPROVEMENT = {
  id: '9a1c2a9e-8b7d-4c3e-9a1b-2c3d4e5f6a7b',
  helped: 4,
  noticed: ['faster', 'class'],
  scoreChange: 'up_little',
  stage: 'mbbs1',
  comment: 'The due list keeps me honest',
  progress: { daysSinceStart: 12, learned: 18, mastered: 3, firstTryEarly: 52, firstTryRecent: 81, answers: 240 },
  mode: 'review',
  session: 14,
  device: 'mobile',
  source: 'automatic',
  version: '1.0.0+5d7c437',
  elapsedMs: 9000,
  website: '',
};

describe('validatePayload, improvement form', () => {
  it('accepts a full submission and keeps only known fields', () => {
    const r = validatePayload({ ...IMPROVEMENT, rating: 5, email: 'x@y' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(isImprovement(r.record)).toBe(true);
    expect(r.record).toEqual({ ...IMPROVEMENT, elapsedMs: undefined, website: undefined });
    expect(r.record).not.toHaveProperty('rating');
    expect(r.record).not.toHaveProperty('email');
  });

  it('only "helped" and the measured progress are required', () => {
    const r = validatePayload({ ...IMPROVEMENT, noticed: [], scoreChange: null, stage: null, comment: '' });
    expect(r.ok).toBe(true);
    const nulls = { daysSinceStart: null, learned: 0, mastered: 0, firstTryEarly: null, firstTryRecent: null, answers: 0 };
    expect(validatePayload({ ...IMPROVEMENT, progress: nulls }).ok).toBe(true);
  });

  it.each([
    ['helped 0', { helped: 0 }],
    ['helped 6', { helped: 6 }],
    ['helped as text', { helped: '4' }],
    ['unknown noticed', { noticed: ['grades'] }],
    ['noticed not a list', { noticed: 'faster' }],
    ['unknown score change', { scoreChange: 'up' }],
    ['unknown stage', { stage: 'phd' }],
    ['no progress', { progress: undefined }],
    ['progress over 100%', { progress: { ...IMPROVEMENT.progress, firstTryRecent: 101 } }],
    ['negative learned', { progress: { ...IMPROVEMENT.progress, learned: -1 } }],
    ['fractional days', { progress: { ...IMPROVEMENT.progress, daysSinceStart: 1.5 } }],
    ['unknown mode', { mode: 'arcade' }],
    ['comment too long', { comment: 'x'.repeat(COMMENT_MAX + 1) }],
  ])('rejects %s', (_, patch) => {
    expect(validatePayload({ ...IMPROVEMENT, ...patch }).ok).toBe(false);
  });

  it('flags spam the same way as the old form', () => {
    expect(validatePayload({ ...IMPROVEMENT, website: 'http://x' })).toMatchObject({ ok: true, spam: true });
    expect(validatePayload({ ...IMPROVEMENT, elapsedMs: 200 })).toMatchObject({ ok: true, spam: true });
  });

  it('the old form is still accepted from pages loaded before the change', () => {
    const r = validatePayload(GOOD);
    expect(r.ok && isImprovement(r.record)).toBe(false);
  });
});
