import { DECKS, findStructure, statKey } from '../anatomy/structures';
import type { StatsMap, StructureStats } from '../game/order';
import { bestScore, type Summary } from '../game/scoring';
import type { Config, QuestionRecord } from '../game/types';

const KEY = 'neurotype:v1';
const RECENT_LIMIT = 30;

export interface Best {
  value: number;
  label: string;
  at: number;
}

export interface RecentSession {
  at: number;
  config: Config;
  label: string;
}

export interface Settings {
  /** Weight question order toward structures missed in Recall. */
  adaptive: boolean;
}

export interface Progress {
  v: 1;
  config: Config;
  settings: Settings;
  stats: StatsMap;
  bests: Record<string, Best>;
  /** Rush: longest combo ever, per deck (independent of the best-score run). */
  combos: Record<string, number>;
  recent: RecentSession[];
}

export const DEFAULT_CONFIG: Config = { mode: 'practice', deck: 'lobes', length: 'time60' };

export function emptyProgress(): Progress {
  return { v: 1, config: DEFAULT_CONFIG, settings: { adaptive: true }, stats: {}, bests: {}, combos: {}, recent: [] };
}

function isConfig(c: unknown): c is Config {
  if (!c || typeof c !== 'object') return false;
  const x = c as Record<string, unknown>;
  return (x.mode === 'practice' || x.mode === 'recall' || x.mode === 'rush') && typeof x.deck === 'string' && x.deck in DECKS && (x.length === 'time60' || x.length === 'count10');
}

export function loadProgress(): Progress {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return emptyProgress();
    const p = JSON.parse(raw) as Partial<Progress>;
    if (p?.v !== 1) return emptyProgress();
    const base = emptyProgress();
    return {
      v: 1,
      config: isConfig(p.config) ? p.config : base.config,
      settings: { adaptive: typeof p.settings?.adaptive === 'boolean' ? p.settings.adaptive : true },
      stats: p.stats && typeof p.stats === 'object' ? p.stats : {},
      bests: p.bests && typeof p.bests === 'object' ? p.bests : {},
      combos: p.combos && typeof p.combos === 'object' ? p.combos : {},
      recent: Array.isArray(p.recent) ? p.recent.slice(0, RECENT_LIMIT) : [],
    };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(p: Progress): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Storage can be unavailable (private mode, quota). The game still works without it.
  }
}

export function clearProgress(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Rush is always 60 seconds, so its length setting is not part of the key. */
export function bestKey(c: Config): string {
  if (c.mode === 'rush') return `rush:${c.deck}`;
  return `${c.mode}:${c.deck}:${c.length}`;
}

function bump(st: StructureStats | undefined, r: QuestionRecord, now: number): StructureStats {
  const s = st ?? { seen: 0, firstTry: 0, correct: 0, skipped: 0, wrong: 0, correctMs: 0, lastSeen: 0 };
  const correct = r.outcome === 'correct';
  return {
    seen: s.seen + 1,
    firstTry: s.firstTry + (correct && r.wrong === 0 && r.hints === 0 ? 1 : 0),
    correct: s.correct + (correct ? 1 : 0),
    skipped: s.skipped + (r.outcome === 'skipped' ? 1 : 0),
    wrong: s.wrong + r.wrong,
    correctMs: s.correctMs + (correct ? r.latencyMs : 0),
    lastSeen: now,
  };
}

export interface SessionOutcome {
  progress: Progress;
  best: Best;
  previousBest: Best | null;
  isNewBest: boolean;
  /** Rush only: longest combo before this run, and whether this run beat it. */
  previousComboBest: number | null;
  isNewComboBest: boolean;
}

/**
 * Fold a finished session into stored progress. Recall and Rush (knowledge tests) update
 * per-structure stats; Practice (copying) does not.
 */
export function recordSession(p: Progress, config: Config, summary: Summary, records: QuestionRecord[], now: number): SessionOutcome {
  const stats = { ...p.stats };
  if (config.mode === 'recall' || config.mode === 'rush') {
    for (const r of records) {
      if (r.outcome === 'unfinished') continue;
      const s = findStructure(r.structureId);
      if (!s) continue;
      const k = statKey(s);
      stats[k] = bump(stats[k], r, now);
    }
  }
  const score = bestScore(config, summary);
  const key = bestKey(config);
  const previousBest = p.bests[key] ?? null;
  // A session with nothing completed never sets a best.
  const meaningful = summary.mode === 'practice' ? summary.completed > 0 : summary.identified > 0;
  const isNewBest = meaningful && (previousBest === null || score.value > previousBest.value);
  const best: Best = isNewBest ? { value: score.value, label: score.label, at: now } : (previousBest ?? { value: score.value, label: score.label, at: now });
  const bests = isNewBest ? { ...p.bests, [key]: best } : p.bests;
  const recent = [{ at: now, config, label: score.label }, ...p.recent].slice(0, RECENT_LIMIT);

  let combos = p.combos;
  let previousComboBest: number | null = null;
  let isNewComboBest = false;
  if (summary.mode === 'rush') {
    previousComboBest = p.combos[key] ?? null;
    isNewComboBest = summary.maxCombo > 0 && (previousComboBest === null || summary.maxCombo > previousComboBest);
    if (isNewComboBest) combos = { ...p.combos, [key]: summary.maxCombo };
  }

  return { progress: { ...p, stats, bests, combos, recent }, best, previousBest, isNewBest, previousComboBest, isNewComboBest };
}
