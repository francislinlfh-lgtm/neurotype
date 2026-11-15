import { EVENT_MAX_BYTES, validateEvent } from '../src/analytics/events';
import { allowedOrigin, readBody, type FeedbackEnv, type RateLimit } from './feedback';

/** The Workers Analytics Engine binding (writes are fire-and-forget). */
export interface AnalyticsDataset {
  writeDataPoint(point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void;
}

export interface EventEnv extends Pick<FeedbackEnv, 'FEEDBACK_ALLOWED_ORIGINS'> {
  /** Analytics Engine dataset `neurotype_plays` (wrangler.jsonc). Missing in unit tests. */
  PLAY_EVENTS?: AnalyticsDataset;
  /** Rate limiter binding from wrangler.jsonc. Missing in unit tests. */
  EVENT_RATE_LIMITER?: RateLimit;
}

const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

function reply(status: number, extra: Record<string, string> = {}): Response {
  return new Response(null, { status, headers: { ...HEADERS, ...extra } });
}

/** Cloudflare's two-letter country for the request ("XX" unknown, "T1" Tor), never the IP. */
function country(request: Request): string {
  const c = (request as Request & { cf?: { country?: unknown } }).cf?.country;
  return typeof c === 'string' && /^[A-Z0-9]{2}$/.test(c) ? c : 'unknown';
}

/**
 * POST /api/event: one anonymous play count. Answers 204 with no body when it's stored, and a
 * bare status code otherwise; the browser never reads the answer.
 *
 * Column layout in the dataset (keep it stable: queries use these positions):
 * blob1 type · blob2 mode · blob3 deck · blob4 length · blob5 device · blob6 source ·
 * blob7 played · blob8 country · blob9 version · double1 1 (one event) · double2 answered ·
 * index1 type
 */
export async function handleEvent(request: Request, env: EventEnv): Promise<Response> {
  if (request.method !== 'POST') return reply(405, { allow: 'POST' });
  if (!allowedOrigin(request, env)) return reply(403);
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return reply(415);

  // The IP is only a counter key: it is never stored or written to the dataset.
  if (env.EVENT_RATE_LIMITER) {
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const { success } = await env.EVENT_RATE_LIMITER.limit({ key: `event:${ip}` });
    if (!success) return reply(429, { 'retry-after': '60' });
  }

  const text = await readBody(request, EVENT_MAX_BYTES);
  if (text === null) return reply(413);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return reply(400);
  }
  const checked = validateEvent(data);
  if (!checked.ok) return reply(400);

  if (!env.PLAY_EVENTS) {
    console.error('event: PLAY_EVENTS binding missing');
    return reply(503);
  }
  const e = checked.event;
  env.PLAY_EVENTS.writeDataPoint({
    indexes: [e.type],
    blobs: [e.type, e.mode, e.deck, e.length, e.device, e.source, e.played, country(request), e.version],
    doubles: [1, e.answered],
  });
  return reply(204);
}
