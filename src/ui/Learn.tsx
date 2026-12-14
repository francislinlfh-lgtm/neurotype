import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { DECKS } from '../anatomy/structures';
import { VIEWS } from '../anatomy/views';
import { acceptedAnswers, normalize } from '../game/answer';
import { learnCard, learnList, reviewLine, step, type LearnDeck } from '../game/learn';
import { localDay, type Schedule } from '../game/schedule';
import type { StatsMap } from '../game/order';
import { BrainView } from '../viz/BrainView';

interface Props {
  deck: LearnDeck;
  stats: StatsMap;
  schedule: Schedule;
  /** False while a dialog is open, so arrow keys and space stay with the dialog. */
  active: boolean;
  /** Start a game on this deck once the player feels ready. */
  onQuiz: (mode: 'practice' | 'recall') => void;
}

/**
 * The learn tab: browse a deck with no clock and no typing. Each region shows its name, where
 * to find it and what it does. "Cover names" turns the deck into flashcards: the name stays
 * hidden until space (or a click) reveals it.
 *
 * Layout, top to bottom: where you are in the deck (count, a progress strip, a jump list), the
 * figure, the name between the arrows, the notes as a two-column list, then the way into a game.
 */
export function Learn({ deck, stats, schedule, active, onQuiz }: Props) {
  const list = useMemo(() => learnList(deck), [deck]);
  // Names asked on two figures (the frontal lobe, laterally and medially) get the view beside them.
  const twice = useMemo(() => {
    const n = new Map<string, number>();
    for (const s of list) n.set(s.name, (n.get(s.name) ?? 0) + 1);
    return new Set([...n].filter(([, c]) => c > 1).map(([name]) => name));
  }, [list]);
  const [index, setIndex] = useState(0);
  const [visited, setVisited] = useState<ReadonlySet<number>>(() => new Set([0]));
  const [cover, setCover] = useState(false);
  const [shown, setShown] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const i = Math.min(index, list.length - 1);
  const card = learnCard(list[i]!, stats, schedule, localDay(Date.now()));
  const s = card.structure;
  const hidden = cover && !shown;

  useEffect(() => {
    setIndex(0);
    setVisited(new Set([0]));
  }, [deck]);
  useEffect(() => setShown(false), [i, cover]);
  useEffect(() => setVisited((v) => (v.has(i) ? v : new Set(v).add(i))), [i]);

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
  const label = (k: number) => {
    const x = list[k]!;
    if (cover) return `${k + 1}`;
    return twice.has(x.name) ? `${k + 1}. ${x.name} (${VIEWS[x.view].caption.split(' ')[0]})` : `${k + 1}. ${x.name}`;
  };

  return (
    <div ref={root} className="flex w-full max-w-[46rem] flex-col items-center">
      {/* Where you are: count, jump list and the flashcard switch, then a strip of the whole deck. */}
      <div className="flex w-full items-center justify-between gap-3 text-sm text-sub">
        <span className="whitespace-nowrap tabular-nums">
          {/* The deck is already lit in the bar above; phones keep just the count. */}
          <span className="hidden sm:inline">{deckName} · </span>
          {i + 1} of {list.length}
        </span>
        <div className="flex items-center gap-1">
          <select
            value=""
            onChange={(e) => {
              if (e.target.value !== '') setIndex(Number(e.target.value));
              // Hand the arrow keys back to browsing.
              e.target.blur();
            }}
            aria-label="jump to a region"
            className="max-w-[10rem] cursor-pointer rounded border-0 bg-transparent px-1.5 py-1 text-sm text-sub hover:text-text"
          >
            <option value="" disabled>
              jump to…
            </option>
            {list.map((x, k) => (
              <option key={x.id} value={k}>
                {label(k)}
              </option>
            ))}
          </select>
          <button type="button" {...noFocus} aria-pressed={cover} onClick={() => setCover((c) => !c)} className={`whitespace-nowrap rounded px-1.5 py-1 transition-colors ${cover ? 'text-accent' : 'text-sub hover:text-text'}`} title="hide each name until you reveal it, like flashcards">
            cover names{cover ? ': on' : ''}
          </button>
        </div>
      </div>
      <div className="mt-1 flex w-full gap-[3px]" role="group" aria-label="progress through the deck">
        {list.map((x, k) => (
          <button
            key={x.id}
            type="button"
            {...noFocus}
            onClick={() => setIndex(k)}
            aria-label={cover ? `region ${k + 1}` : label(k)}
            aria-current={k === i ? 'true' : undefined}
            title={cover ? undefined : x.name}
            className="group min-w-0 flex-1 py-1.5"
          >
            <span className={`block h-1 rounded-full transition-colors ${k === i ? 'bg-accent' : visited.has(k) ? 'bg-sub/60 group-hover:bg-sub' : 'bg-line group-hover:bg-sub/60'}`} />
          </button>
        ))}
      </div>

      <figure className="m-0 mt-3 w-full">
        <div className="relative mx-auto aspect-[1.1] max-h-[min(44vh,420px)] w-full sm:aspect-[1.45]">
          <BrainView view={s.view} highlight={s.parcels} marks label={hidden ? `${view.caption}; one structure highlighted` : `${view.caption}; highlighted: ${s.name}`} className="h-full w-full" />
        </div>
        <figcaption className="mt-1 text-center text-xs text-sub">{view.caption}</figcaption>
      </figure>

      <div className="mt-5 grid w-full grid-cols-[2.5rem_1fr_2.5rem] items-center gap-3">
        <Arrow label="previous region" onClick={() => go(-1)} noFocus={noFocus}>
          ←
        </Arrow>
        <div className="min-w-0 text-center" aria-live="polite">
          {hidden ? (
            <button type="button" {...noFocus} onClick={() => setShown(true)} className="rounded px-3 py-0.5 text-[1.6rem] leading-tight tracking-tight text-dim transition-colors hover:text-sub sm:text-[1.9rem]">
              ?
              <span className="ml-2 align-middle text-sm">space to reveal</span>
            </button>
          ) : (
            <h2 key={s.id} className="m-0 animate-fade-in text-[1.6rem] font-normal leading-tight tracking-tight text-accent sm:text-[1.9rem]">
              {s.name}
            </h2>
          )}
        </div>
        <Arrow label="next region" onClick={() => go(1)} noFocus={noFocus}>
          →
        </Arrow>
      </div>

      {/* The notes, as a two-column list: labels on the left, text left-aligned beside them. */}
      <dl key={`${s.id}-${hidden}`} className="m-0 mt-5 grid min-h-[6.5rem] w-full max-w-[38rem] animate-fade-in grid-cols-[3.5rem_1fr] items-baseline content-start gap-x-5 gap-y-3 text-base">
        {where && <Note term="where">{where}</Note>}
        {/* Hidden with the name: a function line often gives the name away. */}
        {card.does && !hidden && <Note term="does">{card.does}</Note>}
        {card.record && (
          <Note term="record" quiet>
            {card.record.correct} of {card.record.seen} right in recall and rush
          </Note>
        )}
        <Note term="review" quiet>
          {reviewLine(card.review)}
        </Note>
      </dl>

      {deck !== 'all' && (
        <div className="mt-7 flex w-full flex-wrap items-center justify-center gap-3 border-t border-line/50 pt-6 text-[0.95rem]">
          <span className="mr-1 text-sub">ready?</span>
          <button type="button" onClick={() => onQuiz('practice')} className="rounded bg-raised px-4 py-1.5 text-sub transition-colors hover:text-text">
            practice {deckName}
          </button>
          <button type="button" onClick={() => onQuiz('recall')} className="rounded bg-accent/15 px-4 py-1.5 text-accent transition-colors hover:bg-accent/25">
            recall {deckName}
          </button>
        </div>
      )}
    </div>
  );
}

function Arrow({ label, onClick, noFocus, children }: { label: string; onClick: () => void; noFocus: { onMouseDown: (e: MouseEvent) => void }; children: string }) {
  return (
    <button type="button" {...noFocus} onClick={onClick} aria-label={label} title={label} className="flex h-10 w-10 items-center justify-center rounded-full border border-line/70 text-sub transition-colors hover:border-sub hover:text-text">
      {children}
    </button>
  );
}

function Note({ term, quiet, children }: { term: string; quiet?: boolean; children: ReactNode }) {
  return (
    <>
      <dt className="text-right text-sm text-sub">{term}</dt>
      {/* Sentences read better in a proportional face than in the game's monospace. */}
      <dd className={`m-0 font-sans leading-[1.6] ${quiet ? 'text-[0.95rem] text-sub' : 'text-[1.0625rem] text-text'}`}>{children}</dd>
    </>
  );
}
