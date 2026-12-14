import { useEffect, useRef } from 'react';
import { DECKS } from '../anatomy/structures';
import { splitRegions, type PracticeSummary, type RecallSummary, type RegionResult, type Summary } from '../game/scoring';
import { LENGTHS, type Config } from '../game/types';
import type { SessionOutcome } from '../storage/progress';
import { pct, secs } from './format';
import { MissedCard } from './MissedCard';

interface Props {
  config: Config;
  summary: PracticeSummary | RecallSummary;
  outcome: SessionOutcome;
  /** Labels of earlier sessions with the same settings, newest first. */
  previous: string[];
  onRestart: () => void;
  /** Start a review of these structure ids. */
  onReview: (ids: string[]) => void;
}

/** How many missed regions get a card with a thumbnail; any beyond this are listed by name. */
const CARDS = 6;

export function Results({ config, summary, outcome, previous, onRestart, onReview }: Props) {
  const restartRef = useRef<HTMLButtonElement>(null);
  useEffect(() => restartRef.current?.focus(), []);
  const { strong, weak } = splitRegions(summary);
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
          ['identified', `${summary.identified}/${summary.resolved}`],
        ];

  const small: [string, string][] =
    summary.mode === 'practice'
      ? [
          ['terms', String(summary.completed)],
          ['skipped', String(summary.skipped)],
          ['time', secs(summary.durationMs)],
        ]
      : [
          ['avg correct time', secs(summary.meanCorrectMs)],
          ['first try', `${summary.firstTry}/${summary.resolved}`],
          ['attempts', String(summary.attempts)],
          ['time', secs(summary.durationMs)],
        ];

  const settings = config.review
    ? `${config.due ? 'due today' : `review · ${DECKS[config.deck].label}`} · ${config.review.length} ${config.review.length === 1 ? 'region' : 'regions'}`
    : `${config.mode} · ${DECKS[config.deck].label} · ${LENGTHS[config.length].label === '10' ? '10 questions' : LENGTHS[config.length].label}`;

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
          <div className="text-dim">{settings}</div>
          {config.due && <div className="mt-1 text-dim">spaced review feels harder than cramming; that effort is what makes it last</div>}
        </div>
      </div>

      <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-3">
        {small.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-sub">{k}</dt>
            <dd className="m-0 text-xl tabular-nums">{v}</dd>
          </div>
        ))}
        {previous.length > 0 && (
          <div>
            <dt className="text-sm text-sub">previous</dt>
            <dd className="m-0 text-xl text-sub tabular-nums">{previous.slice(0, 5).join(' · ')}</dd>
          </div>
        )}
      </dl>

      {summary.mode === 'recall' ? (
        // Recall is about identifying: each miss gets its figure and how to find it next time.
        <>
          <div className="mt-10">
            <h3 className="mb-4 text-sm font-normal text-sub">needs more practice</h3>
            {weak.length === 0 ? (
              <p className="m-0 text-sm text-dim">{summary.identified ? 'nothing missed. clean run.' : 'no answers this session.'}</p>
            ) : (
              <>
                <ul className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-5 p-0 sm:grid-cols-3">
                  {weak.slice(0, CARDS).map((r) => (
                    <MissedCard key={r.structureId} region={r} detail={detail(r, 'recall')} />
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
              </>
            )}
          </div>
          {strong.length > 0 && (
            <p className="mt-8 mb-0 text-sm leading-relaxed">
              <span className="text-sub">identified </span>
              <span className="text-text/80">{strong.map((r) => r.name).join(' · ')}</span>
            </p>
          )}
        </>
      ) : (
        <div className="mt-10 grid gap-8 sm:grid-cols-2">
          <RegionList title="review these terms" empty="nothing missed" regions={weak} mode={summary.mode} weak />
          <RegionList title="typed cleanly" empty="none yet" regions={strong} mode={summary.mode} />
        </div>
      )}

      <div className="mt-12 flex flex-wrap items-center gap-x-4 gap-y-3">
        {/* Going over what was missed is the most useful next step, so it comes first. */}
        <button
          ref={restartRef}
          type="button"
          onClick={missed.length ? () => onReview(missed) : onRestart}
          className="rounded bg-raised px-4 py-2 text-text transition-colors hover:bg-line/60 focus-visible:outline-accent"
        >
          {missed.length ? `${reviewing ? 'review again' : 'review mistakes'} (${missed.length})` : reviewing ? 'done' : 'restart'}
        </button>
        <span className="text-sm text-dim">enter</span>
        {missed.length > 0 && (
          <button type="button" onClick={onRestart} className="rounded px-3 py-2 text-sub transition-colors hover:text-text">
            {reviewing ? 'done' : 'restart'}
          </button>
        )}
      </div>
    </section>
  );
}

function RegionList({ title, empty, regions, mode, weak }: { title: string; empty: string; regions: RegionResult[]; mode: Summary['mode']; weak?: boolean }) {
  return (
    <div>
      <h3 className="mb-3 text-sm font-normal text-sub">{title}</h3>
      {regions.length === 0 ? (
        <p className="m-0 text-sm text-dim">{empty}</p>
      ) : (
        <ul className="m-0 list-none space-y-1.5 p-0">
          {regions.map((r) => (
            <li key={r.structureId} className="flex items-baseline justify-between gap-4">
              <span className={weak ? 'text-text' : 'text-text/80'}>{r.name}</span>
              <span className="shrink-0 text-xs text-sub tabular-nums">{detail(r, mode)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function detail(r: RegionResult, mode: Summary['mode']): string {
  const parts: string[] = [];
  if (r.asked > 1) parts.push(`×${r.asked}`);
  if (mode === 'recall') {
    if (r.skipped) parts.push(r.skipped > 1 ? `skipped ${r.skipped}` : 'skipped');
    if (r.confused.length) parts.push(`you said ${r.confused.slice(0, 2).join(', ')}`);
    else if (r.wrong) parts.push(`${r.wrong} wrong`);
    if (r.spelling.length) parts.push(`spelled “${r.spelling[0]}”`);
    if (r.meanMs !== null) parts.push(secs(r.meanMs));
  } else {
    if (r.skipped) parts.push('skipped');
    if (r.charAccuracy !== null) parts.push(pct(r.charAccuracy));
  }
  return parts.join(' · ');
}
