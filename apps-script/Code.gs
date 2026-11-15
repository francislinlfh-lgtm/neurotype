/**
 * @OnlyCurrentDoc
 *
 * Neurotype feedback backend: appends one row per submission to the "Feedback" sheet of the
 * spreadsheet this script is bound to. See docs/feedback.md for setup.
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

    var record = validate_(body.record);
    if (!record) return respond_({ ok: false, error: 'invalid' });

    var lock = LockService.getScriptLock();
    if (!lock.tryLock(LIMITS.lockWaitMs)) return respond_({ ok: false, error: 'busy' });
    try {
      var sheet = getSheet_();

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

      var row = [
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

/** Run once from the editor: creates the Feedback sheet and asks for authorization. */
function setup() {
  getSheet_();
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
