import { useEffect, useRef, useState, type ReactNode } from 'react';
import { msUntilNextDay } from '../../game/daily';
import { formatScore, splitRegions, type RegionResult, type RushSummary } from '../../game/scoring';
import type { RushComparison } from '../../storage/progress';
import { pct } from '../format';
import { MissedCard } from '../MissedCard';

/** Daily challenge results replace "play again" with sharing and the time to the next one. */
export interface DailyInfo {
  /** "daily #3 · lobes" */
  title: string;
  /** Spoiler-free text for "copy result". */
  share: string;
}

interface Props {
  summary: RushSummary;
  /** How the run compared with personal bests; null for a daily run that was left early. */
  outcome: RushComparison | null;
  onRestart: () => void;
  /** Start a review of these structure ids. */
  onReview: (ids: string[]) => void;
  daily?: DailyInfo;
}

/** How many missed regions get a thumbnail; any beyond this are listed by name. */
const THUMBS = 6;

export function RushResults({ summary, outcome, onRestart, onReview, daily }: Props) {
  const restartRef = useRef<HTMLButtonElement>(null);
  useEffect(() => restartRef.current?.focus(), []);
  const { weak } = splitRegions(summary);
  const missed = weak.map((r) => r.structureId);
  const prev = outcome?.previousBest ?? null;
  const [shared, setShared] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (shared !== 'copied') return;
    const id = window.setTimeout(() => setShared('idle'), 2000);
    return () => window.clearTimeout(id);
  }, [shared]);

  const share = async () => {
    if (!daily) return;
    // Phones get the share sheet; everything else copies to the clipboard.
    if (window.matchMedia?.('(pointer: coarse)').matches && navigator.share) {
      try {
        await navigator.share({ text: daily.share });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(daily.share);
      setShared('copied');
    } catch {
      setShared('failed'); // shows the text, selected, to copy by hand
    }
  };

  let bestLine: ReactNode = null;
  if (outcome?.isNewBest) {
    bestLine = <div className="text-accent">new personal best{prev ? ` · +${formatScore(summary.score - prev.value)}` : ''}</div>;
  } else if (prev) {
    const gap = prev.value - summary.score;
    bestLine = (
      <div className="text-sub">
        best <span className="text-text">{prev.label}</span> · {gap === 0 ? 'tied' : `${formatScore(gap)} to beat`}
      </div>
    );
  }

  const stats: [string, string][] = [
    ['identified', String(summary.identified)],
    ['acc', pct(summary.accuracy)],
    ['best combo', String(summary.maxCombo)],
  ];

  return (
    <section className="mx-auto w-full max-w-[52rem] animate-fade-in" aria-label="results">
      <div className="flex flex-wrap items-end gap-x-14 gap-y-4">
        <div>
          <div className="text-lg text-sub">score</div>
          <div className="text-[3.6rem] leading-none text-accent tabular-nums">{formatScore(summary.score)}</div>
        </div>
        <div className="pb-1 text-sm">
          {bestLine}
          {daily && <div className="text-dim">{daily.title}</div>}
        </div>
      </div>

      <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-3">
        {stats.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-sub">{k}</dt>
            <dd className="m-0 text-xl tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-7 flex flex-wrap items-center gap-x-2 gap-y-3 text-sm">
        {/* The most useful next step goes first: share a daily, otherwise go over what was missed. */}
        <button
          ref={restartRef}
          type="button"
          onClick={daily ? share : missed.length ? () => onReview(missed) : onRestart}
          className="rounded bg-raised px-4 py-2 text-text transition-colors hover:bg-line/60 focus-visible:outline-accent"
        >
          {daily ? 'copy result' : missed.length ? `review mistakes (${missed.length})` : 'play again'}
        </button>
        <span className="text-sm text-accent empty:hidden" role="status">
          {shared === 'copied' && 'copied'}
        </span>
        {missed.length > 0 && (
          <button type="button" onClick={daily ? () => onReview(missed) : onRestart} className="rounded px-3 py-2 text-sub transition-colors hover:text-text">
            {daily ? `review mistakes (${missed.length})` : 'play again'}
          </button>
        )}
      </div>

      {daily && shared === 'failed' && (
        <textarea
          readOnly
          autoFocus
          value={daily.share}
          rows={daily.share.split('\n').length}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="result to copy"
          className="mt-4 block w-full max-w-[28rem] resize-none rounded bg-raised p-3 text-sm leading-relaxed text-text outline-none"
        />
      )}

      {daily && <NextDaily />}

      <div className="mt-10">
        {weak.length === 0 ? (
          <p className="m-0 text-sm text-dim">{summary.identified ? 'nothing missed' : 'no answers'}</p>
        ) : (
          <>
            <ul className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-5 p-0 sm:grid-cols-3" aria-label="missed">
              {weak.slice(0, THUMBS).map((r) => (
                <MissedCard key={r.structureId} region={r} detail={missDetail(r)} />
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
    </section>
  );
}

/** "next daily in 5h 12m". The app deals the new one itself when the day changes. */
function NextDaily() {
  const [ms, setMs] = useState(() => msUntilNextDay());
  useEffect(() => {
    const id = window.setInterval(() => setMs(msUntilNextDay()), 10_000);
    return () => window.clearInterval(id);
  }, []);
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(minutes / 60);
  return (
    <p className="mt-4 mb-0 text-sm text-dim tabular-nums">
      next daily in {h > 0 ? `${h}h ` : ''}
      {minutes % 60}m
    </p>
  );
}

/** "you said “frontal”" */
function missDetail(region: RegionResult): string {
  // Distinct wrong names, most recent first, so a repeated confusion shows once.
  const guesses = [...new Set([...region.guesses].reverse())];
  if (guesses.length) return `you said ${guesses.slice(0, 2).map((g) => `“${g}”`).join(', ')}`;
  return region.skipped ? 'skipped' : '';
}
