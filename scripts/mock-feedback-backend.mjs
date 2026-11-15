// Local stand-in for the Apps Script web app, for trying the feedback flow end to end with
// `wrangler dev` (see docs/feedback.md → Local testing). It runs the real apps-script/Code.gs
// against an in-memory sheet and answers the way Apps Script does: the POST gets a 302 to a
// one-time URL that returns the JSON.
//
//   node scripts/mock-feedback-backend.mjs            # listens on 127.0.0.1:8788
//
// Extra routes for testing (mock only):
//   GET /__rows               the rows written so far
//   GET /__mode?set=<mode>    ok | fail | html | slow | write-then-fail
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { createAppsScript } from '../apps-script/fake-google.mjs';

const PORT = Number(process.env.MOCK_PORT ?? 8788);
const app = createAppsScript({ secret: process.env.FEEDBACK_SECRET ?? 'local-dev-secret' });
const results = new Map();
let mode = 'ok';

const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'content-type': type });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (req.method === 'GET' && url.pathname === '/__rows') return send(res, 200, app.rows());
    if (req.method === 'GET' && url.pathname === '/__mode') {
      mode = url.searchParams.get('set') ?? mode;
      return send(res, 200, { mode });
    }
    if (req.method === 'GET' && url.pathname === '/echo') {
      const token = url.searchParams.get('t');
      const out = results.get(token);
      results.delete(token);
      return out ? send(res, 200, out) : send(res, 404, 'gone', 'text/plain');
    }
    if (req.method === 'POST' && url.pathname === '/exec') {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        if (mode === 'html') return send(res, 200, '<!DOCTYPE html><title>Sign in - Google Accounts</title>', 'text/html');
        if (mode === 'fail') return send(res, 200, { ok: false, error: 'server' });
        const finish = () => {
          const out = app.post(raw);
          if (mode === 'write-then-fail') return send(res, 200, '<!DOCTYPE html><title>Error</title>', 'text/html');
          const token = randomUUID();
          results.set(token, out);
          res.writeHead(302, { location: `http://127.0.0.1:${PORT}/echo?t=${token}` });
          res.end();
        };
        if (mode === 'slow') setTimeout(finish, 30_000);
        else finish();
      });
      return;
    }
    send(res, 404, 'not found', 'text/plain');
  })
  .listen(PORT, '127.0.0.1', () => console.log(`mock Apps Script on http://127.0.0.1:${PORT}/exec`));
