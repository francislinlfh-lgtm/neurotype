/**
 * The feedback form's fields and their validation. Shared by the browser (to build the
 * payload) and the Worker (to check it again before anything leaves Cloudflare). The Apps
 * Script backend has its own copy of these rules, because it runs outside this bundle.
 */

export const PURPOSES = [
  { key: 'studying', label: 'Studying neuroscience / neuroanatomy' },
  { key: 'medical_school', label: 'Medical school' },
  { key: 'fun', label: 'Just for fun' },
  { key: 'social_media', label: 'Saw it on social media' },
  { key: 'other', label: 'Other' },
] as const;

export const IMPROVEMENTS = [
  { key: 'gameplay', label: 'Gameplay' },
  { key: 'difficulty', label: 'Difficulty' },
  { key: 'learning', label: 'Learning effectiveness' },
  { key: 'visual', label: 'Visual design' },
  { key: 'bugs', label: 'Bugs / technical issues' },
  { key: 'content', label: 'More content' },
  { key: 'other', label: 'Other' },
] as const;

export type Purpose = (typeof PURPOSES)[number]['key'];
export type Improvement = (typeof IMPROVEMENTS)[number]['key'];

export const MODES = ['practice', 'recall', 'rush', 'daily', 'review'] as const;
export const DEVICES = ['mobile', 'tablet', 'desktop'] as const;
export const SOURCES = ['automatic', 'manual'] as const;

export type FeedbackMode = (typeof MODES)[number];
export type DeviceType = (typeof DEVICES)[number];
export type FeedbackSource = (typeof SOURCES)[number];

export const COMMENT_MAX = 1000;
/** A human has to pick a rating and press send; anything faster is a script. */
export const MIN_FILL_MS = 1000;
/** Upper bound on the request body the Worker will read. */
export const MAX_BODY_BYTES = 8 * 1024;

/** What the browser sends to /api/feedback. */
export interface FeedbackPayload {
  /** UUID v4, made in the browser. It is both the Feedback ID and the idempotency key. */
  id: string;
  rating: number;
  purpose: Purpose | null;
  improvements: Improvement[];
  comment: string;
  mode: FeedbackMode;
  session: number;
  device: DeviceType;
  source: FeedbackSource;
  version: string;
  /** Milliseconds between opening the form and sending it (spam check, never stored). */
  elapsedMs: number;
  /** Honeypot: a hidden field people never fill in (spam check, never stored). */
  website: string;
}

/** The part of a submission that is forwarded and stored. */
export type FeedbackRecord = Omit<FeedbackPayload, 'elapsedMs' | 'website'>;

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const VERSION = /^[0-9A-Za-z.+-]{1,40}$/;

const keysOf = <T extends readonly { key: string }[]>(list: T) => new Set(list.map((x) => x.key));
const PURPOSE_KEYS = keysOf(PURPOSES);
const IMPROVEMENT_KEYS = keysOf(IMPROVEMENTS);

export type Validation = { ok: true; record: FeedbackRecord; spam: boolean } | { ok: false; reason: string };

/**
 * Checks a decoded JSON body field by field. Unknown fields are ignored, never copied.
 * `spam` is true for a filled honeypot or an impossibly fast form: the Worker answers those
 * as if they succeeded and stores nothing, so a bot learns nothing from the response.
 */
export function validatePayload(input: unknown): Validation {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, reason: 'not an object' };
  const x = input as Record<string, unknown>;

  if (typeof x.id !== 'string' || !UUID_V4.test(x.id)) return { ok: false, reason: 'id' };
  if (typeof x.rating !== 'number' || !Number.isInteger(x.rating) || x.rating < 1 || x.rating > 5) return { ok: false, reason: 'rating' };

  let purpose: Purpose | null = null;
  if (x.purpose !== null && x.purpose !== undefined) {
    if (typeof x.purpose !== 'string' || !PURPOSE_KEYS.has(x.purpose)) return { ok: false, reason: 'purpose' };
    purpose = x.purpose as Purpose;
  }

  const improvements: Improvement[] = [];
  if (x.improvements !== undefined) {
    if (!Array.isArray(x.improvements) || x.improvements.length > IMPROVEMENTS.length) return { ok: false, reason: 'improvements' };
    for (const k of x.improvements) {
      if (typeof k !== 'string' || !IMPROVEMENT_KEYS.has(k)) return { ok: false, reason: 'improvements' };
      if (!improvements.includes(k as Improvement)) improvements.push(k as Improvement);
    }
  }

  let comment = '';
  if (x.comment !== undefined && x.comment !== null) {
    if (typeof x.comment !== 'string') return { ok: false, reason: 'comment' };
    comment = x.comment.replace(/\r\n?/g, '\n').trim();
    if ([...comment].length > COMMENT_MAX) return { ok: false, reason: 'comment' };
  }

  if (typeof x.mode !== 'string' || !(MODES as readonly string[]).includes(x.mode)) return { ok: false, reason: 'mode' };
  if (typeof x.session !== 'number' || !Number.isInteger(x.session) || x.session < 0 || x.session > 1_000_000) return { ok: false, reason: 'session' };
  if (typeof x.device !== 'string' || !(DEVICES as readonly string[]).includes(x.device)) return { ok: false, reason: 'device' };
  if (typeof x.source !== 'string' || !(SOURCES as readonly string[]).includes(x.source)) return { ok: false, reason: 'source' };
  if (typeof x.version !== 'string' || !VERSION.test(x.version)) return { ok: false, reason: 'version' };

  const elapsed = typeof x.elapsedMs === 'number' && Number.isFinite(x.elapsedMs) ? x.elapsedMs : 0;
  const honeypot = typeof x.website === 'string' ? x.website : '';
  const spam = honeypot.length > 0 || elapsed < MIN_FILL_MS;

  return {
    ok: true,
    spam,
    record: {
      id: x.id,
      rating: x.rating,
      purpose,
      improvements,
      comment,
      mode: x.mode as FeedbackMode,
      session: x.session,
      device: x.device as DeviceType,
      source: x.source as FeedbackSource,
      version: x.version,
    },
  };
}

/** What /api/feedback answers. `error` is one of a few fixed codes, never an internal message. */
export type FeedbackResponse = { ok: true } | { ok: false; error: 'invalid' | 'rate_limited' | 'unavailable' };
