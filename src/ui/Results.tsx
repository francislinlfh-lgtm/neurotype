import { useEffect, useRef } from 'react';
import { splitRegions, type PracticeSummary, type RecallSummary, type RegionResult } from '../game/scoring';
import type { Config } from '../game/types';
import type { SessionOutcome } from '../storage/progress';
import { pct } from './format';
import { MissedCard } from './MissedCard';

interface Props {
  config: Config;
  summary: PracticeSummary | RecallSummary;
  outcome: SessionOutcome;
  onRestart: () => void;
  /** Start a review of these structure ids. */
  onReview: (ids: string[]) => void;
}

/** How many missed regions get a card with a thumbnail; any beyond this are listed by name. */
const CARDS = 6;

export function Results({ config, summary, outcome, onRestart, onReview }: Props) {
  const restartRef = useRef<HTMLButtonElement>(null);
  useEffect(() => restartRef.current?.focus(), []);
  const { weak } = splitRegions(summary);
  const missed = weak.map((r) => r.structureId);
  const reviewing = Boolean(config.review);

  const big: [string, string][] =
    summary.mode === 'practice'
      ? [
          ['wpm', String(Math.round(summary.wpm))],
          ['acc', pct(summary.accuracy)],
        ]
      : [
          ['acc', pct(summary.accuracy)],
          ['first try', `${summary.firstTry}/${summary.resolved}`],
        ];

  return (
    <section className="mx-auto w-full max-w-[52rem] animate-fade-in" aria-label="results">
      <div className="flex flex-wrap items-end gap-x-14 gap-y-4">
        {big.map(([k, v]) => (
          <div key={k}>
            <div className="text-lg text-sub">{k}</div>
            <div className="text-[3.6rem] leading-none text-accent tabular-nums">{v}</div>
          </div>
        ))}
        <div className="pb-1 text-sm">
          {outcome.isNewBest ? (
            <div className="text-accent">new personal best</div>
          ) : outcome.previousBest ? (
            <div className="text-sub">
              best <span className="text-text">{outcome.previousBest.label}</span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-x-2 gap-y-3 text-sm">
        {/* Going over what was missed is the most useful next step, so it comes first. */}
        <button
          ref={restartRef}
          type="button"
          onClick={missed.length ? () => onReview(missed) : onRestart}
          className="rounded bg-raised px-4 py-2 text-text transition-colors hover:bg-line/60 focus-visible:outline-accent"
        >
          {missed.length ? `${reviewing ? 'review again' : 'review mistakes'} (${missed.length})` : reviewing ? 'done' : 'restart'}
        </button>
        {missed.length > 0 && (
          <button type="button" onClick={onRestart} className="rounded px-3 py-2 text-sub transition-colors hover:text-text">
            {reviewing ? 'done' : 'restart'}
          </button>
        )}
      </div>

      {weak.length === 0 ? (
        <p className="mt-10 mb-0 text-sm text-dim">{(summary.mode === 'recall' ? summary.identified : summary.completed) ? 'nothing missed' : 'no answers'}</p>
      ) : summary.mode === 'recall' ? (
        // Recall is about identifying: each miss gets its figure and how to find it next time.
        <div className="mt-10">
          <ul className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-5 p-0 sm:grid-cols-3" aria-label="missed">
            {weak.slice(0, CARDS).map((r) => (
              <MissedCard key={r.structureId} region={r} detail={detail(r)} />
            ))}
          </ul>
          {weak.length > CARDS && (
            <p className="mt-4 mb-0 text-sm text-text/80">
              <span className="text-sub">also </span>
              {weak
                .slice(CARDS)
                .map((r) => r.name)
                .join(' · ')}
            </p>
          )}
        </div>
      ) : (
        <ul className="mt-10 mb-0 max-w-[24rem] list-none space-y-1.5 p-0" aria-label="to review">
          {weak.map((r) => (
            <li key={r.structureId} className="flex items-baseline justify-between gap-4">
              <span className="text-text">{r.name}</span>
              <span className="shrink-0 text-xs text-sub tabular-nums">{r.skipped ? 'skipped' : r.charAccuracy !== null ? pct(r.charAccuracy) : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** What went wrong, for the line under a missed region. */
function detail(r: RegionResult): string {
  if (r.confused.length) return `you said ${r.confused.slice(0, 2).join(', ')}`;
  if (r.spelling.length) return `spelled “${r.spelling[0]}”`;
  return r.skipped ? 'skipped' : '';
}
