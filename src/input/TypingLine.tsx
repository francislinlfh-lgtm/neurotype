import type { Dispatch, KeyboardEvent, RefObject } from 'react';
import { currentStructure, letterPattern, type Action, type State } from '../game/machine';

interface Props {
  state: State;
  dispatch: Dispatch<Action>;
  inputRef: RefObject<HTMLInputElement | null>;
  focused: boolean;
  onFocusChange: (focused: boolean) => void;
}

const SIZE = 'text-[clamp(1.3rem,3.4vw,2.05rem)] leading-[1.35]';

/**
 * The single text input that drives the game. It stays mounted for the whole session so
 * focus survives every question change.
 *
 * Practice draws its own letters (Monkeytype-style) with the input layered invisibly on
 * top; Recall shows the input itself.
 */
export function TypingLine({ state, dispatch, inputRef, focused, onFocusChange }: Props) {
  const s = currentStructure(state);
  const practice = state.config.mode === 'practice';
  const revealed = state.phase === 'revealed';
  const inactive = state.status === 'paused' || state.status === 'finished';

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // No answer contains "?", so in Recall it asks for a letter instead of being typed.
    if (e.key === '?' && state.config.mode === 'recall') {
      e.preventDefault();
      if (!e.repeat) dispatch({ type: 'hint', index: state.index, now: performance.now() });
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat || e.nativeEvent.isComposing) return;
    const now = performance.now();
    if (state.phase === 'revealed') dispatch({ type: 'advance', index: state.index, now });
    else if (e.shiftKey) dispatch({ type: 'skip', index: state.index, now });
    else dispatch({ type: 'submit', index: state.index, now });
  };

  const overlay = practice || revealed;
  const lettered = state.config.mode === 'recall' && !revealed && state.letters > 0;

  return (
    <div className="relative mx-auto w-full max-w-[44rem]" onMouseDown={(e) => { if (e.target !== inputRef.current) { e.preventDefault(); inputRef.current?.focus(); } }}>
      <div className={`transition-[filter,opacity] duration-150 ${!focused && !inactive ? 'opacity-40 blur-[3px]' : ''}`}>
        {revealed ? (
          <div className={`${SIZE} animate-fade-in text-center ${state.config.mode === 'rush' ? 'text-text/85' : 'text-accent/80'}`} aria-hidden>
            {s.name}
          </div>
        ) : practice ? (
          <PracticeLetters target={s.name} typed={state.input} caret={focused && !inactive} />
        ) : null}
      </div>

      <input
        ref={inputRef}
        value={state.input}
        onChange={(e) => dispatch({ type: 'input', value: e.target.value, now: performance.now() })}
        onKeyDown={onKeyDown}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
        readOnly={inactive}
        aria-label={practice ? `type: ${s.name}` : 'name the highlighted structure'}
        placeholder={
          // A letter hint stays visible as the placeholder until the answer is typed over it.
          lettered ? letterPattern(s.name, state.letters) : !practice && state.status === 'ready' ? 'name the highlighted structure' : undefined
        }
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint={practice ? 'next' : 'done'}
        className={
          overlay
            ? 'absolute inset-0 h-full w-full cursor-default opacity-0'
            : `${SIZE} block w-full bg-transparent text-center text-text caret-accent outline-none placeholder:text-dim ${lettered ? 'placeholder:tracking-[0.08em]' : 'placeholder:text-[0.62em]'} ${!focused && !inactive ? 'opacity-40 blur-[3px]' : ''}`
        }
      />

      {!focused && !inactive && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-sub">
          <span className="[@media(pointer:coarse)]:hidden">click or press any key</span>
          <span className="hidden [@media(pointer:coarse)]:inline">tap here to type</span>
        </div>
      )}
    </div>
  );
}

function PracticeLetters({ target, typed, caret }: { target: string; typed: string; caret: boolean }) {
  const len = Math.max(target.length, typed.length);
  const cells = [];
  for (let i = 0; i <= len; i++) {
    if (i === typed.length && caret) cells.push(<Caret key={`caret-${typed.length}`} />);
    if (i === len) break;
    const expected = target[i];
    const got = typed[i];
    let cls = 'text-dim';
    let ch = expected ?? got ?? '';
    if (got !== undefined) {
      if (expected === undefined) {
        cls = 'text-error/85'; // typed past the end
        ch = got;
      } else if (got.toLowerCase() === expected) {
        cls = 'text-text';
      } else {
        cls = 'text-error';
        if (expected === ' ') ch = '·';
      }
    }
    cells.push(
      <span key={i} className={cls}>
        {ch}
      </span>,
    );
  }
  return (
    <div className={`${SIZE} whitespace-pre-wrap text-center`} aria-hidden>
      {cells}
    </div>
  );
}

function Caret() {
  return (
    // The zero-width space gives the wrapper a real line box, so the bar lines up with the text.
    <span className="relative inline-block w-0" aria-hidden>
      {'​'}
      <span className="absolute -left-px top-[0.16em] h-[1.05em] w-[2px] animate-caret rounded-full bg-accent" />
    </span>
  );
}
