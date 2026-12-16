import type { RushSummary } from '../../game/scoring';

interface Props {
  marks: RushSummary['trail'];
  /** Show the "now" marker (hidden while a miss is being shown). */
  current?: boolean;
}

// 23 marks + the now-marker fill the live row (24 × 10px + 23 × 3px gaps) exactly.
const LIVE_LIMIT = 23;

const COLOR = { hit: 'bg-accent', miss: 'bg-error/80', skip: 'bg-sub/60' } as const;

/**
 * The run as a row of short bars: one per region, accent for identified, red for a miss,
 * grey for a skip. Bars at a combo milestone stand taller. It is the momentum cue: each
 * answer adds a bar on the right; once the row is full, older bars slide out to the left.
 */
export function RushTrail({ marks, current = false }: Props) {
  const offset = Math.max(0, marks.length - LIVE_LIMIT);
  const mask = 'linear-gradient(to right, transparent, #000 35%)';
  return (
    <div className="flex h-2 items-end justify-center gap-[3px] overflow-hidden" style={{ maskImage: mask, WebkitMaskImage: mask }} aria-hidden>
      {marks.slice(offset).map((m, i) => (
        <span
          // Absolute index as key, so existing bars never re-animate as the row shifts.
          key={offset + i}
          className={`block w-2.5 shrink-0 animate-tick-in rounded-full ${m.milestone ? 'h-[7px]' : 'h-[3px]'} ${COLOR[m.mark]}`}
        />
      ))}
      {current && <span className="block h-[3px] w-2.5 shrink-0 rounded-full bg-line" />}
    </div>
  );
}
