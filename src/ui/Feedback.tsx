import type { ReactNode } from 'react';
import { dayNumber } from '../game/daily';
import { RUSH_READY, type RushAdvice } from '../game/readiness';
import { namedGuess } from '../game/facts';
import { currentStructure, letterPattern, type State } from '../game/machine';

/** One quiet line under the input. Fixed height so nothing below it jumps. */
export function Feedback({ state, best = null, rushAdvice = null }: { state: State; best?: string | null; rushAdvice?: RushAdvice | null }) {
  const fb = state.feedback;
  const rush = state.config.mode === 'rush';
  let content: ReactNode = null;

  if (fb?.kind === 'miss') {
    content = fb.guess ? (
      <span key={fb.nonce} className="inline-block animate-shake">
        <span className="text-error line-through decoration-error/60">{fb.guess}</span>
        <span className="text-sub"> · that’s a different structure</span>
      </span>
    ) : (
      <span key={fb.nonce} className="animate-fade-in text-sub">
        skipped
      </span>
    );
  } else if (state.phase === 'revealed') {
    content = <span className="text-sub">answer shown · enter to continue</span>;
  } else if (fb?.kind === 'wrong') {
    const guess = namedGuess(state);
    const why = !fb.namedOther
      ? 'not recognised'
      : guess?.kind === 'same'
        ? 'that’s the one in red'
        : guess?.kind === 'other'
          ? 'that’s on another view, shown top right'
          : guess?.kind === 'part'
            ? 'that’s only part of it'
            : 'that’s a different structure';
    content = (
      <span key={fb.nonce} className="inline-block animate-shake">
        <span className="text-error line-through decoration-error/60">{fb.guess}</span>
        <span className="text-sub"> · {why}</span>
      </span>
    );
  } else if (fb?.kind === 'letters') {
    content = (
      <span key={fb.nonce} className="animate-fade-in text-sub">
        hint · <span className="tracking-[0.12em] text-text/85">{letterPattern(currentStructure(state).name, state.letters)}</span>
      </span>
    );
  } else if (fb?.kind === 'unrecognised') {
    content = (
      <span key={fb.nonce} className="inline-block animate-shake text-sub">
        not a structure name · fix it, no penalty
      </span>
    );
  } else if (fb?.kind === 'hint') {
    content = (
      <span key={fb.nonce} className="animate-fade-in">
        <span className="text-text/80">{fb.guess}</span>
        <span className="text-sub"> · {fb.text}</span>
      </span>
    );
  } else if (fb?.kind === 'spelling') {
    content = (
      <span key={fb.nonce} className="animate-fade-in text-sub">
        accepted <span className="text-text/80">{fb.typed}</span> → <span className="text-accent/80">{fb.correct}</span>
      </span>
    );
  } else if (fb?.kind === 'incomplete') {
    content = (
      <span key={fb.nonce} className="inline-block animate-shake text-sub">
        finish typing {currentStructure(state).name}
      </span>
    );
  } else if (state.status === 'ready' && state.config.review) {
    content = (
      <span className="text-dim">
        {state.config.due ? (
          <>
            due today · <span className="hidden sm:inline">spaced review across your decks · </span>name each region
          </>
        ) : (
          <>review · {state.config.mode === 'practice' ? 'type each term you missed' : 'name each region you missed'}</>
        )}
        <span className="hidden sm:inline"> · no clock</span>
      </span>
    );
  } else if (state.status === 'ready' && rush && state.day !== null) {
    content = (
      <span className="text-dim">
        daily #{dayNumber(state.day)} · one attempt<span className="hidden sm:inline"> · the same regions for everyone today</span>
        {best ? <> · best <span className="text-sub">{best}</span></> : null}
      </span>
    );
  } else if (state.status === 'ready' && rush && rushAdvice) {
    // Rush drills speed on a deck already known; below that, recall teaches it faster.
    content = (
      <span className="text-dim">
        {rushAdvice.firstTry === null ? (
          <>
            new to {rushAdvice.deck}? <span className="text-sub">learn it in recall first</span>
          </>
        ) : (
          <>
            {rushAdvice.deck} first-try {Math.round(rushAdvice.firstTry * 100)}%
            <span className="hidden sm:inline"> · rush works best above {Math.round(RUSH_READY * 100)}%</span> · <span className="text-sub">try recall first</span>
          </>
        )}
      </span>
    );
  } else if (state.status === 'ready' && rush) {
    content = (
      <span className="text-dim">
        {/* One line on every screen: the streak rule is dropped on narrow ones. */}
        name as many as you can in 60s<span className="hidden sm:inline"> · streaks multiply points</span>
        {best ? <> · best <span className="text-sub">{best}</span></> : null}
      </span>
    );
  } else if (state.status === 'ready' && state.config.mode === 'practice') {
    content = <span className="text-dim">type the name of the highlighted region</span>;
  }

  return (
    <div className="mt-3 h-6 text-center text-sm short:mt-1" role="status" aria-live="polite">
      {content}
    </div>
  );
}
