import { useEffect, useRef } from 'react';
import { DECKS } from '../anatomy/structures';
import { splitRegions, type PracticeSummary, type RecallSummary, type RegionResult, type Summary } from '../game/scoring';
import { LENGTHS, type Config } from '../game/types';
import type { SessionOutcome } from '../storage/progress';
import { pct, secs } from './format';

interface Props {
  config: Config;
  summary: PracticeSummary | RecallSummary;
  outcome: SessionOutcome;
  /** Labels of earlier sessions with the same settings, newest first. */
  previous: string[];
  onRestart: () => void;
}

export function Results({ config, summary, outcome, previous, onRestart }: Props) {
  const restartRef = useRef<HTMLButtonElement>(null);
  useEffect(() => restartRef.current?.focus(), []);
  const { strong, weak } = splitRegions(summary);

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

  const settings = `${config.mode} · ${DECKS[config.deck].label} · ${LENGTHS[config.length].label === '10' ? '10 questions' : LENGTHS[config.length].label}`;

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

      <div className="mt-10 grid gap-8 sm:grid-cols-2">
        <RegionList title={summary.mode === 'recall' ? 'needs more practice' : 'review these terms'} empty="nothing missed" regions={weak} mode={summary.mode} weak />
        <RegionList title={summary.mode === 'recall' ? 'identified' : 'typed cleanly'} empty="none yet" regions={strong} mode={summary.mode} />
      </div>

      <div className="mt-12 flex items-center gap-4">
        <button
          ref={restartRef}
          type="button"
          onClick={onRestart}
          className="rounded bg-raised px-4 py-2 text-text transition-colors hover:bg-line/60 focus-visible:outline-accent"
        >
          restart
        </button>
        <span className="text-sm text-dim">enter</span>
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
    if (r.wrong) parts.push(`${r.wrong} wrong`);
    if (r.spelling.length) parts.push(`spelled “${r.spelling[0]}”`);
    if (r.meanMs !== null) parts.push(secs(r.meanMs));
  } else {
    if (r.skipped) parts.push('skipped');
    if (r.charAccuracy !== null) parts.push(pct(r.charAccuracy));
  }
  return parts.join(' · ');
}
