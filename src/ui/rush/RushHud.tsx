import { activeMs, type State } from '../../game/machine';
import { formatScore } from '../../game/scoring';
import { multiplier, RUSH } from '../../game/types';
import { pct } from '../format';

/**
 * Live readout: countdown on the left (where every mode keeps its clock), then accuracy,
 * combo and score. Values change in place; the only motion is a brief pop on a combo
 * milestone, a struck-through old combo when it breaks, and a "+points" tick on the score.
 */
export function RushHud({ state, clock }: { state: State; clock: number }) {
  const remaining = Math.max(0, Math.ceil((RUSH.durationMs - activeMs(state, clock)) / 1000));
  const resolved = state.records.filter((r) => r.outcome !== 'unfinished');
  const correct = resolved.filter((r) => r.outcome === 'correct').length;
  const mult = multiplier(state.combo);
  const ready = state.status === 'ready';
  const popping = state.milestone !== null && state.milestone.combo === state.combo;
  // The combo counts that unlock ×2, ×3 and ×4 (see multiplier()).
  const steps = [0, 5, 10, 20];
  const step = steps.filter((n) => state.combo >= n).length - 1;
  const next = step < steps.length - 1 ? { mult: step + 2, left: steps[step + 1]! - state.combo } : null;
  const toNext = next ? (state.combo - steps[step]!) / (steps[step + 1]! - steps[step]!) : 1;

  return (
    <div className="flex w-full max-w-[52rem] items-baseline justify-between gap-4 px-1 tabular-nums">
      <span className={`text-[1.35rem] ${ready ? 'text-dim' : 'text-accent'}`}>{remaining}</span>
      <div className="flex items-baseline gap-5 text-sm sm:gap-8">
        <span className="text-sub">
          acc <span className="text-text">{resolved.length ? pct(correct / resolved.length) : '–'}</span>
        </span>
        <span className="relative text-sub" title={next ? `${next.left} more in a row for ×${next.mult}` : 'top multiplier'}>
          combo{' '}
          <span
            key={popping ? `m${state.milestone!.nonce}` : `g${state.gain?.nonce ?? 'none'}`}
            className={`inline-block min-w-[1.2ch] text-text ${popping ? 'animate-pop' : state.combo > 0 ? 'animate-bump' : ''}`}
          >
            {state.combo}
          </span>
          <span className={mult > 1 ? 'text-accent' : 'text-dim'}> ×{mult}</span>
          {/* Progress toward the next multiplier. Full (and accent) once ×4 is reached. */}
          <span aria-hidden className="absolute inset-x-0 -bottom-1.5 h-[2px] overflow-hidden rounded-full bg-line/70">
            <span className="block h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${Math.round(toNext * 100)}%`, opacity: next ? 0.75 : 1 }} />
          </span>
          {state.comboLost && (
            <span key={state.comboLost.nonce} className="pointer-events-none absolute -top-4 left-[3.2rem] animate-fade-out text-xs text-error/80 line-through">
              {state.comboLost.combo}
            </span>
          )}
        </span>
        <span className="relative min-w-[4ch] text-right text-[1.35rem] text-text">
          {formatScore(state.score)}
          {state.gain && (
            <span key={state.gain.nonce} className="pointer-events-none absolute -top-3.5 right-0 animate-rise text-xs text-accent">
              +{state.gain.points}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
