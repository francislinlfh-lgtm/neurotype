import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { LESIONS } from '../anatomy/lesions';
import { VIEWS } from '../anatomy/views';
import {
  damageReducer,
  damageRound,
  dealRound,
  lesionById,
  litParcels,
  roundSize,
  scored,
  signOf,
  solvedCount,
  targetOf,
  titleOf,
  type DamageMessage,
  type DamageResult,
  type LesionStats,
} from '../game/damage';
import { BrainView } from '../viz/BrainView';

interface Props {
  stats: LesionStats;
  /** False while a dialog is open, so typing stays with the dialog. */
  active: boolean;
  /** The first answer of a round. */
  onStart: () => void;
  /** One card settled; saved as it goes, so leaving mid-round loses nothing. */
  onResult: (r: DamageResult) => void;
  /** The round is over, with this many cards answered. `token` identifies the round. */
  onFinish: (token: object, answered: number) => void;
}

const seed = () => (Math.random() * 2 ** 32) >>> 0;
/** On touch screens the keyboard would cover the figure, and tapping is the easier way to answer. */
const typingFirst = () => window.matchMedia('(pointer: fine)').matches;

/**
 * Damage mode: a symptom, an unlit figure, and one question: which region is damaged? Type its
 * name or tap it. The figure is the one the region is drawn on.
 */
