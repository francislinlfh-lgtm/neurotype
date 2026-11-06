import { useEffect, useRef, type ReactNode } from 'react';
import { DECKS, findStructure, type DeckId } from '../../anatomy/structures';
import { VIEWS } from '../../anatomy/views';
import { formatScore, splitRegions, type RegionResult, type RushSummary } from '../../game/scoring';
import type { SessionOutcome } from '../../storage/progress';
import { BrainView } from '../../viz/BrainView';
import { pct, secs } from '../format';
import { RushTrail } from './RushTrail';

interface Props {
  deck: DeckId;
  summary: RushSummary;
  outcome: SessionOutcome;
  /** Earlier scores on this deck, newest first. */
  previous: string[];
  onRestart: () => void;
}

/** How many missed regions get a thumbnail; any beyond this are listed by name. */
const THUMBS = 6;

export function RushResults({ deck, summary, outcome, previous, onRestart }: Props) {
  const restartRef = useRef<HTMLButtonElement>(null);
  useEffect(() => restartRef.current?.focus(), []);
  const { strong, weak } = splitRegions(summary);
  const prev = outcome.previousBest;

  let bestLine: ReactNode = null;
  if (outcome.isNewBest) {
    bestLine = <div className="text-accent">new personal best{prev ? ` · +${formatScore(summary.score - prev.value)}` : ''}</div>;
  } else if (prev) {
    const gap = prev.value - summary.score;
    bestLine = (
      <div className="text-sub">
        best <span className="text-text">{prev.label}</span> · {gap === 0 ? 'tied' : `${formatScore(gap)} to beat`}
      </div>
    );
  }

  const comboNote = outcome.isNewComboBest && outcome.previousComboBest !== null ? 'new best' : outcome.previousComboBest !== null ? `best ${outcome.previousComboBest}` : null;

  const stats: [string, string, string | null][] = [
    ['identified', String(summary.identified), summary.recovered ? `${summary.recovered} recovered` : null],
    ['accuracy', pct(summary.accuracy), null],
    ['max combo', String(summary.maxCombo), comboNote],
    ['avg correct time', secs(summary.meanCorrectMs), null],
  ];
  if (summary.slips > 0) stats.push(['typing slips', String(summary.slips), 'not counted']);

  return (
    <section className="mx-auto w-full max-w-[52rem] animate-fade-in" aria-label="results">
      <div className="flex flex-wrap items-end gap-x-14 gap-y-4">
        <div>
          <div className="text-lg text-sub">score</div>
          <div className="text-[3.6rem] leading-none text-accent tabular-nums">{formatScore(summary.score)}</div>
        </div>
        <div className="pb-1 text-sm">
          {bestLine}
          <div className="text-dim">rush · {DECKS[deck].label} · 60s</div>
        </div>
      </div>

      <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-3">
        {stats.map(([k, v, note]) => (
          <div key={k}>
            <dt className="text-sm text-sub">{k}</dt>
            <dd className="m-0 text-xl tabular-nums">
              {v}
              {note && <span className={`ml-2 text-xs ${note === 'new best' ? 'text-accent' : 'text-sub'}`}>{note}</span>}
            </dd>
          </div>
        ))}
      </dl>

      {summary.trail.length > 0 && (
        <div className="mt-8 max-w-[36rem]">
          <RushTrail marks={summary.trail} />
        </div>
      )}

      <div className="mt-10">
        <h3 className="mb-4 text-sm font-normal text-sub">missed</h3>
        {weak.length === 0 ? (
          <p className="m-0 text-sm text-dim">{summary.identified ? 'nothing missed. clean run.' : 'no answers this run.'}</p>
        ) : (
          <>
            <ul className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-5 p-0 sm:grid-cols-3">
              {weak.slice(0, THUMBS).map((r) => (
                <MissedCard key={r.structureId} region={r} />
              ))}
            </ul>
            {weak.length > THUMBS && (
              <p className="mt-4 mb-0 text-sm text-text/80">
                <span className="text-sub">also </span>
                {weak
                  .slice(THUMBS)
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

      <div className="mt-12 flex flex-wrap items-center gap-x-4 gap-y-3">
        <button
          ref={restartRef}
          type="button"
          onClick={onRestart}
          className="rounded bg-raised px-4 py-2 text-text transition-colors hover:bg-line/60 focus-visible:outline-accent"
        >
          play again
        </button>
        <span className="text-sm text-dim">enter</span>
        {previous.length > 0 && (
          <span className="text-sm text-dim tabular-nums sm:ml-auto">
            previous <span className="text-sub">{previous.slice(0, 5).join(' · ')}</span>
          </span>
        )}
      </div>
    </section>
  );
}

function MissedCard({ region }: { region: RegionResult }) {
  const s = findStructure(region.structureId);
  if (!s) return null;
  const parts: string[] = [];
  // Distinct wrong names, most recent first, so a repeated confusion shows once.
  const guesses = [...new Set([...region.guesses].reverse())];
  if (guesses.length) parts.push(`you said ${guesses.slice(0, 2).map((g) => `“${g}”`).join(', ')}`);
  if (region.skipped) parts.push(region.skipped > 1 ? `skipped ×${region.skipped}` : 'skipped');
  if (region.correct > 0) parts.push('got it later');
  const detail = parts.join(' · ') || 'missed';
  return (
    <li>
      <div className="aspect-[1.45] w-full">
        <BrainView view={s.view} highlight={s.parcels} label={`${VIEWS[s.view].caption}; ${s.name}`} className="h-full w-full" />
      </div>
      <div className="mt-1.5 text-sm text-text">{s.name}</div>
      <div className="text-xs text-sub">{detail}</div>
    </li>
  );
}
