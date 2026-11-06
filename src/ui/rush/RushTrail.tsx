import type { RushSummary } from '../../game/scoring';

interface Props {
  marks: RushSummary['trail'];
  /** Live: newest at the right, older marks fade out to the left, plus a "now" marker. */
  live?: boolean;
  /** Show the "now" marker (live only; hidden while a miss is being shown). */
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
export function RushTrail({ marks, live = false, current = false }: Props) {
  const offset = live ? Math.max(0, marks.length - LIVE_LIMIT) : 0;
  const shown = live ? marks.slice(offset) : marks;
  return (
    <div
      className={`flex items-end gap-[3px] ${live ? 'h-2 justify-center overflow-hidden' : 'flex-wrap gap-y-2'}`}
      style={live ? { maskImage: 'linear-gradient(to right, transparent, #000 35%)', WebkitMaskImage: 'linear-gradient(to right, transparent, #000 35%)' } : undefined}
      aria-hidden
    >
      {shown.map((m, i) => (
        <span
          // Absolute index as key, so existing bars never re-animate as the row shifts.
          key={offset + i}
          className={`block w-2.5 shrink-0 rounded-full ${m.milestone ? 'h-[7px]' : 'h-[3px]'} ${COLOR[m.mark]} ${live ? 'animate-tick-in' : ''}`}
        />
      ))}
      {live && current && <span className="block h-[3px] w-2.5 shrink-0 rounded-full bg-line" />}
    </div>
  );
}
