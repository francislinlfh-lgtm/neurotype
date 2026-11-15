import { describe, expect, it } from 'vitest';
import { playedBucket, validateEvent } from './events';

const GOOD = {
  type: 'finish',
  mode: 'rush',
  deck: 'lobes',
  length: 'time60',
  device: 'mobile',
  source: 'instagram',
  played: '0',
  answered: 14,
  version: '1.0.0+a36c9f3',
};

describe('validateEvent', () => {
  it('accepts a well-formed finish and start', () => {
    expect(validateEvent(GOOD)).toEqual({ ok: true, event: GOOD });
    expect(validateEvent({ ...GOOD, type: 'start', answered: 0 }).ok).toBe(true);
  });

  it.each([
    ['type', 'end'],
    ['mode', 'zen'],
    ['deck', 'nuclei'],
    ['length', 'time30'],
    ['device', 'watch'],
    ['source', 'twitter'],
    ['played', '3'],
    ['version', 'x'.repeat(41)],
    ['version', '1.0 beta'],
  ])('refuses a bad %s', (field, value) => {
    expect(validateEvent({ ...GOOD, [field]: value }).ok).toBe(false);
  });

  it('refuses answer counts that are not whole, small and consistent with the type', () => {
    for (const answered of [-1, 1.5, 501, '3', null]) expect(validateEvent({ ...GOOD, answered }).ok).toBe(false);
    expect(validateEvent({ ...GOOD, answered: 0 }).ok).toBe(false); // a finish needs an answer
    expect(validateEvent({ ...GOOD, type: 'start', answered: 2 }).ok).toBe(false); // a start has none
  });

  it('refuses extra fields, so nothing else can be smuggled in', () => {
    expect(validateEvent({ ...GOOD, id: 'abc' }).ok).toBe(false);
    expect(validateEvent({ ...GOOD, email: 'a@b.c' }).ok).toBe(false);
  });

  it('refuses non-objects', () => {
    for (const v of [null, [], 'x', 3]) expect(validateEvent(v).ok).toBe(false);
  });
});

describe('playedBucket', () => {
  it('groups counts coarsely', () => {
    expect([0, 1, 2, 4, 5, 9, 10, 250].map(playedBucket)).toEqual(['0', '1', '2-4', '2-4', '5-9', '5-9', '10+', '10+']);
  });
  it('is unknown without storage', () => {
    expect(playedBucket(null)).toBe('unknown');
    expect(playedBucket(-1)).toBe('unknown');
  });
});
