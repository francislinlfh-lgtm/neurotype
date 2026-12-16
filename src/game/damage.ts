import { LESIONS, type Lesion } from '../anatomy/lesions';
import { DECKS, findStructure, type Structure } from '../anatomy/structures';
import type { ViewId } from '../anatomy/views';
import { acceptedAnswers, judge, normalize } from './answer';
import { CATALOG } from './catalog';

/**
 * Damage mode: a symptom is described, and the player names or taps the region whose damage
 * causes it. Ten cards a round, no clock, two tries each. It trains a different link from
 * recall (what a region does, not what it looks like), so it keeps its own record and never
 * moves a region's stats or its spaced-review schedule.
 */
export const ROUND = 10;
export const MAX_TRIES = 2;
/** A missed card comes back once, this many cards later. */
export const COMEBACK = 3;
/** Cards answered wrong last time that a round brings back, at most. */
const WEAK_PER_ROUND = 4;

export interface LesionStat {
  seen: number;
  /** Times it was right on the first try. */
  right: number;
  last: number;
  /** Right on the first try the last time it was asked. */
  ok: boolean;
}
export type LesionStats = Record<string, LesionStat>;

const BY_ID = new Map(LESIONS.map((l) => [l.id, l]));
export const lesionById = (id: string): Lesion | undefined => BY_ID.get(id);

const structure = (id: string): Structure => {
  const s = findStructure(id);
  if (!s) throw new Error(`lesions: unknown structure "${id}"`);
  return s;
};

export const targetOf = (l: Lesion): Structure => structure(l.target);
export const titleOf = (l: Lesion): string => l.title ?? targetOf(l).name;
/** Atlas parcels lit with the answer. Every lit structure is drawn on the target's figure. */
export const litParcels = (l: Lesion): string[] => [...(l.lit ?? [l.target]).flatMap((id) => [...structure(id).parcels]), ...(l.litParcels ?? [])];

/** Every way to write an entry of `broad` or `near`: a structure's accepted answers, or the plain name. */
const spellings = (entry: string): string[] => {
  const s = findStructure(entry);
  return s ? [s.name, ...s.aliases] : [entry];
};

export type DamageVerdict =
  | { kind: 'empty' }
  | { kind: 'correct' }
  /** Right neighbourhood: no try used. */
  | { kind: 'broad' }
  | { kind: 'near' }
  | { kind: 'wrong'; named?: string }
  /** Names nothing the game knows: no try used. */
  | { kind: 'unknown' }
  /** A tap on a part of the figure the game has no name for. */
  | { kind: 'unnamed' };

/** Judge an answer with recall's rules (aliases, typos, never a typo of something else). */
export function judgeLesion(input: string, l: Lesion): DamageVerdict {
  const guess = normalize(input);
  if (!guess) return { kind: 'empty' };
  const target = targetOf(l);
  const accepted = (l.accept ?? []).map(structure);
  if (accepted.some((s) => acceptedAnswers(s).includes(guess))) return { kind: 'correct' };

  const nudge = (entries: readonly string[] | undefined, hint: string) => (entries ?? []).flatMap((e) => spellings(e).map((answer) => ({ answer, hint })));
  const card: Structure = {
    ...target,
    aliases: [...target.aliases, ...accepted.flatMap((s) => [s.name, ...s.aliases]), ...(l.also ?? [])],
    related: [...nudge(l.broad, 'broad'), ...nudge(l.near, 'near')],
  };
  const names = new Set(accepted.map((s) => s.name));
  const v = judge(
    input,
    card,
    CATALOG.filter((s) => !names.has(s.name)),
  );
  if (v.kind === 'empty' || v.kind === 'correct') return { kind: v.kind };
  if (v.kind === 'related') return { kind: v.hint === 'broad' ? 'broad' : 'near' };
  if (!v.namedOther) return { kind: 'unknown' };
  return v.named ? { kind: 'wrong', named: v.named } : { kind: 'wrong' };
}

/**
 * Parcels whose region the game teaches on a different figure, by structure id. Without these a
 * tap would mean the whole lobe, or nothing. The inflated figures only teach sulci, so most of
 * their gyri are here.
 */
