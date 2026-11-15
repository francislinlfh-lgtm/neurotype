import { MAX_BODY_BYTES, validatePayload, type FeedbackResponse } from '../src/feedback/fields';

/** The Workers rate limiting binding (approximate, per Cloudflare location). */
export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface FeedbackEnv {
  /** Rate limiter binding from wrangler.jsonc. Missing in unit tests. */
  FEEDBACK_RATE_LIMITER?: RateLimit;
  /** Secret: the Apps Script web app's /exec URL. */
  FEEDBACK_ENDPOINT?: string;
  /** Secret: shared with the Apps Script, so it only accepts rows from this Worker. */
  FEEDBACK_SECRET?: string;
  /** Plain var: comma-separated origins allowed to post, besides the Worker's own origin. */
  FEEDBACK_ALLOWED_ORIGINS?: string;
}

/** How long to wait for Apps Script before giving up. The browser waits a little longer. */
export const UPSTREAM_TIMEOUT_MS = 20_000;

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

function reply(status: number, body: FeedbackResponse, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });
}

/** Logs a fixed code only: never the payload, the IP or upstream error text. */
function log(code: string): void {
  console.error(`feedback: ${code}`);
}

/** The Origin header must be the site itself or one of FEEDBACK_ALLOWED_ORIGINS (also used by /api/event). */
export function allowedOrigin(request: Request, env: Pick<FeedbackEnv, 'FEEDBACK_ALLOWED_ORIGINS'>): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  const allowed = new Set((env.FEEDBACK_ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean));
  allowed.add(new URL(request.url).origin);
  return allowed.has(origin);
}

/** Reads at most `limit` bytes of the body; returns null when it is longer. */
export async function readBody(request: Request, limit: number): Promise<string | null> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > limit) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

/**
 * POST /api/feedback. Checks the request, then forwards the cleaned record to the Apps Script
 * web app server to server (so the browser never talks to Google and never sees the secret).
 */
export async function handleFeedback(request: Request, env: FeedbackEnv, fetcher: typeof fetch = fetch): Promise<Response> {
  if (request.method !== 'POST') return reply(405, { ok: false, error: 'invalid' }, { allow: 'POST' });
  if (!allowedOrigin(request, env)) return reply(403, { ok: false, error: 'invalid' });
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return reply(415, { ok: false, error: 'invalid' });

  // Rate limit before doing any work. The IP is only a counter key: it is never stored or sent on.
  if (env.FEEDBACK_RATE_LIMITER) {
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const { success } = await env.FEEDBACK_RATE_LIMITER.limit({ key: `feedback:${ip}` });
    if (!success) return reply(429, { ok: false, error: 'rate_limited' }, { 'retry-after': '60' });
  }

  const text = await readBody(request, MAX_BODY_BYTES);
  if (text === null) return reply(413, { ok: false, error: 'invalid' });
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return reply(400, { ok: false, error: 'invalid' });
  }

  const checked = validatePayload(data);
  if (!checked.ok) return reply(400, { ok: false, error: 'invalid' });
  // Honeypot or impossibly fast: answer like a success and store nothing.
  if (checked.spam) return reply(200, { ok: true });

  if (!env.FEEDBACK_ENDPOINT || !env.FEEDBACK_SECRET) {
    log('not configured');
    return reply(503, { ok: false, error: 'unavailable' });
  }

  let upstream: Response;
  try {
    upstream = await fetcher(env.FEEDBACK_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.FEEDBACK_SECRET, record: checked.record }),
      // Apps Script answers a POST with a 302 to a one-time URL holding the result.
      redirect: 'follow',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    log('upstream unreachable or timed out');
    return reply(504, { ok: false, error: 'unavailable' });
  }

  let result: unknown;
  try {
    result = JSON.parse(await upstream.text());
  } catch {
    // An HTML page (sign-in screen, error page): the deployment's access setting or URL is wrong.
    log(`upstream sent non-JSON (HTTP ${upstream.status})`);
    return reply(502, { ok: false, error: 'unavailable' });
  }

  const r = result as { ok?: unknown; error?: unknown };
  if (r.ok === true) return reply(200, { ok: true });
  switch (r.error) {
    case 'invalid':
      return reply(400, { ok: false, error: 'invalid' });
    case 'rate_limited':
      return reply(429, { ok: false, error: 'rate_limited' }, { 'retry-after': '60' });
    case 'busy':
      return reply(503, { ok: false, error: 'unavailable' });
    default:
      log(`upstream refused (${typeof r.error === 'string' ? r.error.slice(0, 40) : 'unknown'})`);
      return reply(502, { ok: false, error: 'unavailable' });
  }
}
