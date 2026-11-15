import { describe, expect, it, vi } from 'vitest';
import { validateEvent } from './events';
import { buildEvent, classifySource, EVENT_URL, sendEvent } from './track';

const HOST = 'playneurotype.com';

describe('classifySource', () => {
  it.each([
    ['https://l.instagram.com/?u=x', 'instagram'],
    ['https://www.instagram.com/', 'instagram'],
    ['https://m.facebook.com/', 'facebook'],
    ['https://lm.facebook.com/l.php', 'facebook'],
    ['https://www.tiktok.com/', 'tiktok'],
    ['https://youtu.be/abc', 'youtube'],
    ['https://www.reddit.com/r/WebGames/', 'reddit'],
    ['https://out.reddit.com/t3_x', 'reddit'],
    ['https://news.ycombinator.com/item?id=1', 'hackernews'],
    ['https://www.producthunt.com/posts/neurotype', 'producthunt'],
    ['https://www.google.com/', 'google'],
    ['https://www.google.co.in/', 'google'],
    ['android-app://com.google.android.googlequicksearchbox/', 'google'],
    ['https://www.bing.com/', 'search'],
    ['https://duckduckgo.com/', 'search'],
    ['https://drtreatmen-neuro.netlify.app/', 'other'],
    ['https://notgoogle.example/', 'other'],
    ['', 'direct'],
  ])('%s → %s', (referrer, expected) => {
    expect(classifySource(referrer, '', HOST)).toBe(expected);
  });

  it('prefers a utm_source tag, including short aliases', () => {
    expect(classifySource('', '?utm_source=reddit', HOST)).toBe('reddit');
    expect(classifySource('https://www.google.com/', '?utm_source=IG', HOST)).toBe('instagram');
    expect(classifySource('', '?utm_source=hn&utm_medium=post', HOST)).toBe('hackernews');
  });

  it('ignores tags that name nothing on the list', () => {
    expect(classifySource('', '?utm_source=newsletter', HOST)).toBe('direct');
    expect(classifySource('', '?utm_source=direct', HOST)).toBe('direct');
    expect(classifySource('https://www.reddit.com/', '?utm_source=other', HOST)).toBe('reddit');
  });

  it('returns null for links inside the site, so the tab keeps its source', () => {
    expect(classifySource('https://playneurotype.com/', '', HOST)).toBeNull();
    expect(classifySource('https://www.playneurotype.com/', '', HOST)).toBeNull();
    expect(classifySource('https://playneurotype.com/', '', 'www.playneurotype.com')).toBeNull();
  });
});

describe('buildEvent', () => {
  it('describes the session without anything identifying', () => {
    const e = buildEvent('finish', { mode: 'recall', deck: 'deep', length: 'count10' }, 3, 10, 'reddit', 'desktop');
    expect(e).toMatchObject({ type: 'finish', mode: 'recall', deck: 'deep', length: 'count10', device: 'desktop', source: 'reddit', played: '2-4', answered: 10 });
    expect(Object.keys(e).sort()).toEqual(['answered', 'deck', 'device', 'length', 'mode', 'played', 'source', 'type', 'version']);
    expect(validateEvent(e).ok).toBe(true);
  });

  it('reports rush as 60 seconds and tells the daily and reviews apart', () => {
    expect(buildEvent('start', { mode: 'rush', deck: 'lobes', length: 'count10' }, 0, 0, 'direct', 'mobile')).toMatchObject({ mode: 'rush', length: 'time60' });
    expect(buildEvent('start', { mode: 'rush', deck: 'lobes', length: 'time60', daily: true }, 0, 0, 'direct', 'mobile').mode).toBe('daily');
    expect(buildEvent('start', { mode: 'recall', deck: 'lobes', length: 'count10', review: ['x'] }, null, 0, 'direct', 'mobile')).toMatchObject({ mode: 'review', played: 'unknown' });
  });
});

describe('sendEvent', () => {
  it('posts JSON to /api/event with keepalive and no credentials', () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    const e = buildEvent('start', { mode: 'practice', deck: 'gyri', length: 'time60' }, 0, 0, 'direct', 'desktop');
    sendEvent(e, fetcher as unknown as typeof fetch);
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(EVENT_URL);
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit' });
    expect(JSON.parse(init.body as string)).toEqual(e);
  });

  it('swallows network errors and thrown fetches', async () => {
    const e = buildEvent('start', { mode: 'practice', deck: 'gyri', length: 'time60' }, 0, 0, 'direct', 'desktop');
    expect(() => sendEvent(e, (async () => Promise.reject(new Error('offline'))) as unknown as typeof fetch)).not.toThrow();
    expect(() =>
      sendEvent(e, (() => {
        throw new Error('no fetch');
      }) as unknown as typeof fetch),
    ).not.toThrow();
    await Promise.resolve();
  });
});