const ELSEWHERE: Record<string, string> = {
  bankssts: 'superior-temporal-sulcus',
  inferiorparietal: 'angular-gyrus',
  insula: 'insula',
  superiorfrontal: 'superior-frontal-gyrus',
  superiorparietal: 'superior-parietal-lobule',
  transversetemporal: 'transverse-temporal-gyrus',
  G_precentral: 'precentral-gyrus',
  G_postcentral: 'postcentral-gyrus',
  G_front_sup: 'superior-frontal-gyrus',
  G_front_middle: 'middle-frontal-gyrus',
  'G_front_inf-Opercular': 'pars-opercularis',
  'G_front_inf-Triangul': 'pars-triangularis',
  'G_front_inf-Orbital': 'pars-orbitalis',
  G_orbital: 'lateral-orbitofrontal-cortex',
  'S_orbital-H_Shaped': 'lateral-orbitofrontal-cortex',
  S_orbital_lateral: 'lateral-orbitofrontal-cortex',
  S_front_middle: 'frontal-lobe',
  G_and_S_frontomargin: 'frontal-lobe',
  G_and_S_transv_frontopol: 'frontal-lobe',
  G_parietal_sup: 'superior-parietal-lobule',
  'G_pariet_inf-Supramar': 'supramarginal-gyrus',
  'S_interm_prim-Jensen': 'parietal-lobe',
  G_and_S_paracentral: 'paracentral-lobule',
  'G_temp_sup-Lateral': 'superior-temporal-gyrus',
  'G_temp_sup-Plan_polar': 'temporal-lobe',
  S_temporal_transverse: 'temporal-lobe',
  G_temporal_middle: 'middle-temporal-gyrus',
  G_temporal_inf: 'inferior-temporal-gyrus',
  'S_oc-temp_lat': 'temporal-lobe',
  'G_oc-temp_lat-fusifor': 'fusiform-gyrus',
  G_occipital_sup: 'occipital-lobe',
  G_occipital_middle: 'occipital-lobe',
  G_and_S_occipital_inf: 'occipital-lobe',
  S_oc_middle_and_Lunatus: 'occipital-lobe',
  S_oc_sup_and_transversal: 'occipital-lobe',
  S_occipital_ant: 'occipital-lobe',
  Pole_occipital: 'occipital-lobe',
};

/**
 * The region a tap on a parcel means: the answer, if the parcel is lit with it; otherwise the
 * most specific region there. Null where the game has no name for it.
 */
export function tapped(l: Lesion, view: ViewId, parcel: string): string | null {
  if (litParcels(l).includes(parcel)) return targetOf(l).name;
  const here = (s: Structure) => s.view === view && s.parcels.includes(parcel);
  let best: Structure | null = null;
  for (const deck of Object.values(DECKS)) for (const s of deck.structures) if (here(s) && (!best || s.parcels.length < best.parcels.length)) best = s;
  // A structure this broad is a lobe: prefer the region taught on another figure.
  const elsewhere = ELSEWHERE[parcel];
  return (elsewhere && (!best || DECKS.lobes.structures.includes(best)) ? structure(elsewhere).name : best?.name) ?? null;
}

/** What damage to a named region would do, when a card covers it. */
export function signOf(name: string): string | null {
  const has = (ids: readonly string[]) => ids.some((id) => structure(id).name === name);
  return (LESIONS.find((l) => has([l.target])) ?? LESIONS.find((l) => has(l.lit ?? [])))?.sign ?? null;
}

// ── Dealing ────────────────────────────────────────────────────────────────────────────

function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: readonly T[], rnd: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** A round: some cards missed last time, then ones never seen, then the longest unseen. Shuffled. */
export function dealRound(stats: LesionStats, seed: number, size = ROUND): string[] {
  const rnd = random(seed);
  const oldest = (a: Lesion, b: Lesion) => stats[a.id]!.last - stats[b.id]!.last;
  const weak = LESIONS.filter((l) => stats[l.id] && !stats[l.id]!.ok).sort(oldest);
  const unseen = shuffle(LESIONS.filter((l) => !stats[l.id]), rnd);
  const known = LESIONS.filter((l) => stats[l.id]?.ok).sort(oldest);
  const picked = [...weak.slice(0, WEAK_PER_ROUND), ...unseen, ...weak.slice(WEAK_PER_ROUND), ...known].slice(0, size);
  return shuffle(picked, rnd).map((l) => l.id);
}

// ── A round ────────────────────────────────────────────────────────────────────────────

/** right: first try. helped: second try. missed: two wrong answers, or the answer was shown. */
export type DamageOutcome = 'right' | 'helped' | 'missed';

