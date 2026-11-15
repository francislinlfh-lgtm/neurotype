/**
 * The Worker in front of the static site. wrangler.jsonc routes only /api/* here
 * (`run_worker_first`); every other request is served straight from the built assets and
 * never runs this code.
 */
import { handleEvent, type EventEnv } from './events';
import { handleFeedback, type FeedbackEnv } from './feedback';

interface Env extends FeedbackEnv, EventEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/feedback') return handleFeedback(request, env);
    if (pathname === '/api/event') return handleEvent(request, env);
    if (pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ ok: false, error: 'not_found' }), {
        status: 404,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