export function Damage({ stats, active, onStart, onResult, onFinish }: Props) {
  const [s, dispatch] = useReducer(damageReducer, null, () => damageRound(dealRound(stats, seed())));
  /** Replaying just the missed cards is practice: the answers were on screen a moment ago. */
  const [replay, setReplay] = useState(false);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const prompt = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);

  const deal = (order: string[], again: boolean) => {
    setReplay(again);
    setText('');
    dispatch({ type: 'deal', order });
    if (typingFirst()) requestAnimationFrame(() => input.current?.focus());
  };
  const missed = scored(s.results).filter((r) => r.outcome !== 'right').map((r) => r.id);

  useEffect(() => {
    if (typingFirst()) input.current?.focus();
  }, []);

  // Keep a misspelling so it can be fixed; clear anything that was understood.
  useEffect(() => {
    if (s.message?.kind !== 'unknown') setText('');
  }, [s.nonce, s.message]);

  // On a short screen the answer lands below the fold: bring its next button up, then the next
  // symptom back down. "nearest" does nothing when everything already fits.
  useEffect(() => {
    if (s.nonce === 0 || s.phase === 'done') {
      // Not returned: newer browsers return a promise here, which React would take for a clean-up.
      window.scrollTo(0, 0);
      return;
    }
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (s.phase === 'revealed') answer.current?.scrollIntoView({ block: 'nearest', behavior });
    else prompt.current?.scrollIntoView({ block: 'nearest', behavior });
  }, [s.phase, s.index, s.nonce === 0]);

  // Report each settled card once, and the end of the round once.
  const reported = useRef(0);
  useEffect(() => {
    if (s.results.length < reported.current) reported.current = 0;
    if (!replay) s.results.slice(reported.current).forEach(onResult);
    reported.current = s.results.length;
  }, [s.results, replay, onResult]);
  // The nonce counts what the player has done this round, so 1 is their first answer.
  useEffect(() => {
    if (s.nonce === 1 && !replay) onStart();
  }, [s.nonce, replay, onStart]);
  useEffect(() => {
    if (s.phase === 'done' && !replay) onFinish(s.results, scored(s.results).length);
  }, [s.phase, s.results, replay, onFinish]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const t = e.target;
      const control = t instanceof HTMLElement ? t.closest('button, a, select, textarea') : null;
      if (e.key === 'Enter') {
        // A button or link reached with the keyboard keeps its own Enter.
        if (control) return;
        e.preventDefault();
        if (e.repeat) return;
        if (s.phase === 'done') deal(dealRound(stats, seed()), false);
        else if (s.phase === 'revealed') dispatch({ type: 'next' });
        else if (e.shiftKey) dispatch({ type: 'reveal' });
        else dispatch({ type: 'answer', text });
        return;
      }
      if (s.phase === 'asking' && e.key.length === 1 && !(e.key === ' ' && control) && t !== input.current) input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (s.phase === 'done') {
    return <RoundResults results={s.results} stats={stats} replay={replay} missed={missed} onAgain={() => deal(dealRound(stats, seed()), false)} onReplay={() => deal(missed, true)} />;
  }

  const l = lesionById(s.order[s.index]!)!;
  const target = targetOf(l);
  const view = VIEWS[target.view];
  // Each surface is drawn on one hemisphere, which isn't always the side the card is about.
  const caption = view.caption.split(' · ')[0];
  const revealed = s.phase === 'revealed';
  const result = revealed ? s.results[s.results.length - 1]! : null;
  const done = new Set(s.results.map((r) => r.id)).size;
  const position = Math.min(roundSize(s), done + (revealed || s.order.indexOf(l.id) < s.index ? 0 : 1));

  return (
    <div className="flex w-full max-w-[46rem] flex-col items-center">
      <div className="flex w-full items-baseline justify-between text-sm text-sub tabular-nums">
        <span>
          {position}/{roundSize(s)}
        </span>
        {s.order.indexOf(l.id) < s.index && <span title="cards you miss come back once">again</span>}
      </div>

      <div key={`${l.id}-${s.index}`} ref={prompt} className="mt-2 scroll-mt-4 animate-fade-in text-center">
        <h2 className="m-0 font-sans text-[1.3rem] font-normal leading-snug text-balance text-text sm:text-[1.6rem]">{l.prompt}</h2>
        <p className="m-0 mt-2 text-sm text-sub">
          <span className="text-dim">damage: </span>
          {l.side}
        </p>
      </div>

      <figure className="m-0 mt-3 w-full">
        <div className="relative mx-auto aspect-[1.45] max-h-[min(33vh,400px)] w-full max-sm:max-h-[27vh]">
          <BrainView
            view={target.view}
            highlight={revealed ? litParcels(l) : []}
            tone="damaged"
            marks
            onPick={revealed ? undefined : (parcel) => dispatch({ type: 'tap', parcel })}
            label={revealed ? `${view.caption}; damaged: ${titleOf(l)}` : `${view.caption}; nothing highlighted`}
            className="h-full w-full"
          />
        </div>
        <figcaption className="mt-1 text-center text-xs text-sub">
          {caption}
        </figcaption>
      </figure>

      <div className="mt-3 flex min-h-[11.5rem] w-full flex-col items-center">
        {/* Stays mounted while the answer is up, so typing continues on the next card. */}
        <input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          readOnly={revealed}
          aria-label="which region is damaged?"
          placeholder={typingFirst() ? 'type or tap the damaged region' : 'tap or type the damaged region'}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          className={
            revealed
              ? 'pointer-events-none absolute h-0 w-0 opacity-0'
              : 'block w-full max-w-[30rem] border-0 border-b border-line bg-transparent pb-1 text-center text-[1.2rem] leading-normal text-text caret-accent outline-none placeholder:text-[0.8em] placeholder:text-dim focus:border-sub sm:text-[1.4rem]'
          }
        />
        {revealed ? (
          <div key={s.nonce} ref={answer} className="flex w-full scroll-mb-4 animate-fade-in flex-col items-center text-center" aria-live="polite">
            <p className="m-0 text-sm text-sub">{result!.outcome === 'right' ? 'right' : result!.outcome === 'helped' ? 'right on the second try' : 'it was the'}</p>
            <p className="m-0 mt-0.5 text-[1.35rem] leading-tight tracking-tight text-balance text-accent sm:text-[1.6rem]">{titleOf(l)}</p>
            <p className="m-0 mt-1 text-sm text-sub">{l.sign}</p>
            <p className="m-0 mt-2 max-w-[36rem] font-sans text-[1.0625rem] leading-[1.55] text-text">{l.why}</p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
              <Action primary onClick={() => dispatch({ type: 'next' })}>
                next
              </Action>
              {/* The card's other sources are in docs/damage.md. */}
              <a href={l.sources[0]} target="_blank" rel="noreferrer noopener" className="text-sub underline decoration-line underline-offset-2 hover:text-text">
                source
              </a>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-3 flex min-h-12 max-w-[34rem] items-center text-center font-sans text-base leading-normal text-balance" role="status" aria-live="polite">
              {s.message && (
                <p key={s.nonce} className={`m-0 ${s.message.kind === 'wrong' ? 'animate-shake text-text' : 'animate-fade-in text-sub'}`}>
                  <Message m={s.message} />
                </p>
              )}
            </div>
            <div className="mt-2 flex gap-2 text-sm">
              {text.trim() && (
                <Action primary onClick={() => dispatch({ type: 'answer', text })}>
                  submit
                </Action>
              )}
              <Action title="shift + enter" onClick={() => dispatch({ type: 'reveal' })}>
                show answer
              </Action>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Message({ m }: { m: DamageMessage }) {
  if (m.kind === 'broad') return <>“{m.guess}” is the right area. Which part of it?</>;
  if (m.kind === 'near') return <>Close: “{m.guess}” is right next door.</>;
  if (m.kind === 'unnamed') return <>That part isn’t a region in this game. Try another.</>;
  if (m.kind === 'unknown') return <>“{m.guess}” isn’t a region in this game. Check the spelling, or tap the figure.</>;
  const sign = m.named ? signOf(m.named) : null;
  return (
    <>
      Not <span className="text-error">{m.named ? `the ${m.named}` : m.guess}</span>
      {sign ? <>: that would give {sign}.</> : '.'} One more try.
    </>
  );
}

function Action({ primary, title, onClick, children }: { primary?: boolean; title?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      // A click shouldn't take focus from the answer field.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`rounded px-4 py-1.5 transition-colors ${primary ? 'bg-accent/15 text-accent hover:bg-accent/25' : 'bg-raised text-sub hover:text-text'}`}
    >
      {children}
    </button>
  );
}

const MARK = { right: 'text-accent', helped: 'text-text', missed: 'text-error' } as const;

function RoundResults({ results, stats, replay, missed, onAgain, onReplay }: { results: readonly DamageResult[]; stats: LesionStats; replay: boolean; missed: string[]; onAgain: () => void; onReplay: () => void }) {
  const first = scored(results);
  const right = first.filter((r) => r.outcome === 'right').length;
  return (
    <section className="w-full max-w-[46rem] animate-fade-in" aria-label="results">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <div className="text-sm text-sub">first try</div>
          <div className="text-[3.2rem] leading-none tracking-tight text-accent tabular-nums">
            {right}/{first.length}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Action primary onClick={onAgain}>
            next round
          </Action>
          {missed.length > 0 && <Action onClick={onReplay}>replay missed ({missed.length})</Action>}
        </div>
      </div>
      {!replay && (
        <p className="m-0 mt-2 text-sm text-sub">
          {solvedCount(stats)} of {LESIONS.length} symptoms solved so far
        </p>
      )}

      <ul className="m-0 mt-7 list-none space-y-3 p-0">
        {first.map((r) => {
          const l = lesionById(r.id)!;
          return (
            <li key={r.id} className="grid gap-x-6 gap-y-0.5 border-t border-line/40 pt-3 sm:grid-cols-[1fr_15rem]">
              <span className="font-sans text-base leading-normal text-text">{l.prompt}</span>
              <span className="text-sm leading-normal">
                <span className={MARK[r.outcome]}>{titleOf(l)}</span>
                {r.named.length > 0 && <span className="block text-xs text-sub">you said {r.named.join(', ')}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
