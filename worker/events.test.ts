import { describe, expect, it, vi } from 'vitest';
import { handleEvent, type AnalyticsDataset, type EventEnv } from './events';
import worker from './index';

const ORIGIN = 'https://playneurotype.com';
const GOOD = {
  type: 'finish',
  mode: 'daily',
  deck: 'deep',
  length: 'time60',
  device: 'mobile',
  source: 'reddit',
  played: '2-4',
  answered: 12,
  version: '1.0.0+a36c9f3',
};

function dataset() {
  const points: Parameters<AnalyticsDataset['writeDataPoint']>[0][] = [];
  return { points, ds: { writeDataPoint: vi.fn((p) => void points.push(p)) } satisfies AnalyticsDataset };
}

const env = (over: Partial<EventEnv> = {}): EventEnv => ({
  FEEDBACK_ALLOWED_ORIGINS: `${ORIGIN},https://www.playneurotype.com`,
  ...over,
});

function post(body: unknown, headers: Record<string, string> = {}, cf?: Record<string, unknown>): Request {
  const req = new Request(`${ORIGIN}/api/event`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': '203.0.113.9', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  if (cf) Object.defineProperty(req, 'cf', { value: cf });
  return req;
}

describe('handleEvent', () => {
  it('stores a valid event in the fixed column layout, with the country and no IP', async () => {
    const { points, ds } = dataset();
    const res = await handleEvent(post(GOOD, {}, { country: 'IN' }), env({ PLAY_EVENTS: ds }));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(points).toEqual([
      {
        indexes: ['finish'],
        blobs: ['finish', 'daily', 'deep', 'time60', 'mobile', 'reddit', '2-4', 'IN', '1.0.0+a36c9f3'],
        doubles: [1, 12],
      },
    ]);
    expect(JSON.stringify(points)).not.toContain('203.0.113.9');
  });

  it('writes "unknown" when Cloudflare gives no usable country', async () => {
    const { points, ds } = dataset();
    await handleEvent(post(GOOD), env({ PLAY_EVENTS: ds }));
    await handleEvent(post(GOOD, {}, { country: 'India' }), env({ PLAY_EVENTS: ds }));
    expect(points.map((p) => p.blobs?.[7])).toEqual(['unknown', 'unknown']);
  });

  it('accepts the www origin and refuses other sites and missing origins', async () => {
    const { ds } = dataset();
    expect((await handleEvent(post(GOOD, { origin: 'https://www.playneurotype.com' }), env({ PLAY_EVENTS: ds }))).status).toBe(204);
    expect((await handleEvent(post(GOOD, { origin: 'https://drtreatmen-neuro.netlify.app' }), env({ PLAY_EVENTS: ds }))).status).toBe(403);
    const noOrigin = new Request(`${ORIGIN}/api/event`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(GOOD) });
    expect((await handleEvent(noOrigin, env({ PLAY_EVENTS: ds }))).status).toBe(403);
  });

  it('refuses other methods and content types', async () => {
    const get = await handleEvent(new Request(`${ORIGIN}/api/event`), env());
    expect(get.status).toBe(405);
    expect(get.headers.get('allow')).toBe('POST');
    expect((await handleEvent(post(GOOD, { 'content-type': 'text/plain' }), env())).status).toBe(415);
  });

  it('refuses bodies that are too big, not JSON or not a valid event, and stores nothing', async () => {
    const { points, ds } = dataset();
    const e = env({ PLAY_EVENTS: ds });
    expect((await handleEvent(post({ ...GOOD, version: 'x'.repeat(2000) }), e)).status).toBe(413);
    expect((await handleEvent(post('{"type":'), e)).status).toBe(400);
    expect((await handleEvent(post({ ...GOOD, deck: 'nuclei' }), e)).status).toBe(400);
    expect((await handleEvent(post({ ...GOOD, ip: '1.2.3.4' }), e)).status).toBe(400);
    expect(points).toEqual([]);
  });

  it('rate-limits per IP before reading the body', async () => {
    const { points, ds } = dataset();
    const limit = vi.fn(async () => ({ success: false }));
    const res = await handleEvent(post(GOOD), env({ PLAY_EVENTS: ds, EVENT_RATE_LIMITER: { limit } }));
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect(limit).toHaveBeenCalledWith({ key: 'event:203.0.113.9' });
    expect(points).toEqual([]);
  });

  it('answers 503 when the dataset binding is missing', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await handleEvent(post(GOOD), env())).status).toBe(503);
    spy.mockRestore();
  });

  it('is routed by the Worker at /api/event', async () => {
    const { points, ds } = dataset();
    const assets = { fetch: vi.fn(async () => new Response('asset')) };
    const res = await worker.fetch(post(GOOD), { ...env({ PLAY_EVENTS: ds }), ASSETS: assets });
    expect(res.status).toBe(204);
    expect(points).toHaveLength(1);
    expect(assets.fetch).not.toHaveBeenCalled();
  });
});
