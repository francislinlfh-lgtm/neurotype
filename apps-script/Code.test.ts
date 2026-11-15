import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper, no type declarations
import { createAppsScript } from './fake-google.mjs';

const ID = '3f1c2a9e-8b7d-4c3e-9a1b-2c3d4e5f6a7b';
const record = {
  id: ID,
  rating: 4,
  purpose: 'medical_school',
  improvements: ['learning', 'bugs'],
  comment: 'Loving it so far',
  mode: 'recall',
  session: 6,
  device: 'tablet',
  source: 'automatic',
  version: '1.0.0+abc1234',
};
const body = (patch: Record<string, unknown> = {}, secret = 'test-secret') => ({ secret, record: { ...record, ...patch } });
const uuid = (n: number) => `3f1c2a9e-8b7d-4c3e-9a1b-${String(n).padStart(12, '0')}`;

describe('Code.gs doPost', () => {
  it('creates the Feedback sheet with the agreed header and appends one row', () => {
    const app = createAppsScript();
    expect(app.post(body())).toEqual({ ok: true, status: 'created' });
    expect(app.header()).toEqual([
      'Timestamp (UTC)',
      'Feedback ID',
      'Rating',
      'Primary Purpose',
      'Improvement Categories',
      'Written Feedback',
      'Game Mode',
      'Session Number',
      'Device Type',
      'Submission Source',
      'App Version',
    ]);
    const [row] = app.rows();
    expect(row[0]).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/); // server time, UTC
    expect(row.slice(1)).toEqual([ID, 4, 'Medical school', 'Learning effectiveness, Bugs / technical issues', 'Loving it so far', 'recall', 6, 'tablet', 'automatic modal', '1.0.0+abc1234']);
    expect(app.sheet().frozen).toBe(1);
    expect(app.sheet().formats.get(6)).toBe('@'); // written feedback stays plain text
  });

  it('is idempotent: the same Feedback ID never makes a second row', () => {
    const app = createAppsScript();
    expect(app.post(body())).toEqual({ ok: true, status: 'created' });
    expect(app.post(body())).toEqual({ ok: true, status: 'duplicate' });
    expect(app.post(body({ comment: 'changed after a timeout' }))).toEqual({ ok: true, status: 'duplicate' });
    expect(app.rows()).toHaveLength(1);
  });

  it('accepts a rating-only submission', () => {
    const app = createAppsScript();
    expect(app.post(body({ purpose: null, improvements: [], comment: '' }))).toEqual({ ok: true, status: 'created' });
    expect(app.rows()[0].slice(3, 6)).toEqual(['', '', '']);
  });

  it('stores formula-like input as text', () => {
    const app = createAppsScript();
    for (const [i, comment] of ['=IMPORTXML("http://x","//a")', '+1+1', '-2', '@SUM(A1)', '\t=1'].entries()) {
      app.post(body({ id: uuid(i + 1), comment: `${comment}` }));
    }
    const comments = app.rows().map((r: unknown[]) => r[5]);
    expect(comments).toEqual(["'=IMPORTXML(\"http://x\",\"//a\")", "'+1+1", "'-2", "'@SUM(A1)", "'=1"]);
  });

  it('drops control characters but keeps line breaks', () => {
    const app = createAppsScript();
    app.post(body({ comment: 'line one\nline\u0007 two\u0000' }));
    expect(app.rows()[0][5]).toBe('line one\nline two');
  });

  it('rejects a wrong or missing secret before touching the sheet', () => {
    const app = createAppsScript();
    expect(app.post(body({}, 'wrong-secret'))).toEqual({ ok: false, error: 'unauthorized' });
    expect(app.post({ record })).toEqual({ ok: false, error: 'unauthorized' });
    expect(app.sheet()).toBeNull();
  });

  it('refuses to run until the secret property is set', () => {
    const app = createAppsScript({ secret: '' });
    expect(app.post(body())).toEqual({ ok: false, error: 'not_configured' });
  });

  it.each([
    ['malformed JSON', '{"secret":'],
    ['an array', '[]'],
    ['a huge body', JSON.stringify({ secret: 'test-secret', record, pad: 'x'.repeat(9000) })],
  ])('rejects %s', (_, raw) => {
    const app = createAppsScript();
    expect(app.post(raw)).toEqual({ ok: false, error: 'invalid' });
  });

  it.each([
    ['rating 0', { rating: 0 }],
    ['rating 7', { rating: 7 }],
    ['unknown purpose', { purpose: 'boredom' }],
    ['unknown category', { improvements: ['speed'] }],
    ['comment over 1,000 characters', { comment: 'y'.repeat(1001) }],
    ['bad id', { id: '1234' }],
    ['unknown device', { device: 'fridge' }],
    ['unknown source', { source: 'spam' }],
    ['unknown mode', { mode: 'arcade' }],
  ])('validates server-side: rejects %s', (_, patch) => {
    const app = createAppsScript();
    expect(app.post(body(patch))).toEqual({ ok: false, error: 'invalid' });
    expect(app.rows()).toHaveLength(0);
  });

  it('accepts the same written comment once in ten minutes', () => {
    const app = createAppsScript();
    expect(app.post(body({ id: uuid(1), comment: 'This is the exact same text' }))).toEqual({ ok: true, status: 'created' });
    expect(app.post(body({ id: uuid(2), comment: '  this is the EXACT same   text ' }))).toEqual({ ok: true, status: 'duplicate' });
    expect(app.rows()).toHaveLength(1);
    // Short comments ("ok", "nice") are common and never deduplicated.
    app.post(body({ id: uuid(3), comment: 'nice' }));
    app.post(body({ id: uuid(4), comment: 'nice' }));
    expect(app.rows()).toHaveLength(3);
  });

  it('caps rows per minute across everyone', () => {
    const app = createAppsScript();
    for (let i = 1; i <= 30; i++) expect(app.post(body({ id: uuid(i), comment: '' })).ok).toBe(true);
    expect(app.post(body({ id: uuid(31), comment: '' }))).toEqual({ ok: false, error: 'rate_limited' });
    expect(app.rows()).toHaveLength(30);
  });

  it('answers busy when the lock is held, and writes nothing', () => {
    const app = createAppsScript({ lockAvailable: false });
    expect(app.post(body())).toEqual({ ok: false, error: 'busy' });
    expect(app.sheet()).toBeNull();
  });

  it('hides internal errors behind a generic code', () => {
    const app = createAppsScript({ bound: false });
    expect(app.post(body())).toEqual({ ok: false, error: 'server' });
    expect(app.logs.join('\n')).toContain('must be bound');
  });

  it('GET returns nothing from the sheet', () => {
    const app = createAppsScript();
    app.post(body());
    expect(app.get()).toEqual({ ok: false, error: 'method' });
  });
});
