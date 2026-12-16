/**
 * Anonymous play counts. The browser sends one small event when a game starts (the first
 * keystroke) and one when it finishes with at least one answer. The Worker checks it again and
 * adds it to a Workers Analytics Engine dataset. Shared by the browser and the Worker.
 *
 * Nothing here identifies a person or a browser: there is no ID, every text field comes from a
 * short fixed list, and the only number besides the answer count is a coarse bucket. The Worker
 * adds the visitor's country (from Cloudflare), never the IP address.
 */

export const EVENT_TYPES = ['start', 'finish'] as const;
export const EVENT_MODES = ['practice', 'recall', 'rush', 'daily', 'review', 'damage'] as const;
/** `mixed`: damage mode, whose cards come from every deck. */
export const EVENT_DECKS = ['lobes', 'gyri', 'sulci', 'deep', 'tracts', 'mixed'] as const;
export const EVENT_LENGTHS = ['time60', 'count10'] as const;
export const EVENT_DEVICES = ['mobile', 'tablet', 'desktop'] as const;
/**
 * Where the visit came from: a `utm_source` tag on the link when it names one of these,
 * otherwise the site in the referrer. In-app browsers often send no referrer, so some social
 * visits land in `direct`.
 */
export const TRAFFIC_SOURCES = [
  'instagram',
  'facebook',
  'tiktok',
  'youtube',
  'reddit',
  'hackernews',
  'producthunt',
  'google',
  'search',
  'direct',
  'other',
] as const;
/** How many sessions this browser had finished before this one. `unknown`: storage is blocked. */
export const PLAYED_BUCKETS = ['0', '1', '2-4', '5-9', '10+', 'unknown'] as const;

export type EventType = (typeof EVENT_TYPES)[number];
export type EventMode = (typeof EVENT_MODES)[number];
export type EventDeck = (typeof EVENT_DECKS)[number];
export type EventLength = (typeof EVENT_LENGTHS)[number];
export type EventDevice = (typeof EVENT_DEVICES)[number];
export type TrafficSource = (typeof TRAFFIC_SOURCES)[number];
export type PlayedBucket = (typeof PLAYED_BUCKETS)[number];

/** Upper bound on the request body the Worker will read. A real event is about 200 bytes. */
export const EVENT_MAX_BYTES = 1024;
/** No session gets near this many answers; anything above it is not from the game. */
export const MAX_ANSWERED = 500;

/** What the browser sends to /api/event. */
export interface PlayEvent {
  type: EventType;
  mode: EventMode;
  deck: EventDeck;
  length: EventLength;
  device: EventDevice;
  source: TrafficSource;
  played: PlayedBucket;
  /** Questions answered (correct, skipped or missed). Always 0 on `start`. */
  answered: number;
  version: string;
}

export function playedBucket(finishedBefore: number | null): PlayedBucket {
  if (finishedBefore === null || !Number.isFinite(finishedBefore) || finishedBefore < 0) return 'unknown';
  if (finishedBefore === 0) return '0';
  if (finishedBefore === 1) return '1';
  if (finishedBefore < 5) return '2-4';
  if (finishedBefore < 10) return '5-9';
  return '10+';
}

const VERSION = /^[0-9A-Za-z.+-]{1,40}$/;
const FIELDS = ['type', 'mode', 'deck', 'length', 'device', 'source', 'played', 'answered', 'version'];

const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

export type EventCheck = { ok: true; event: PlayEvent } | { ok: false; reason: string };

/** Accepts exactly the fields above, each from its list. Anything else is refused whole. */
export function validateEvent(data: unknown): EventCheck {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { ok: false, reason: 'shape' };
  const x = data as Record<string, unknown>;
  for (const k of Object.keys(x)) if (!FIELDS.includes(k)) return { ok: false, reason: `unknown field ${k.slice(0, 20)}` };
  if (!oneOf(EVENT_TYPES, x.type)) return { ok: false, reason: 'type' };
  if (!oneOf(EVENT_MODES, x.mode)) return { ok: false, reason: 'mode' };
  if (!oneOf(EVENT_DECKS, x.deck)) return { ok: false, reason: 'deck' };
  if (!oneOf(EVENT_LENGTHS, x.length)) return { ok: false, reason: 'length' };
  if (!oneOf(EVENT_DEVICES, x.device)) return { ok: false, reason: 'device' };
  if (!oneOf(TRAFFIC_SOURCES, x.source)) return { ok: false, reason: 'source' };
  if (!oneOf(PLAYED_BUCKETS, x.played)) return { ok: false, reason: 'played' };
  const answered = x.answered;
  if (typeof answered !== 'number' || !Number.isInteger(answered) || answered < 0 || answered > MAX_ANSWERED) return { ok: false, reason: 'answered' };
  // A start has no answers yet; a finish is only sent with at least one.
  if ((x.type === 'start') !== (answered === 0)) return { ok: false, reason: 'answered' };
  if (typeof x.version !== 'string' || !VERSION.test(x.version)) return { ok: false, reason: 'version' };
  return {
    ok: true,
    event: {
      type: x.type,
      mode: x.mode,
      deck: x.deck,
      length: x.length,
      device: x.device,
      source: x.source,
      played: x.played,
      answered,
      version: x.version,
    },
  };
}