export interface DamageResult {
  id: string;
  outcome: DamageOutcome;
  /** Regions named instead. */
  named: string[];
  /** A missed card's second appearance: practice, not part of the score. */
  comeback: boolean;
}

export type DamageMessage = Exclude<DamageVerdict, { kind: 'empty' } | { kind: 'correct' }> & { guess: string };

export interface DamageState {
  order: string[];
  index: number;
  phase: 'asking' | 'revealed' | 'done';
  /** Wrong regions named for this card so far. */
  named: string[];
  message: DamageMessage | null;
  results: DamageResult[];
  nonce: number;
}

export type DamageAction = { type: 'deal'; order: string[] } | { type: 'answer'; text: string } | { type: 'tap'; parcel: string } | { type: 'reveal' } | { type: 'next' };

export const damageRound = (order: string[]): DamageState => ({ order, index: 0, phase: 'asking', named: [], message: null, results: [], nonce: 0 });

/** Cards in the round, not counting comebacks. */
export const roundSize = (s: DamageState): number => new Set(s.order).size;
const isComeback = (s: DamageState): boolean => s.order.indexOf(s.order[s.index]!) < s.index;

function settle(s: DamageState, outcome: DamageOutcome, named: string[]): DamageState {
  const id = s.order[s.index]!;
  const comeback = isComeback(s);
  let order = s.order;
  if (outcome === 'missed' && !comeback) {
    const at = Math.min(order.length, s.index + 1 + COMEBACK);
    order = [...order.slice(0, at), id, ...order.slice(at)];
  }
  return { ...s, order, phase: 'revealed', named, message: null, nonce: s.nonce + 1, results: [...s.results, { id, outcome, named, comeback }] };
}

export function damageReducer(s: DamageState, a: DamageAction): DamageState {
  if (a.type === 'deal') return damageRound(a.order);
  if (s.phase === 'done') return s;
  if (a.type === 'next') {
    if (s.phase !== 'revealed') return s;
    if (s.index + 1 >= s.order.length) return { ...s, phase: 'done' };
    return { ...s, index: s.index + 1, phase: 'asking', named: [], message: null, nonce: s.nonce + 1 };
  }
  if (s.phase !== 'asking') return s;
  if (a.type === 'reveal') return settle(s, 'missed', s.named);

  const l = lesionById(s.order[s.index]!)!;
  const text = a.type === 'tap' ? tapped(l, targetOf(l).view, a.parcel) : a.text;
  if (text === null) return { ...s, message: { kind: 'unnamed', guess: '' }, nonce: s.nonce + 1 };
  const v = judgeLesion(text, l);
  if (v.kind === 'empty') return s;
  if (v.kind === 'correct') return settle(s, s.named.length ? 'helped' : 'right', s.named);
  const guess = text.trim();
  const message: DamageMessage = { ...v, guess };
  if (v.kind !== 'wrong') return { ...s, message, nonce: s.nonce + 1 };
  const named = [...s.named, v.named ?? guess];
  if (named.length >= MAX_TRIES) return settle(s, 'missed', named);
  return { ...s, named, message, nonce: s.nonce + 1 };
}

/** First appearances only: what the score is made of. */
export const scored = (results: readonly DamageResult[]): DamageResult[] => results.filter((r) => !r.comeback);

export function foldLesions(stats: LesionStats, results: readonly DamageResult[], now: number): LesionStats {
  const out = { ...stats };
  for (const r of scored(results)) {
    const prev = out[r.id];
    const ok = r.outcome === 'right';
    out[r.id] = { seen: (prev?.seen ?? 0) + 1, right: (prev?.right ?? 0) + (ok ? 1 : 0), last: now, ok };
  }
  return out;
}

/** Cards right on the first try the last time they came up. */
export const solvedCount = (stats: LesionStats): number => LESIONS.filter((l) => stats[l.id]?.ok).length;

const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Keep the valid entries of a stored record, dropping cards that no longer exist. */
export function parseLesionStats(v: unknown): LesionStats {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const ok = Object.entries(v as Record<string, Partial<LesionStat> | null>).filter(
    ([id, s]) => BY_ID.has(id) && s && count(s.seen) && count(s.right) && typeof s.last === 'number' && Number.isFinite(s.last) && typeof s.ok === 'boolean',
  );
  return Object.fromEntries(ok) as LesionStats;
}
