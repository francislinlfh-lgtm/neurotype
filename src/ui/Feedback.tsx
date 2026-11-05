import type { ReactNode } from 'react';
import { currentStructure, type State } from '../game/machine';

/** One quiet line under the input. Fixed height so nothing below it jumps. */
export function Feedback({ state }: { state: State }) {
  const fb = state.feedback;
  let content: ReactNode = null;

  if (state.phase === 'revealed') {
    content = <span className="text-sub">answer shown · enter to continue</span>;
  } else if (fb?.kind === 'wrong') {
    content = (
      <span key={fb.nonce} className="inline-block animate-shake">
        <span className="text-error line-through decoration-error/60">{fb.guess}</span>
        <span className="text-sub"> · {fb.namedOther ? 'that’s a different structure' : 'not recognised'}</span>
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
  } else if (state.status === 'ready' && state.config.mode === 'practice') {
    content = <span className="text-dim">type the name of the highlighted region</span>;
  }

  return (
    <div className="mt-3 h-6 text-center text-sm" role="status" aria-live="polite">
      {content}
    </div>
  );
}
