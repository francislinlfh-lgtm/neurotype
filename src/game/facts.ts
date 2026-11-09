import { regionFunction } from '../anatomy/functions';
import { findStructure } from '../anatomy/structures';
import { acceptedAnswers, normalize } from './answer';
import { currentStructure, type State } from './machine';

export interface RegionFact {
  /** Shown beside the text when the name isn't already on screen. */
  name: string | null;
  text: string;
  /** Changes when the line should fade in again. */
  key: string;
}

/** True if the text uses any accepted answer for the question on screen, as whole words. */
function namesCurrent(text: string, state: State): boolean {
  const haystack = ` ${normalize(text)} `;
  return acceptedAnswers(currentStructure(state)).some((a) => haystack.includes(` ${a} `));
}

/**
 * The line about what a region does. Practice describes the region being typed, since its
 * name is already showing. Recall and Rush only describe a region once it has been answered,
 * so the line can never give away the current question.
 */
export function visibleFact(state: State): RegionFact | null {
  if (state.status === 'finished') return null;
  const current = currentStructure(state);

  if (state.config.mode === 'practice') {
    const text = regionFunction(current.name);
    return text ? { name: null, text, key: `q${state.index}` } : null;
  }

  // A skip or a miss has revealed this answer, so it can be explained straight away.
  if (state.phase === 'revealed') {
    const text = regionFunction(current.name);
    return text ? { name: current.name, text, key: `r${state.index}` } : null;
  }

  const last = state.records[state.records.length - 1];
  const previous = last && findStructure(last.structureId);
  const text = previous && regionFunction(previous.name);
  if (!previous || !text || namesCurrent(`${previous.name}: ${text}`, state)) return null;
  return { name: previous.name, text, key: `a${state.records.length}` };
}
