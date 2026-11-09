import type { Dispatch, RefObject } from 'react';
import { VIEWS } from '../anatomy/views';
import { activeMs, currentStructure, questionLimit, timeLimitMs, type Action, type State } from '../game/machine';
import { Keyboard } from '../input/Keyboard';
import { nextKeyId } from '../input/keyLayout';
import { TypingLine } from '../input/TypingLine';
import { BrainView } from '../viz/BrainView';
import { Feedback } from './Feedback';
import { RegionFact } from './RegionFact';
import { rushTrail } from '../game/scoring';
import { RushHud } from './rush/RushHud';
import { RushTrail } from './rush/RushTrail';

interface Props {
  state: State;
  dispatch: Dispatch<Action>;
  clock: number;
  inputRef: RefObject<HTMLInputElement | null>;
  focused: boolean;
  onFocusChange: (f: boolean) => void;
  onRestart: () => void;
  /** Personal-best label for the current settings, shown before a Rush starts. */
  best: string | null;
  keyboard: boolean;
  regionFunctions: boolean;
}

export function Stage({ state, dispatch, clock, inputRef, focused, onFocusChange, onRestart, best, keyboard, regionFunctions }: Props) {
  const s = currentStructure(state);
  const view = VIEWS[s.view];
  const practice = state.config.mode === 'practice';
  const rush = state.config.mode === 'rush';
  const revealed = state.phase === 'revealed';
  const paused = state.status === 'paused';
  // One attempt per daily: once it has started, restart does nothing. The button stays
  // focusable so tab + enter lands here rather than on skip.
  const restartLocked = rush && state.day !== null && state.status !== 'ready';

  const limit = timeLimitMs(state);
  const count = questionLimit(state);
  const progressText =
    limit !== null
      ? String(Math.max(0, Math.ceil((limit - activeMs(state, clock)) / 1000)))
      : `${Math.min(state.records.length + (revealed ? 0 : 1), count ?? 0)}/${count}`;

  // The keyboard only points at the next key when the answer is already on screen.
  const hint = paused || state.status === 'finished' ? null : revealed ? (rush ? null : 'enter') : practice ? nextKeyId(s.name, state.input) : null;

  // The accessible label never names the structure in Recall.
  const label = practice ? `${view.caption}; highlighted: ${s.name}` : `${view.caption}; one structure highlighted`;

  return (
    <section className="relative flex w-full flex-col items-center" aria-label="game">
      {rush ? (
        <RushHud state={state} clock={clock} />
      ) : (
        <div className="flex w-full max-w-[52rem] items-baseline justify-between px-1 text-[1.35rem] tabular-nums">
          <span className={state.status === 'ready' ? 'text-dim' : 'text-accent'} aria-live="off">
            {progressText}
          </span>
        </div>
      )}

      <div className={`relative mt-2 w-full max-w-[52rem] transition-[filter,opacity] duration-200 ${paused ? 'opacity-30 blur-sm' : ''}`}>
        <div className="stage-figure mx-auto aspect-[1.1] w-full sm:aspect-[1.45]" data-kb={keyboard || undefined} data-rush={rush || undefined}>
          <BrainView view={s.view} highlight={s.parcels} tone={revealed ? (rush ? 'missed' : 'revealed') : 'target'} fast={rush} label={label} className="h-full w-full" />
        </div>
        <p className="m-0 mt-1 text-center text-xs text-sub">
          {view.anterior && <span className="text-dim">{view.anterior === 'left' ? '← anterior' : '↑ anterior'} · </span>}
          {view.caption}
        </p>
        {rush && (
          <div className="mx-auto mt-4 w-[min(19.5rem,100%)]">
            <RushTrail marks={rushTrail(state.records)} live current={!revealed && state.status !== 'ready'} />
          </div>
        )}
      </div>

      <div className={`stage-answer mt-8 w-full transition-[filter,opacity] duration-200 ${paused ? 'opacity-30 blur-sm' : ''}`} data-kb={keyboard || undefined}>
        <div className="relative">
          {rush && state.gain && (
            // The answer just given drifts up and fades as the next region lands.
            <div key={state.gain.nonce} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 animate-ghost text-center text-[clamp(1.3rem,3.4vw,2.05rem)] leading-[1.35] text-accent">
              {state.gain.name}
            </div>
          )}
          <TypingLine state={state} dispatch={dispatch} inputRef={inputRef} focused={focused} onFocusChange={onFocusChange} />
        </div>
        {regionFunctions && <RegionFact state={state} />}
        <Feedback state={state} best={best} />
        <div className="mt-3 flex items-center justify-center gap-6 text-sm short:mt-0">
          <button
            type="button"
            onClick={restartLocked ? undefined : onRestart}
            aria-disabled={restartLocked || undefined}
            title={restartLocked ? 'one attempt per day' : undefined}
            className={`rounded px-2 py-1 text-sub transition-colors ${restartLocked ? 'cursor-default opacity-40' : 'hover:text-text'}`}
            aria-label={restartLocked ? 'restart (one attempt per day)' : 'restart session'}
          >
            <RestartIcon />
          </button>
          <button
            type="button"
            onClick={() => {
              dispatch({ type: revealed ? 'advance' : 'skip', index: state.index, now: performance.now() });
              inputRef.current?.focus();
            }}
            disabled={paused || state.status === 'finished' || (rush && revealed)}
            className="rounded px-2 py-1 text-sub transition-colors hover:text-text disabled:opacity-40"
          >
            {revealed && !rush ? 'next' : 'skip'}
          </button>
        </div>
        {keyboard && <Keyboard hint={hint} />}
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
          {rush && <span className="text-xs text-dim">a new region comes up and the combo resets</span>}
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
