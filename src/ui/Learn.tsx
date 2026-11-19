import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { DECKS } from '../anatomy/structures';
import { VIEWS } from '../anatomy/views';
import { acceptedAnswers, normalize } from '../game/answer';
import { learnCard, learnList, step, type LearnDeck } from '../game/learn';
import type { StatsMap } from '../game/order';
import { BrainView } from '../viz/BrainView';

interface Props {
  deck: LearnDeck;
  stats: StatsMap;
  /** False while a dialog is open, so arrow keys and space stay with the dialog. */
  active: boolean;
  /** Start a game on this deck once the player feels ready. */
  onQuiz: (mode: 'practice' | 'recall') => void;
}

/**
 * The learn tab: browse a deck with no clock and no typing. Each region shows its name, where
 * to find it and what it does. "Cover names" turns the deck into flashcards: the name stays
 * hidden until space (or a click) reveals it.
 */
export function Learn({ deck, stats, active, onQuiz }: Props) {
  const list = useMemo(() => learnList(deck), [deck]);
  // Names asked on two figures (the frontal lobe, laterally and medially) get the view beside them.
  const twice = useMemo(() => {
    const n = new Map<string, number>();
    for (const s of list) n.set(s.name, (n.get(s.name) ?? 0) + 1);
    return new Set([...n].filter(([, c]) => c > 1).map(([name]) => name));
  }, [list]);
  const [index, setIndex] = useState(0);
  const [cover, setCover] = useState(false);
  const [shown, setShown] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const i = Math.min(index, list.length - 1);
  const card = learnCard(list[i]!, stats);
  const s = card.structure;
  const hidden = cover && !shown;

  useEffect(() => setIndex(0), [deck]);
  useEffect(() => setShown(false), [i, cover]);

  const go = (by: number) => setIndex((n) => step(Math.min(n, list.length - 1), by, list.length));

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && t.closest('input, select, textarea')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(-1);
      else if (e.key === ' ' || e.key === 'Enter') {
        // A focused button in this view handles its own space and enter. Outside it (a header
        // tab or deck that was just clicked), enter still presses the button but space is ours.
        const button = t instanceof HTMLElement ? t.closest('button') : null;
        if (button && (root.current?.contains(button) || e.key === 'Enter')) return;
        if (hidden) setShown(true);
        else go(1);
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const view = VIEWS[s.view];
  // A mouse click shouldn't leave the button focused: space would then press it again instead of
  // revealing or moving on. Keyboard users who tab to a button still get the usual behaviour.
  const noFocus = { onMouseDown: (e: MouseEvent) => e.preventDefault() };
  // With names covered, a location line that happens to contain the name would give it away.
  const where = card.where && hidden && acceptedAnswers(s).some((a) => ` ${normalize(card.where!)} `.includes(` ${a} `)) ? null : card.where;
  const deckName = deck === 'all' ? 'all decks' : DECKS[deck].label;

  return (
    <div ref={root} className="flex w-full max-w-[52rem] flex-col items-center">
      <div className="flex w-full items-baseline justify-between text-xs text-dim">
        <span>
          {deckName} · {i + 1} / {list.length}
        </span>
        <button type="button" {...noFocus} aria-pressed={cover} onClick={() => setCover((c) => !c)} className={`rounded px-1.5 py-1 transition-colors ${cover ? 'text-accent' : 'text-sub hover:text-text'}`} title="hide each name until you reveal it, like flashcards">
          cover names: {cover ? 'on' : 'off'}
        </button>
      </div>

      <div className="relative mt-2 w-full">
        <div className="relative mx-auto aspect-[1.1] max-h-[min(46vh,440px)] w-full sm:aspect-[1.45]">
          <BrainView view={s.view} highlight={s.parcels} marks label={hidden ? `${view.caption}; one structure highlighted` : `${view.caption}; highlighted: ${s.name}`} className="h-full w-full" />
        </div>
        <p className="m-0 mt-1 text-center text-xs text-dim">{view.caption}</p>
      </div>

      <div className="mt-4 flex w-full items-center justify-between gap-3">
        <button type="button" {...noFocus} onClick={() => go(-1)} className="rounded px-2 py-1 text-sm text-sub transition-colors hover:text-text" aria-label="previous region">
          ← prev
        </button>
        <div className="min-w-0 flex-1 text-center" aria-live="polite">
          {hidden ? (
            <button type="button" {...noFocus} onClick={() => setShown(true)} className="rounded px-3 py-1 text-[1.6rem] leading-tight tracking-tight text-dim transition-colors hover:text-sub sm:text-[1.9rem]">
              ? <span className="align-middle text-sm">space to reveal</span>
            </button>
          ) : (
            <h2 key={s.id} className="m-0 animate-fade-in text-[1.6rem] font-normal leading-tight tracking-tight text-accent sm:text-[1.9rem]">
              {s.name}
            </h2>
          )}
        </div>
        <button type="button" {...noFocus} onClick={() => go(1)} className="rounded px-2 py-1 text-sm text-sub transition-colors hover:text-text" aria-label="next region">
          next →
        </button>
      </div>

      <div key={`${s.id}-${hidden}`} className="mx-auto mt-2 min-h-15 max-w-[42rem] animate-fade-in text-center text-sm leading-5">
        {where && (
          <p className="m-0 text-sub">
            <span className="text-dim">where · </span>
            {where}
          </p>
        )}
        {/* Hidden with the name: a function line often gives the name away. */}
        {card.does && !hidden && (
          <p className="m-0 mt-1 text-sub">
            <span className="text-dim">does · </span>
            {card.does}
          </p>
        )}
        {card.record && (
          <p className="m-0 mt-1 text-xs text-dim">
            your record · {card.record.correct} of {card.record.seen} right in recall and rush
          </p>
        )}
      </div>

      <ol className="mt-5 flex list-none flex-wrap justify-center gap-x-1 gap-y-1 p-0 text-xs" aria-label="regions in this deck">
        {list.map((x, k) => (
          <li key={x.id}>
            <button
              type="button"
              {...noFocus}
              onClick={() => setIndex(k)}
              aria-current={k === i ? 'true' : undefined}
              className={`rounded px-1.5 py-0.5 transition-colors ${k === i ? 'bg-accent/15 text-accent' : 'text-dim hover:text-text'}`}
            >
              {cover ? k + 1 : twice.has(x.name) ? `${x.name} · ${VIEWS[x.view].caption.split(' · ')[0]}` : x.name}
            </button>
          </li>
        ))}
      </ol>

      {deck !== 'all' && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-sm">
          <span className="text-dim">ready?</span>
          <button type="button" onClick={() => onQuiz('practice')} className="rounded bg-raised px-3 py-1 text-sub transition-colors hover:text-text">
            practice {deckName}
          </button>
          <button type="button" onClick={() => onQuiz('recall')} className="rounded bg-accent/15 px-3 py-1 text-accent transition-colors hover:bg-accent/25">
            recall {deckName}
          </button>
        </div>
      )}
    </div>
  );
}
