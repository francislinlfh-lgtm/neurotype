/**
 * @OnlyCurrentDoc
 *
 * Neurotype feedback backend: appends one row per submission to the spreadsheet this script is
 * bound to. The current form ("did Neurotype help you learn?") goes to the "Improvement" sheet;
 * the earlier general form, still sent by pages loaded before the change, goes to "Feedback".
 * See docs/feedback.md for setup.
 *
 * Only the Neurotype Worker calls this web app. It posts {secret, record} server to server;
 * browsers never reach it directly. Every response is HTTP 200 (Apps Script cannot set status
 * codes), so the outcome is in the JSON body: {ok: true, status} or {ok: false, error}.
 *
 * Script properties (Project Settings → Script properties):
 *   FEEDBACK_SECRET  the same value as the Worker's FEEDBACK_SECRET secret (required)
 */

var SHEET_NAME = 'Feedback';
var HEADERS = [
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
];
// Columns kept as plain text, so nothing typed in them is ever read as a date or formula.
var TEXT_COLUMNS = [1, 2, 4, 5, 6, 7, 9, 10, 11];

var PURPOSES = {
  studying: 'Studying neuroscience / neuroanatomy',
  medical_school: 'Medical school',
  fun: 'Just for fun',
  social_media: 'Saw it on social media',
  other: 'Other',
};
var IMPROVEMENTS = {
  gameplay: 'Gameplay',
  difficulty: 'Difficulty',
  learning: 'Learning effectiveness',
  visual: 'Visual design',
  bugs: 'Bugs / technical issues',
  content: 'More content',
  other: 'Other',
};
// The improvement form (src/feedback/fields.ts has the same lists).
var IMPROVEMENT_SHEET = 'Improvement';
var IMPROVEMENT_HEADERS = [
  'Timestamp (UTC)',
  'Feedback ID',
  'Helped (1-5)',
  'Noticed',
  'Test Score Change',
  'Study Stage',
  'Written Feedback',
  'Days Since Start',
  'Regions Learned',
  'Regions Mastered',
  'First-Try Early (%)',
  'First-Try Recent (%)',
  'Answers Counted',
  'Game Mode',
  'Session Number',
  'Device Type',
  'Submission Source',
  'App Version',
];
var IMPROVEMENT_TEXT_COLUMNS = [1, 2, 4, 5, 6, 7, 14, 16, 17, 18];
var HELPED = ['not at all', 'a little', 'somewhat', 'a lot', 'hugely'];
var NOTICED = {
  faster: 'I name structures faster',
  longer: 'I remember them for longer',
  confidence: 'neuroanatomy feels less scary',
  class: 'class tests, vivas or spotters',
  qbank: 'question banks or previous-year questions',
  exam: 'a university or entrance exam',
  none: 'not yet',
};
var SCORE_CHANGES = {
  up_lot: 'went up a lot',
  up_little: 'went up a little',
  same: 'about the same',
  down: 'went down',
  no_test: 'no anatomy test since I started',
  unsure: 'not sure',
};
var STAGES = {
  mbbs1: 'MBBS 1st year',
  mbbs_later: 'MBBS 2nd year or later',
  pg_prep: 'Intern / NEET-PG or INI-CET prep',
  usmle: 'USMLE or MCAT prep',
  neuro: 'Neuroscience or psychology student',
  other: 'Other',
};

var MODES = ['practice', 'recall', 'rush', 'daily', 'review'];
var DEVICES = ['mobile', 'tablet', 'desktop'];
var SOURCES = { automatic: 'automatic modal', manual: 'manual' };

var LIMITS = {
  comment: 1000,
  body: 8192,
  /** Rows accepted per minute across everyone: a backstop behind the Worker's per-IP limit. */
  perMinute: 30,
  /** The same written comment is accepted once in this window (seconds). */
  duplicateWindow: 600,
  lockWaitMs: 10000,
};

var UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
var VERSION = /^[0-9A-Za-z.+-]{1,40}$/;

