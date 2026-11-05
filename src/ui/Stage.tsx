import type { Dispatch, RefObject } from 'react';
import { VIEWS } from '../anatomy/views';
import { activeMs, currentStructure, questionLimit, timeLimitMs, type Action, type State } from '../game/machine';
import { TypingLine } from '../input/TypingLine';
import { BrainView } from '../viz/BrainView';
import { Feedback } from './Feedback';

interface Props {
  state: State;
  dispatch: Dispatch<Action>;
  clock: number;
  inputRef: RefObject<HTMLInputElement | null>;
  focused: boolean;
  onFocusChange: (f: boolean) => void;
  onRestart: () => void;
}

export function Stage({ state, dispatch, clock, inputRef, focused, onFocusChange, onRestart }: Props) {
  const s = currentStructure(state);
  const view = VIEWS[s.view];
  const practice = state.config.mode === 'practice';
  const revealed = state.phase === 'revealed';
  const paused = state.status === 'paused';

  const limit = timeLimitMs(state);
  const count = questionLimit(state);
  const progressText =
    limit !== null
      ? String(Math.max(0, Math.ceil((limit - activeMs(state, clock)) / 1000)))
      : `${Math.min(state.records.length + (revealed ? 0 : 1), count ?? 0)}/${count}`;

  // The accessible label never names the structure in Recall.
  const label = practice ? `${view.caption}; highlighted: ${s.name}` : `${view.caption}; one structure highlighted`;

  return (
    <section className="relative flex w-full flex-col items-center" aria-label="game">
      <div className="flex w-full max-w-[52rem] items-baseline justify-between px-1 text-[1.35rem] tabular-nums">
        <span className={state.status === 'ready' ? 'text-dim' : 'text-accent'} aria-live="off">
          {progressText}
        </span>
      </div>

      <div className={`relative mt-2 w-full max-w-[52rem] transition-[filter,opacity] duration-200 ${paused ? 'opacity-30 blur-sm' : ''}`}>
        <div className="mx-auto aspect-[1.45] max-h-[clamp(200px,47vh,500px)] w-full">
          <BrainView view={s.view} highlight={s.parcels} tone={revealed ? 'revealed' : 'target'} label={label} className="h-full w-full" />
        </div>
        <p className="m-0 mt-1 text-center text-xs text-sub">
          {view.anterior === 'left' && <span className="text-dim">← anterior · </span>}
          {view.caption}
        </p>
      </div>

      <div className={`mt-8 w-full transition-[filter,opacity] duration-200 ${paused ? 'opacity-30 blur-sm' : ''}`}>
        <TypingLine state={state} dispatch={dispatch} inputRef={inputRef} focused={focused} onFocusChange={onFocusChange} />
        <Feedback state={state} />
        <div className="mt-3 flex items-center justify-center gap-6 text-sm">
          <button type="button" onClick={onRestart} className="rounded px-2 py-1 text-sub transition-colors hover:text-text" aria-label="restart session">
            <RestartIcon />
          </button>
          <button
            type="button"
            onClick={() => {
              dispatch({ type: revealed ? 'advance' : 'skip', index: state.index, now: performance.now() });
              inputRef.current?.focus();
            }}
            disabled={paused || state.status === 'finished'}
            className="rounded px-2 py-1 text-sub transition-colors hover:text-text disabled:opacity-40"
          >
            {revealed ? 'next' : 'skip'}
          </button>
        </div>
      </div>

      {paused && (
        <button
          type="button"
          onClick={() => {
            dispatch({ type: 'resume', now: performance.now() });
            inputRef.current?.focus();
          }}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-transparent"
          aria-label="resume"
        >
          <span className="text-2xl text-text">paused</span>
          <span className="text-sm text-sub">esc or click to resume</span>
        </button>
      )}
    </section>
  );
}

function RestartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}
