/**
 * Sends the anonymous play counts described in events.ts. Production builds only: `npm run dev`
 * has no /api, so nothing is sent there. Failures are ignored; counting must never get in the
 * way of the game.
 */
import { browserStorage, sessionCount } from '../feedback/prompt';
import { deviceType } from '../feedback/submit';
import { APP_VERSION } from '../feedback/version';
import type { Config } from '../game/types';
import { feedbackMode } from '../feedback/useFeedbackPrompt';
import { MAX_ANSWERED, playedBucket, TRAFFIC_SOURCES, type EventType, type PlayEvent, type TrafficSource } from './events';

export const EVENT_URL = '/api/event';
const SOURCE_KEY = 'neurotype:source';

/** Short tags people put in links (`?utm_source=ig`) and the source each one means. */
const UTM_ALIASES: Record<string, TrafficSource> = {
  ig: 'instagram',
  fb: 'facebook',
  tt: 'tiktok',
  yt: 'youtube',
  hn: 'hackernews',
  ph: 'producthunt',
};

const SEARCH_HOSTS = ['bing.com', 'duckduckgo.com', 'yahoo.com', 'ecosia.org', 'baidu.com', 'search.brave.com', 'yandex.ru', 'yandex.com', 'naver.com'];

const isHost = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/**
 * Where this visit came from, from the page's query string and `document.referrer`. Returns
 * null for a link inside the site itself, so the caller keeps whatever the tab arrived with.
 */
export function classifySource(referrer: string, search: string, ownHost: string): TrafficSource | null {
  const utm = new URLSearchParams(search).get('utm_source')?.trim().toLowerCase();
  if (utm) {
    const named = UTM_ALIASES[utm] ?? (TRAFFIC_SOURCES as readonly string[]).find((s) => s === utm && s !== 'direct' && s !== 'other');
    if (named) return named as TrafficSource;
  }
  if (!referrer) return 'direct';
  // The Google app on Android sends an android-app:// referrer.
  if (referrer.startsWith('android-app://com.google.android.googlequicksearchbox')) return 'google';
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return 'other';
  }
  const own = ownHost.toLowerCase().replace(/^www\./, '');
  if (isHost(host, own)) return null;
  if (isHost(host, 'instagram.com')) return 'instagram';
  if (isHost(host, 'facebook.com') || isHost(host, 'fb.com') || isHost(host, 'fb.me') || isHost(host, 'messenger.com')) return 'facebook';
  if (isHost(host, 'tiktok.com')) return 'tiktok';
  if (isHost(host, 'youtube.com') || isHost(host, 'youtu.be')) return 'youtube';
  if (isHost(host, 'reddit.com') || isHost(host, 'redd.it')) return 'reddit';
  if (host === 'news.ycombinator.com') return 'hackernews';
  if (isHost(host, 'producthunt.com')) return 'producthunt';
  if (/(^|\.)google\.[a-z.]{2,}$/.test(host)) return 'google';
  if (SEARCH_HOSTS.some((d) => isHost(host, d))) return 'search';
  return 'other';
}

let tabSource: TrafficSource | null = null;

/** The source this tab arrived with. Kept in sessionStorage so a reload doesn't lose it. */
export function trafficSource(): TrafficSource {
  if (tabSource) return tabSource;
  let stored: string | null = null;
  try {
    stored = window.sessionStorage.getItem(SOURCE_KEY);
  } catch {
    /* blocked storage: classify every time */
  }
  const fresh = classifySource(document.referrer, window.location.search, window.location.hostname);
  const known = stored && (TRAFFIC_SOURCES as readonly string[]).includes(stored) ? (stored as TrafficSource) : null;
  // A new outside referrer or tag wins; an internal one keeps what the tab had.
  tabSource = fresh ?? known ?? 'direct';
  try {
    window.sessionStorage.setItem(SOURCE_KEY, tabSource);
  } catch {
    /* ignore */
  }
  return tabSource;
}

/** For tests. */
export function resetTrafficSource(): void {
  tabSource = null;
}

/** Damage mode has no Config: always ten untimed cards from every deck. */
export type Played = Config | 'damage';

/** Builds an event from the session's config. `finishedBefore` is null when storage is blocked. */
export function buildEvent(type: EventType, config: Played, finishedBefore: number | null, answered: number, source: TrafficSource, device = deviceType()): PlayEvent {
  const damage = config === 'damage';
  return {
    type,
    mode: damage ? 'damage' : feedbackMode(config),
    deck: damage ? 'mixed' : config.deck,
    // Rush (and so the daily) is always 60 seconds, whatever length is selected.
    length: damage ? 'count10' : config.mode === 'rush' ? 'time60' : config.length,
    device,
    source,
    played: playedBucket(finishedBefore),
    answered,
    version: APP_VERSION,
  };
}

export function sendEvent(event: PlayEvent, fetcher: typeof fetch = globalThis.fetch): void {
  try {
    // keepalive lets a finish event go out even if the tab closes right after the results.
    void fetcher(EVENT_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

const enabled = (): boolean => import.meta.env.PROD;

function finishedSoFar(): number | null {
  const storage = browserStorage();
  return storage.local ? sessionCount(storage) : null;
}

let lastStart: number | null = null;

/** Call when a game starts running. `startedAt` identifies the run, so pause/resume and re-renders send nothing more. */
export function trackStart(startedAt: number, config: Played): void {
  if (lastStart === startedAt) return;
  lastStart = startedAt;
  if (!enabled()) return;
  sendEvent(buildEvent('start', config, finishedSoFar(), 0, trafficSource()));
}

const finished = new WeakSet<object>();

/**
 * Call when a game reaches its results, after the feedback counter has counted it. Sends once
 * per finished state, and only when at least one question was answered.
 */
export function trackFinish(token: object, config: Played, answered: number): void {
  if (finished.has(token)) return;
  finished.add(token);
  if (answered < 1 || !enabled()) return;
  const soFar = finishedSoFar();
  // The feedback counter already includes this session.
  sendEvent(buildEvent('finish', config, soFar === null ? null : Math.max(0, soFar - 1), Math.min(answered, MAX_ANSWERED), trafficSource()));
}