function doPost(e) {
  try {
    var body = parseBody_(e);
    if (!body) return respond_({ ok: false, error: 'invalid' });

    var secret = PropertiesService.getScriptProperties().getProperty('FEEDBACK_SECRET');
    if (!secret) return respond_({ ok: false, error: 'not_configured' });
    if (typeof body.secret !== 'string' || !safeEqual_(body.secret, secret)) return respond_({ ok: false, error: 'unauthorized' });

    var improvement = !!(body.record && typeof body.record === 'object' && Object.prototype.hasOwnProperty.call(body.record, 'helped'));
    var record = improvement ? validateImprovement_(body.record) : validate_(body.record);
    if (!record) return respond_({ ok: false, error: 'invalid' });

    var lock = LockService.getScriptLock();
    if (!lock.tryLock(LIMITS.lockWaitMs)) return respond_({ ok: false, error: 'busy' });
    try {
      var sheet = improvement ? getImprovementSheet_() : getSheet_();

      // Idempotency: the Feedback ID is the browser's idempotency key, so a retry of a
      // submission that was already written finds its row and adds nothing. Checked under the
      // lock against the sheet itself, so it holds however the retries are timed.
      if (idExists_(sheet, record.id)) return respond_({ ok: true, status: 'duplicate' });

      var cache = CacheService.getScriptCache();
      var bucket = 'rate:' + Math.floor(Date.now() / 60000);
      var count = Number(cache.get(bucket) || '0');
      if (count >= LIMITS.perMinute) return respond_({ ok: false, error: 'rate_limited' });

      var textKey = null;
      if (record.comment.length >= 10) {
        textKey = 'text:' + digest_(record.comment.toLowerCase().replace(/\s+/g, ' '));
        if (cache.get(textKey)) return respond_({ ok: true, status: 'duplicate' });
      }

      var row = improvement ? improvementRow_(record) : [
        new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
        record.id,
        record.rating,
        record.purpose ? PURPOSES[record.purpose] : '',
        record.improvements
          .map(function (k) {
            return IMPROVEMENTS[k];
          })
          .join(', '),
        record.comment,
        record.mode,
        record.session,
        record.device,
        SOURCES[record.source],
        record.version,
      ].map(asText_);
      sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length).setValues([row]);
      SpreadsheetApp.flush();

      cache.put(bucket, String(count + 1), 120);
      if (textKey) cache.put(textKey, '1', LIMITS.duplicateWindow);
      return respond_({ ok: true, status: 'created' });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    // Details go to the script's execution log only, never into the response.
    console.error('feedback doPost failed: ' + (err && err.stack ? err.stack : err));
    return respond_({ ok: false, error: 'server' });
  }
}

/** The endpoint never returns sheet contents; GET just says this is the wrong method. */
function doGet() {
  return respond_({ ok: false, error: 'method' });
}

/** Run once from the editor: creates both sheets and asks for authorization. */
function setup() {
  getSheet_();
  getImprovementSheet_();
  if (!PropertiesService.getScriptProperties().getProperty('FEEDBACK_SECRET')) {
    console.warn('Set the FEEDBACK_SECRET script property before deploying.');
  }
}

