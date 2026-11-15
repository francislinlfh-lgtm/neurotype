import { describe, expect, it, vi } from 'vitest';
import { handleFeedback, type FeedbackEnv } from './feedback';
import worker from './index';

const ORIGIN = 'https://playneurotype.com';
const GOOD = {
  id: '3f1c2a9e-8b7d-4c3e-9a1b-2c3d4e5f6a7b',
  rating: 5,
  purpose: 'studying',
  improvements: ['content'],
  comment: 'Love the tracts deck',
  mode: 'rush',
  session: 4,
  device: 'mobile',
  source: 'automatic',
  version: '1.0.0',
  elapsedMs: 4200,
  website: '',
};

const env = (over: Partial<FeedbackEnv> = {}): FeedbackEnv => ({
  FEEDBACK_ENDPOINT: 'https://script.google.com/macros/s/TEST/exec',
  FEEDBACK_SECRET: 'test-secret',
  FEEDBACK_ALLOWED_ORIGINS: `${ORIGIN},https://www.playneurotype.com`,
  ...over,
});

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}/api/feedback`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': '203.0.113.9', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const upstream = (body: unknown, status = 200) => vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));

async function call(req: Request, e: FeedbackEnv, fetcher: ReturnType<typeof upstream>) {
  const res = await handleFeedback(req, e, fetcher as unknown as typeof fetch);
  return { status: res.status, body: (await res.json()) as { ok: boolean; error?: string }, headers: res.headers };
}

describe('POST /api/feedback', () => {
  it('forwards a valid submission with the secret and only the stored fields', async () => {
    const f = upstream({ ok: true, status: 'created' });
    const r = await call(post(GOOD), env(), f);
    expect(r).toMatchObject({ status: 200, body: { ok: true } });
    expect(r.headers.get('cache-control')).toBe('no-store');
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://script.google.com/macros/s/TEST/exec');
    const sent = JSON.parse(String(init.body));
    expect(sent.secret).toBe('test-secret');
    expect(sent.record).toEqual({ ...GOOD, elapsedMs: undefined, website: undefined });
    expect(JSON.stringify(sent)).not.toContain('203.0.113.9'); // the IP never leaves the Worker
  });

  it('a retry that the backend already has is still a success', async () => {
    const r = await call(post(GOOD), env(), upstream({ ok: true, status: 'duplicate' }));
    expect(r).toMatchObject({ status: 200, body: { ok: true } });
  });

  it('rejects other methods, other origins and other content types', async () => {
    const f = upstream({ ok: true });
    expect((await call(new Request(`${ORIGIN}/api/feedback`), env(), f)).status).toBe(405);
    expect((await call(post(GOOD, { origin: 'https://evil.example' }), env(), f)).status).toBe(403);
    const noOrigin = new Request(`${ORIGIN}/api/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(GOOD) });
    expect((await call(noOrigin, env(), f)).status).toBe(403);
    expect((await call(post(GOOD, { 'content-type': 'text/plain' }), env(), f)).status).toBe(415);
    expect(f).not.toHaveBeenCalled();
  });

  it('accepts its own origin even when it is not in the list (local dev, previews)', async () => {
    const req = new Request('http://localhost:8787/api/feedback', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:8787' },
      body: JSON.stringify(GOOD),
    });
    expect((await call(req, env(), upstream({ ok: true }))).status).toBe(200);
  });

  it('rejects malformed JSON, invalid fields and oversized bodies without calling upstream', async () => {
    const f = upstream({ ok: true });
    expect(await call(post('{nope'), env(), f)).toMatchObject({ status: 400, body: { ok: false, error: 'invalid' } });
    expect((await call(post({ ...GOOD, rating: 9 }), env(), f)).status).toBe(400);
    expect((await call(post({ ...GOOD, comment: 'x'.repeat(9000) }), env(), f)).status).toBe(413);
    expect(f).not.toHaveBeenCalled();
  });

  it('drops spam silently: a 200, and nothing forwarded', async () => {
    const f = upstream({ ok: true });
    expect((await call(post({ ...GOOD, website: 'buy now' }), env(), f)).body).toEqual({ ok: true });
    expect((await call(post({ ...GOOD, elapsedMs: 50 }), env(), f)).body).toEqual({ ok: true });
    expect(f).not.toHaveBeenCalled();
  });

  it('rate limits per IP before reading the body', async () => {
    const limiter = { limit: vi.fn(async () => ({ success: false })) };
    const f = upstream({ ok: true });
    const r = await call(post(GOOD), env({ FEEDBACK_RATE_LIMITER: limiter }), f);
    expect(r).toMatchObject({ status: 429, body: { ok: false, error: 'rate_limited' } });
    expect(r.headers.get('retry-after')).toBe('60');
    expect(limiter.limit).toHaveBeenCalledWith({ key: 'feedback:203.0.113.9' });
    expect(f).not.toHaveBeenCalled();
  });

  it('is unavailable, not crashing, when secrets are missing', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await call(post(GOOD), env({ FEEDBACK_ENDPOINT: undefined }), upstream({ ok: true }));
    expect(r).toMatchObject({ status: 503, body: { ok: false, error: 'unavailable' } });
    quiet.mockRestore();
  });

  it('maps upstream failures to fixed codes and never passes their text through', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const cases: [unknown, number, string][] = [
      [{ ok: false, error: 'invalid' }, 400, 'invalid'],
      [{ ok: false, error: 'rate_limited' }, 429, 'rate_limited'],
      [{ ok: false, error: 'busy' }, 503, 'unavailable'],
      [{ ok: false, error: 'unauthorized' }, 502, 'unavailable'],
      [{ ok: false, error: 'server', detail: 'Exception: Sheet1 at line 42' }, 502, 'unavailable'],
      ['<!DOCTYPE html><title>Sign in - Google Accounts</title>', 502, 'unavailable'],
    ];
    for (const [body, status, error] of cases) {
      const r = await call(post(GOOD), env(), upstream(body));
      expect(r.status).toBe(status);
      expect(r.body).toEqual({ ok: false, error });
    }
    quiet.mockRestore();
  });

  it('times out or fails to connect as unavailable', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const dead = vi.fn(async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    });
    expect(await call(post(GOOD), env(), dead as never)).toMatchObject({ status: 504, body: { ok: false, error: 'unavailable' } });
    quiet.mockRestore();
  });
});

describe('worker routing', () => {
  const assets = { fetch: vi.fn(async () => new Response('asset')) };

  it('serves anything outside /api from the static assets', async () => {
    const res = await worker.fetch(new Request(`${ORIGIN}/index.html`), { ...env(), ASSETS: assets });
    expect(await res.text()).toBe('asset');
  });

  it('answers unknown /api paths with a JSON 404', async () => {
    const res = await worker.fetch(new Request(`${ORIGIN}/api/other`), { ...env(), ASSETS: assets });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ ok: false, error: 'not_found' });
  });
});
