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

// ── Improvement form (current) ──────────────────────────────────────────────────────────
// The form asks whether Neurotype is helping people learn, rather than what they'd change:
// how much it helped, where they noticed it, and whether a real test score moved. The
// browser adds an anonymous summary of in-game progress, so self-report can be compared
// with what the game measured.

/** "How much has neurotype helped you learn neuroanatomy?" 1–5. */
export const HELPED_LABELS = ['not at all', 'a little', 'somewhat', 'a lot', 'hugely'] as const;

export const NOTICED = [
  { key: 'faster', label: 'I name structures faster' },
  { key: 'longer', label: 'I remember them for longer' },
  { key: 'confidence', label: 'neuroanatomy feels less scary' },
  { key: 'class', label: 'class tests, vivas or spotters' },
  { key: 'qbank', label: 'question banks or previous-year questions' },
  { key: 'exam', label: 'a university or entrance exam' },
  { key: 'none', label: 'not yet' },
] as const;

export const SCORE_CHANGES = [
  { key: 'up_lot', label: 'went up a lot' },
  { key: 'up_little', label: 'went up a little' },
  { key: 'same', label: 'about the same' },
  { key: 'down', label: 'went down' },
  { key: 'no_test', label: 'no anatomy test since I started' },
  { key: 'unsure', label: 'not sure' },
] as const;

export const STAGES = [
  { key: 'mbbs1', label: 'MBBS 1st year' },
  { key: 'mbbs_later', label: 'MBBS 2nd year or later' },
  { key: 'pg_prep', label: 'Intern / NEET-PG or INI-CET prep' },
  { key: 'usmle', label: 'USMLE or MCAT prep' },
  { key: 'neuro', label: 'Neuroscience or psychology student' },
  { key: 'other', label: 'Other' },
] as const;

export type Noticed = (typeof NOTICED)[number]['key'];
export type ScoreChange = (typeof SCORE_CHANGES)[number]['key'];
export type StudyStage = (typeof STAGES)[number]['key'];

/** What the game measured, sent with the answers. No identifiers: counts and percentages only. */
export interface ProgressSnapshot {
  /** Days since this browser first finished a session (null if unknown). */
  daysSinceStart: number | null;
  /** Regions at the learned or mastered stage of spaced review, and mastered alone. */
  learned: number;
  mastered: number;
  /** First-try accuracy (%) over the first 40 graded answers ever, and over the latest 40 (null until there are enough). */
  firstTryEarly: number | null;
  firstTryRecent: number | null;
  /** Graded answers counted in recall, rush and reviews. */
  answers: number;
}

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

/** The improvement form, as the browser sends it. */
export interface ImprovementPayload {
  id: string;
  helped: number;
  noticed: Noticed[];
  scoreChange: ScoreChange | null;
  stage: StudyStage | null;
  comment: string;
  progress: ProgressSnapshot;
  mode: FeedbackMode;
  session: number;
  device: DeviceType;
  source: FeedbackSource;
  version: string;
  elapsedMs: number;
  website: string;
}

export type ImprovementRecord = Omit<ImprovementPayload, 'elapsedMs' | 'website'>;

/** The earlier, general form. Still accepted from pages loaded before the change. */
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

export type Validation = { ok: true; record: FeedbackRecord | ImprovementRecord; spam: boolean } | { ok: false; reason: string };

const NOTICED_KEYS = keysOf(NOTICED);
const SCORE_KEYS = keysOf(SCORE_CHANGES);
const STAGE_KEYS = keysOf(STAGES);

const intIn = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const intOrNull = (v: unknown, min: number, max: number) => v === null || intIn(v, min, max);

function validateSnapshot(p: unknown): ProgressSnapshot | null {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  const x = p as Record<string, unknown>;
  if (!intOrNull(x.daysSinceStart, 0, 10_000) || !intIn(x.learned, 0, 500) || !intIn(x.mastered, 0, 500)) return null;
  if (!intOrNull(x.firstTryEarly, 0, 100) || !intOrNull(x.firstTryRecent, 0, 100) || !intIn(x.answers, 0, 10_000_000)) return null;
  return {
    daysSinceStart: x.daysSinceStart as number | null,
    learned: x.learned,
    mastered: x.mastered,
    firstTryEarly: x.firstTryEarly as number | null,
    firstTryRecent: x.firstTryRecent as number | null,
    answers: x.answers,
  };
}

/** Comment, mode, session, device, source and version: the same rules in both forms. */
function validateCommon(x: Record<string, unknown>): { ok: true; comment: string } | { ok: false; reason: string } {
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
  return { ok: true, comment };
}

function validateImprovement(x: Record<string, unknown>, spam: boolean): Validation {
  if (!intIn(x.helped, 1, 5)) return { ok: false, reason: 'helped' };
  const noticed: Noticed[] = [];
  if (x.noticed !== undefined) {
    if (!Array.isArray(x.noticed) || x.noticed.length > NOTICED.length) return { ok: false, reason: 'noticed' };
    for (const k of x.noticed) {
      if (typeof k !== 'string' || !NOTICED_KEYS.has(k)) return { ok: false, reason: 'noticed' };
      if (!noticed.includes(k as Noticed)) noticed.push(k as Noticed);
    }
  }
  let scoreChange: ScoreChange | null = null;
  if (x.scoreChange !== null && x.scoreChange !== undefined) {
    if (typeof x.scoreChange !== 'string' || !SCORE_KEYS.has(x.scoreChange)) return { ok: false, reason: 'scoreChange' };
    scoreChange = x.scoreChange as ScoreChange;
  }
  let stage: StudyStage | null = null;
  if (x.stage !== null && x.stage !== undefined) {
    if (typeof x.stage !== 'string' || !STAGE_KEYS.has(x.stage)) return { ok: false, reason: 'stage' };
    stage = x.stage as StudyStage;
  }
  const progress = validateSnapshot(x.progress);
  if (!progress) return { ok: false, reason: 'progress' };
  const common = validateCommon(x);
  if (!common.ok) return common;
  return {
    ok: true,
    spam,
    record: {
      id: x.id as string,
      helped: x.helped,
      noticed,
      scoreChange,
      stage,
      comment: common.comment,
      progress,
      mode: x.mode as FeedbackMode,
      session: x.session as number,
      device: x.device as DeviceType,
      source: x.source as FeedbackSource,
      version: x.version as string,
    },
  };
}

/** True for a record from the improvement form. */
export function isImprovement(r: FeedbackRecord | ImprovementRecord): r is ImprovementRecord {
  return 'helped' in r;
}

/**
 * Checks a decoded JSON body field by field. Unknown fields are ignored, never copied.
 * `spam` is true for a filled honeypot or an impossibly fast form: the Worker answers those
 * as if they succeeded and stores nothing, so a bot learns nothing from the response.
 */
export function validatePayload(input: unknown): Validation {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, reason: 'not an object' };
  const x = input as Record<string, unknown>;

  if (typeof x.id !== 'string' || !UUID_V4.test(x.id)) return { ok: false, reason: 'id' };
  if ('helped' in x) {
    const elapsed = typeof x.elapsedMs === 'number' && Number.isFinite(x.elapsedMs) ? x.elapsedMs : 0;
    const honeypot = typeof x.website === 'string' ? x.website : '';
    return validateImprovement(x, honeypot.length > 0 || elapsed < MIN_FILL_MS);
  }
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