function parseBody_(e) {
  if (!e || !e.postData || typeof e.postData.contents !== 'string') return null;
  if (e.postData.contents.length > LIMITS.body) return null;
  try {
    var body = JSON.parse(e.postData.contents);
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch (err) {
    return null;
  }
}

/** Server-side copy of the rules in src/feedback/fields.ts. Returns null when anything is off. */
function validate_(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  if (typeof r.id !== 'string' || !UUID_V4.test(r.id)) return null;
  if (typeof r.rating !== 'number' || r.rating % 1 !== 0 || r.rating < 1 || r.rating > 5) return null;

  var purpose = null;
  if (r.purpose !== null && r.purpose !== undefined) {
    if (typeof r.purpose !== 'string' || !Object.prototype.hasOwnProperty.call(PURPOSES, r.purpose)) return null;
    purpose = r.purpose;
  }

  var improvements = [];
  if (r.improvements !== undefined) {
    if (!Array.isArray(r.improvements) || r.improvements.length > Object.keys(IMPROVEMENTS).length) return null;
    for (var i = 0; i < r.improvements.length; i++) {
      var k = r.improvements[i];
      if (typeof k !== 'string' || !Object.prototype.hasOwnProperty.call(IMPROVEMENTS, k)) return null;
      if (improvements.indexOf(k) === -1) improvements.push(k);
    }
  }

  var comment = '';
  if (r.comment !== undefined && r.comment !== null) {
    if (typeof r.comment !== 'string') return null;
    comment = r.comment.replace(/\r\n?/g, '\n').trim();
    if (Array.from(comment).length > LIMITS.comment) return null;
  }

  if (typeof r.mode !== 'string' || MODES.indexOf(r.mode) === -1) return null;
  if (typeof r.session !== 'number' || r.session % 1 !== 0 || r.session < 0 || r.session > 1000000) return null;
  if (typeof r.device !== 'string' || DEVICES.indexOf(r.device) === -1) return null;
  if (typeof r.source !== 'string' || !Object.prototype.hasOwnProperty.call(SOURCES, r.source)) return null;
  if (typeof r.version !== 'string' || !VERSION.test(r.version)) return null;

  return {
    id: r.id,
    rating: r.rating,
    purpose: purpose,
    improvements: improvements,
    comment: comment,
    mode: r.mode,
    session: r.session,
    device: r.device,
    source: r.source,
    version: r.version,
  };
}

function isInt_(v, min, max) {
  return typeof v === 'number' && v % 1 === 0 && v >= min && v <= max;
}

function intOrNull_(v, min, max) {
  return v === null || isInt_(v, min, max);
}

/** Server-side copy of the improvement-form rules in src/feedback/fields.ts. Null when anything is off. */
function validateImprovement_(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  if (typeof r.id !== 'string' || !UUID_V4.test(r.id)) return null;
  if (!isInt_(r.helped, 1, 5)) return null;

  var noticed = [];
  if (r.noticed !== undefined) {
    if (!Array.isArray(r.noticed) || r.noticed.length > Object.keys(NOTICED).length) return null;
    for (var i = 0; i < r.noticed.length; i++) {
      var k = r.noticed[i];
      if (typeof k !== 'string' || !Object.prototype.hasOwnProperty.call(NOTICED, k)) return null;
      if (noticed.indexOf(k) === -1) noticed.push(k);
    }
  }
  var scoreChange = null;
  if (r.scoreChange !== null && r.scoreChange !== undefined) {
    if (typeof r.scoreChange !== 'string' || !Object.prototype.hasOwnProperty.call(SCORE_CHANGES, r.scoreChange)) return null;
    scoreChange = r.scoreChange;
  }
  var stage = null;
  if (r.stage !== null && r.stage !== undefined) {
    if (typeof r.stage !== 'string' || !Object.prototype.hasOwnProperty.call(STAGES, r.stage)) return null;
    stage = r.stage;
  }

  var p = r.progress;
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  if (!intOrNull_(p.daysSinceStart, 0, 10000) || !isInt_(p.learned, 0, 500) || !isInt_(p.mastered, 0, 500)) return null;
  if (!intOrNull_(p.firstTryEarly, 0, 100) || !intOrNull_(p.firstTryRecent, 0, 100) || !isInt_(p.answers, 0, 10000000)) return null;

  var comment = '';
  if (r.comment !== undefined && r.comment !== null) {
    if (typeof r.comment !== 'string') return null;
    comment = r.comment.replace(/\r\n?/g, '\n').trim();
    if (Array.from(comment).length > LIMITS.comment) return null;
  }
  if (typeof r.mode !== 'string' || MODES.indexOf(r.mode) === -1) return null;
  if (typeof r.session !== 'number' || r.session % 1 !== 0 || r.session < 0 || r.session > 1000000) return null;
  if (typeof r.device !== 'string' || DEVICES.indexOf(r.device) === -1) return null;
  if (typeof r.source !== 'string' || !Object.prototype.hasOwnProperty.call(SOURCES, r.source)) return null;
  if (typeof r.version !== 'string' || !VERSION.test(r.version)) return null;

  return {
    id: r.id,
    helped: r.helped,
    noticed: noticed,
    scoreChange: scoreChange,
    stage: stage,
    comment: comment,
    progress: {
      daysSinceStart: p.daysSinceStart,
      learned: p.learned,
      mastered: p.mastered,
      firstTryEarly: p.firstTryEarly,
      firstTryRecent: p.firstTryRecent,
      answers: p.answers,
    },
    mode: r.mode,
    session: r.session,
    device: r.device,
    source: r.source,
    version: r.version,
  };
}

function improvementRow_(record) {
  var blank = function (v) {
    return v === null ? '' : v;
  };
  return [
    new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    record.id,
    record.helped + ' · ' + HELPED[record.helped - 1],
    record.noticed
      .map(function (k) {
        return NOTICED[k];
      })
      .join(', '),
    record.scoreChange ? SCORE_CHANGES[record.scoreChange] : '',
    record.stage ? STAGES[record.stage] : '',
    record.comment,
    blank(record.progress.daysSinceStart),
    record.progress.learned,
    record.progress.mastered,
    blank(record.progress.firstTryEarly),
    blank(record.progress.firstTryRecent),
    record.progress.answers,
    record.mode,
    record.session,
    record.device,
    SOURCES[record.source],
    record.version,
  ].map(asText_);
}

/**
 * Formula injection guard: a value starting with = + - @ (or a tab or carriage return) is
 * stored with a leading apostrophe, which Sheets treats as "this is text". Control
 * characters other than newlines are dropped.
 */
function asText_(value) {
  if (typeof value !== 'string') return value;
  var clean = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  return /^[=+\-@\t\r]/.test(clean) ? "'" + clean : clean;
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('This script must be bound to the feedback spreadsheet (Extensions → Apps Script).');
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    var rows = sheet.getMaxRows();
    TEXT_COLUMNS.forEach(function (c) {
      sheet.getRange(1, c, rows, 1).setNumberFormat('@');
    });
  }
  return sheet;
}

function getImprovementSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('This script must be bound to the feedback spreadsheet (Extensions → Apps Script).');
  var sheet = ss.getSheetByName(IMPROVEMENT_SHEET) || ss.insertSheet(IMPROVEMENT_SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, IMPROVEMENT_HEADERS.length).setValues([IMPROVEMENT_HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    var rows = sheet.getMaxRows();
    IMPROVEMENT_TEXT_COLUMNS.forEach(function (c) {
      sheet.getRange(1, c, rows, 1).setNumberFormat('@');
    });
  }
  return sheet;
}

function idExists_(sheet, id) {
  var last = sheet.getLastRow();
  if (last < 2) return false;
  return sheet.getRange(2, 2, last - 1, 1).createTextFinder(id).matchEntireCell(true).findNext() !== null;
}

function digest_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(bytes);
}

/** Compares without stopping at the first difference. */
function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function respond_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
