import { describe, expect, it } from 'vitest';
import { DECKS } from '../anatomy/structures';
import { keyIdFor, nextKeyId, ROW_UNITS, ROWS } from './keyLayout';

const ev = (key: string, code = '') => ({ key, code });

describe('keyboard layout', () => {
  it('every row is the same width', () => {
    for (const row of ROWS) expect(row.reduce((n, k) => n + k.width, 0)).toBe(ROW_UNITS);
  });

  it('key ids are unique and every key has a finger', () => {
    const ids = ROWS.flat().map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const k of ROWS.flat()) expect(k.finger, k.id).toBeTruthy();
  });

  it('every letter of every practice prompt has a key', () => {
    for (const deck of Object.values(DECKS))
      for (const s of deck.structures)
        for (const c of s.name) expect(c === ' ' ? 'space' : nextKeyId(c, ''), `${s.name}: "${c}"`).not.toBeNull();
  });

  it('marks exactly the two home keys', () => {
    expect(ROWS.flat().filter((k) => k.home).map((k) => k.id).sort()).toEqual(['f', 'j']);
  });
});

describe('keyIdFor', () => {
  it('maps letters regardless of case', () => {
    expect(keyIdFor(ev('a', 'KeyA'))).toBe('a');
    expect(keyIdFor(ev('A', 'KeyA'))).toBe('a');
  });

  it('maps shifted symbols to the key they share', () => {
    expect(keyIdFor(ev('_', 'Minus'))).toBe('-');
    expect(keyIdFor(ev('"', 'Quote'))).toBe("'");
  });

  it('tells the left and right modifiers apart', () => {
    expect(keyIdFor(ev('Shift', 'ShiftLeft'))).toBe('shift-left');
    expect(keyIdFor(ev('Shift', 'ShiftRight'))).toBe('shift-right');
  });

  it('maps space, backspace and enter', () => {
    expect(keyIdFor(ev(' ', 'Space'))).toBe('space');
    expect(keyIdFor(ev('Backspace', 'Backspace'))).toBe('backspace');
    expect(keyIdFor(ev('Enter', 'NumpadEnter'))).toBe('enter');
  });

  it('goes by the typed character, so other layouts light the matching label', () => {
    expect(keyIdFor(ev('h', 'KeyJ'))).toBe('h');
  });

  it('ignores keys that are not on the board', () => {
    expect(keyIdFor(ev('F5', 'F5'))).toBeNull();
    expect(keyIdFor(ev('é', 'Quote'))).toBeNull();
  });
});

describe('nextKeyId', () => {
  it('asks for the first letter of an empty answer', () => {
    expect(nextKeyId('thalamus', '')).toBe('t');
  });

  it('follows along as letters are typed, ignoring case', () => {
    expect(nextKeyId('thalamus', 'THA')).toBe('l');
  });

  it('asks for space between words and the hyphen in compound names', () => {
    expect(nextKeyId('frontal lobe', 'frontal')).toBe('space');
    expect(nextKeyId('parieto-occipital sulcus', 'parieto')).toBe('-');
  });

  it('asks for backspace after a wrong letter, until the text is right again', () => {
    expect(nextKeyId('thalamus', 'thx')).toBe('backspace');
    expect(nextKeyId('thalamus', 'thxy')).toBe('backspace');
    expect(nextKeyId('thalamus', 'th')).toBe('a');
  });

  it('asks for backspace when typing past the end', () => {
    expect(nextKeyId('insula', 'insulax')).toBe('backspace');
  });

  it('asks for enter when the answer is complete', () => {
    expect(nextKeyId('insula', 'insula')).toBe('enter');
  });
});
