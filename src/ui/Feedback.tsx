import type { ReactNode } from 'react';
import { dayNumber } from '../game/daily';
import type { RushAdvice } from '../game/readiness';
import { namedGuess } from '../game/facts';
import { currentStructure, letterPattern, type State } from '../game/machine';

/** One quiet line under the input. Fixed height so nothing below it jumps. */
export function Feedback({ state, best = null, newcomer = false, rushAdvice = null }: { state: State; best?: string | null; newcomer?: boolean; rushAdvice?: RushAdvice | null }) {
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
    content = <span className="text-sub">enter to continue</span>;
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
  } else if (state.status === 'ready' && !state.config.review) {
    // Before the first key: only what changes what the player does next.
    const line =
      rush && state.day !== null ? (
        `daily #${dayNumber(state.day)} · one attempt`
      ) : rush && rushAdvice ? (
        // Rush drills speed on a deck already known; below that, recall teaches it faster.
        `${rushAdvice.firstTry === null ? 'new to' : 'still learning'} ${rushAdvice.deck}? try recall first`
      ) : rush && best ? (
        <>
          best <span className="text-sub">{best}</span>
        </>
      ) : rush ? (
        'name as many as you can in 60 seconds'
      ) : newcomer && state.config.mode === 'practice' ? (
        'type the name of the highlighted region'
      ) : null;
    content = line && <span className="text-dim">{line}</span>;
  }

  return (
    <div className="mt-3 h-6 text-center text-sm short:mt-1" role="status" aria-live="polite">
      {content}
    </div>
  );
}
