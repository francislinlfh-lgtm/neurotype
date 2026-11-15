// Runs the real apps-script/Code.gs in Node with in-memory stand-ins for the Google services
// it uses (SpreadsheetApp, LockService, CacheService, PropertiesService, ContentService,
// Utilities). Used by Code.test.ts and by scripts/mock-feedback-backend.mjs. Not deployed.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const CODE = readFileSync(new URL('./Code.gs', import.meta.url), 'utf8');

class FakeSheet {
  constructor(name) {
    this.name = name;
    this.cells = []; // rows of values
    this.formats = new Map(); // column -> number format
    this.frozen = 0;
  }
  getName() {
    return this.name;
  }
  getLastRow() {
    return this.cells.length;
  }
  getMaxRows() {
    return Math.max(1000, this.cells.length);
  }
  setFrozenRows(n) {
    this.frozen = n;
  }
  getRange(row, col, numRows = 1, numCols = 1) {
    const sheet = this;
    const range = {
      setValues(values) {
        values.forEach((v, i) => {
          const r = row - 1 + i;
          while (sheet.cells.length <= r) sheet.cells.push([]);
          v.forEach((cell, j) => {
            sheet.cells[r][col - 1 + j] = cell;
          });
        });
        return range;
      },
      setFontWeight() {
        return range;
      },
      setNumberFormat(fmt) {
        for (let c = col; c < col + numCols; c++) sheet.formats.set(c, fmt);
        return range;
      },
      createTextFinder(text) {
        let entire = false;
        const finder = {
          matchEntireCell(v) {
            entire = v;
            return finder;
          },
          findNext() {
            for (let r = row - 1; r < row - 1 + numRows; r++) {
              const v = String(sheet.cells[r]?.[col - 1] ?? '');
              if (entire ? v === text : v.includes(text)) return { getRow: () => r + 1 };
            }
            return null;
          },
        };
        return finder;
      },
    };
    return range;
  }
}

export function createAppsScript({ secret = 'test-secret', bound = true, lockAvailable = true } = {}) {
  const sheets = new Map();
  const cache = new Map();
  const props = new Map(secret ? [['FEEDBACK_SECRET', secret]] : []);
  const logs = [];
  const spreadsheet = {
    getSheetByName: (n) => sheets.get(n) ?? null,
    insertSheet: (n) => {
      const s = new FakeSheet(n);
      sheets.set(n, s);
      return s;
    },
  };
  let held = false;
  const lockState = { available: lockAvailable };

  const sandbox = {
    console: { error: (m) => logs.push(String(m)), warn: (m) => logs.push(String(m)), log: () => {} },
    JSON,
    Date,
    Math,
    Array,
    Object,
    Number,
    String,
    SpreadsheetApp: { getActiveSpreadsheet: () => (bound ? spreadsheet : null), flush: () => {} },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          if (!lockState.available || held) return false;
          held = true;
          return true;
        },
        releaseLock: () => {
          held = false;
        },
      }),
    },
    // Entries expire like the real CacheService (ttl in seconds).
    CacheService: {
      getScriptCache: () => ({
        get: (k) => {
          const e = cache.get(k);
          if (!e) return null;
          if (Date.now() > e.exp) {
            cache.delete(k);
            return null;
          }
          return e.v;
        },
        put: (k, v, ttl = 600) => void cache.set(k, { v: String(v), exp: Date.now() + ttl * 1000 }),
      }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text) => {
        const out = { text, mime: 'text/plain', setMimeType: (m) => ((out.mime = m), out), getContent: () => text };
        return out;
      },
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, text) => [...createHash(alg).update(text, 'utf8').digest()],
      base64Encode: (bytes) => Buffer.from(bytes).toString('base64'),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(CODE, sandbox, { filename: 'Code.gs' });

  return {
    /** Calls doPost the way Apps Script does, with the raw body; returns the parsed JSON reply. */
    post(body) {
      const raw = typeof body === 'string' ? body : JSON.stringify(body);
      return JSON.parse(sandbox.doPost({ postData: { contents: raw, type: 'application/json' } }).getContent());
    },
    get() {
      return JSON.parse(sandbox.doGet({}).getContent());
    },
    setup: () => sandbox.setup(),
    sheet: () => sheets.get('Feedback') ?? null,
    rows: () => (sheets.get('Feedback')?.cells ?? []).slice(1),
    header: () => sheets.get('Feedback')?.cells[0] ?? null,
    lock: lockState,
    cache,
    logs,
  };
}
