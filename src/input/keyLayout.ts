/** Which finger strikes a key in standard touch typing. */
export type Finger = 'pinky' | 'ring' | 'middle' | 'left-index' | 'right-index' | 'thumb';

export interface KeyCap {
  /** The unshifted character, or a name such as "space" or "shift-left". */
  id: string;
  label: string;
  /** In key widths; every row adds up to ROW_UNITS. */
  width: number;
  finger: Finger;
  /** F and J, the home-row keys you can find by touch. */
  home?: boolean;
}

export const ROW_UNITS = 15;

const FINGERS: readonly [Finger, string][] = [
  ['pinky', "`1qaz0-=p[]\\;'/"],
  ['ring', '2wsx9ol.'],
  ['middle', '3edc8ik,'],
  ['left-index', '45rtfgvb'],
  ['right-index', '67yuhjnm'],
];
const FINGER_OF = new Map(FINGERS.flatMap(([finger, chars]) => [...chars].map((c) => [c, finger] as const)));

const char = (c: string, width = 1): KeyCap => ({ id: c, label: c, width, finger: FINGER_OF.get(c)!, ...(c === 'f' || c === 'j' ? { home: true } : {}) });
const chars = (s: string) => [...s].map((c) => char(c));
const named = (id: string, label: string, width: number, finger: Finger = 'pinky'): KeyCap => ({ id, label, width, finger });

export const ROWS: readonly (readonly KeyCap[])[] = [
  [...chars('`1234567890-='), named('backspace', 'backspace', 2)],
  [named('tab', 'tab', 1.5), ...chars('qwertyuiop[]'), char('\\', 1.5)],
  [named('caps', 'caps', 1.75), ...chars("asdfghjkl;'"), named('enter', 'enter', 2.25)],
  [named('shift-left', 'shift', 2.25), ...chars('zxcvbnm,./'), named('shift-right', 'shift', 2.75)],
  [named('ctrl-left', 'ctrl', 1.5), named('alt-left', 'alt', 1.5), named('space', '', 9, 'thumb'), named('alt-right', 'alt', 1.5), named('ctrl-right', 'ctrl', 1.5)],
];

const KEY_IDS = new Set(ROWS.flat().map((k) => k.id));

const BY_CODE: Readonly<Record<string, string>> = {
  ShiftLeft: 'shift-left',
  ShiftRight: 'shift-right',
  ControlLeft: 'ctrl-left',
  ControlRight: 'ctrl-right',
  AltLeft: 'alt-left',
  AltRight: 'alt-right',
  Tab: 'tab',
  CapsLock: 'caps',
  Backspace: 'backspace',
  Enter: 'enter',
  NumpadEnter: 'enter',
  Space: 'space',
};

const UNSHIFTED: Readonly<Record<string, string>> = {
  '~': '`', '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0',
  _: '-', '+': '=', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
};

/** Keys that are never "the wrong key", because holding one doesn't type anything. */
const NEUTRAL = new Set(['shift-left', 'shift-right', 'ctrl-left', 'ctrl-right', 'alt-left', 'alt-right', 'caps', 'tab']);
export const isNeutralKey = (id: string) => NEUTRAL.has(id);

/**
 * The key cap for a keyboard event. Characters go by what was typed rather than by physical
 * position, so a press lights the same label the hint asks for on any keyboard layout.
 */
export function keyIdFor(e: Pick<KeyboardEvent, 'key' | 'code'>): string | null {
  const named = BY_CODE[e.code];
  if (named) return named;
  if (e.key === ' ') return 'space';
  if (e.key.length !== 1) return null;
  const c = e.key.toLowerCase();
  const id = UNSHIFTED[c] ?? c;
  return KEY_IDS.has(id) ? id : null;
}

/** The key to press next to keep typing `target`: backspace if the text has gone wrong. */
export function nextKeyId(target: string, typed: string): string | null {
  const t = typed.toLowerCase();
  let i = 0;
  while (i < t.length && i < target.length && t[i] === target[i]) i++;
  if (i < t.length) return 'backspace';
  if (i >= target.length) return 'enter';
  const c = target[i]!;
  if (c === ' ') return 'space';
  return KEY_IDS.has(c) ? c : null;
}
