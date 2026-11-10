import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DECKS, type DeckId } from '../../anatomy/structures';
import { msUntilNextDay } from '../../game/daily';
import { formatScore, splitRegions, type RegionResult, type RushSummary } from '../../game/scoring';
import type { RushComparison } from '../../storage/progress';
import { pct, secs } from '../format';
import { MissedCard } from '../MissedCard';
import { RushTrail } from './RushTrail';

/** Daily challenge results replace "play again" with sharing and the time to the next one. */
export interface DailyInfo {
  /** "daily #3 · lobes" */
  title: string;
  /** Spoiler-free text for "copy result". */
  share: string;
}

interface Props {
  deck: DeckId;
  summary: RushSummary;
  /** How the run compared with personal bests; null for a daily run that was left early. */
  outcome: RushComparison | null;
  /** Earlier scores on this deck, newest first. */
  previous: string[];
  onRestart: () => void;
  /** Start a review of these structure ids. */
  onReview: (ids: string[]) => void;
  daily?: DailyInfo;
}

/** How many missed regions get a thumbnail; any beyond this are listed by name. */
const THUMBS = 6;

export function RushResults({ deck, summary, outcome, previous, onRestart, onReview, daily }: Props) {
  const restartRef = useRef<HTMLButtonElement>(null);
  useEffect(() => restartRef.current?.focus(), []);
  const { strong, weak } = splitRegions(summary);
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

  const prevCombo = outcome?.previousComboBest ?? null;
  const comboNote = prevCombo === null ? null : outcome?.isNewComboBest ? 'new best' : `best ${prevCombo}`;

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
          <div className="text-dim">{daily ? daily.title : `rush · ${DECKS[deck].label} · 60s`}</div>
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

      {strong.length > 0 && (
        <p className="mt-8 mb-0 text-sm leading-relaxed">
          <span className="text-sub">identified </span>
          <span className="text-text/80">{strong.map((r) => r.name).join(' · ')}</span>
        </p>
      )}

      <div className="mt-12 flex flex-wrap items-center gap-x-4 gap-y-3">
        {/* The most useful next step goes first: share a daily, otherwise go over what was missed. */}
        <button
          ref={restartRef}
          type="button"
          onClick={daily ? share : missed.length ? () => onReview(missed) : onRestart}
          className="rounded bg-raised px-4 py-2 text-text transition-colors hover:bg-line/60 focus-visible:outline-accent"
        >
          {daily ? 'copy result' : missed.length ? `review mistakes (${missed.length})` : 'play again'}
        </button>
        <span className={`text-sm ${shared === 'copied' ? 'text-accent' : 'text-dim'}`} role="status">
          {shared === 'copied' ? 'copied' : 'enter'}
        </span>
        {missed.length > 0 && (
          <button type="button" onClick={daily ? () => onReview(missed) : onRestart} className="rounded px-3 py-2 text-sub transition-colors hover:text-text">
            {daily ? `review mistakes (${missed.length})` : 'play again'}
          </button>
        )}
        {previous.length > 0 && (
          <span className="text-sm text-dim tabular-nums sm:ml-auto">
            previous <span className="text-sub">{previous.slice(0, 5).join(' · ')}</span>
          </span>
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
      {minutes % 60}m · rush any time
    </p>
  );
}

/** "you said “frontal” · got it later" */
function missDetail(region: RegionResult): string {
  const parts: string[] = [];
  // Distinct wrong names, most recent first, so a repeated confusion shows once.
  const guesses = [...new Set([...region.guesses].reverse())];
  if (guesses.length) parts.push(`you said ${guesses.slice(0, 2).map((g) => `“${g}”`).join(', ')}`);
  if (region.skipped) parts.push(region.skipped > 1 ? `skipped ×${region.skipped}` : 'skipped');
  if (region.correct > 0) parts.push('got it later');
  return parts.join(' · ') || 'missed';
}
