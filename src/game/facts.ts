import { regionFunction } from '../anatomy/functions';
import { whereIs } from '../anatomy/landmarks';
import { findStructure, structureNamed, type Structure } from '../anatomy/structures';
import { acceptedAnswers, normalize } from './answer';
import { currentStructure, type State } from './machine';

export interface RegionFact {
  /** Says which question the line is about when it isn't the one on screen ("previous answer"). */
  label: string | null;
  /** Shown beside the text when the name isn't already on screen. */
  name: string | null;
  /** How to find the region, relative to landmarks in its view. */
  where: string | null;
  /** What the region does. */
  text: string | null;
  /** Changes when the lines should fade in again. */
  key: string;
}

/**
 * Where the structure named by the last wrong Recall answer is, so the figure can show it:
 * - same: drawn on this figure (only its parcels that aren't part of the answer)
 * - part: it is a piece of the highlighted region, so there is nothing else to show
 * - other: it is asked on a different view
 */
export type NamedGuess =
  | { kind: 'same'; structure: Structure; parcels: string[] }
  | { kind: 'part'; structure: Structure }
  | { kind: 'other'; structure: Structure };

export function namedGuess(state: State): NamedGuess | null {
  const fb = state.feedback;
  if (state.phase !== 'answering' || fb?.kind !== 'wrong' || !fb.named) return null;
  const current = currentStructure(state);
  const structure = structureNamed(fb.named, current.view);
  if (!structure) return null;
  if (structure.view !== current.view) return { kind: 'other', structure };
  const parcels = structure.parcels.filter((p) => !current.parcels.includes(p));
  return parcels.length ? { kind: 'same', structure, parcels } : { kind: 'part', structure };
}

/** True if the text uses any accepted answer for the question on screen, as whole words. */
function namesCurrent(text: string, state: State): boolean {
  const haystack = ` ${normalize(text)} `;
  return acceptedAnswers(currentStructure(state)).some((a) => haystack.includes(` ${a} `));
}

/**
 * The notes under the answer: where a region is and what it does.
 *
 * - Practice describes the region being typed, since its name is already showing.
 * - Once an answer is revealed (a skip, or a Rush miss), it is described in full.
 * - After a wrong name in Recall, the structure that was named is located, so the player
 *   learns where it really is (the figure shows it too).
 * - Otherwise Recall and Rush describe the previous answer, labelled as such.
 *
 * Nothing shown while answering may name the region on screen.
 */
export function visibleFact(state: State): RegionFact | null {
  if (state.status === 'finished') return null;
  const current = currentStructure(state);
  const rush = state.config.mode === 'rush';

  if (state.config.mode === 'practice') {
    const text = regionFunction(current.name) ?? null;
    const where = whereIs(current) ?? null;
    return text || where ? { label: null, name: null, where, text, key: `q${state.index}` } : null;
  }

  // A skip or a miss has revealed this answer, so it can be explained straight away. A Rush
  // miss is only on screen for a moment: just the function, as before.
  if (state.phase === 'revealed') {
    const text = regionFunction(current.name) ?? null;
    const where = rush ? null : (whereIs(current) ?? null);
    return text || where ? { label: null, name: current.name, where, text, key: `r${state.index}` } : null;
  }

  const guess = namedGuess(state);
  if (guess && guess.kind !== 'part') {
    const where = whereIs(guess.structure);
    if (where && !namesCurrent(`${guess.structure.name}: ${where}`, state)) {
      return { label: 'you named', name: guess.structure.name, where, text: null, key: `w${state.feedback?.nonce}` };
    }
  }

  const last = state.records[state.records.length - 1];
  const previous = last && findStructure(last.structureId);
  const text = previous && regionFunction(previous.name);
  if (!previous || !text || namesCurrent(`${previous.name}: ${text}`, state)) return null;
  return { label: 'previous answer', name: previous.name, where: null, text, key: `a${state.records.length}` };
}
