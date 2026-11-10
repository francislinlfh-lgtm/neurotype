import { visibleFact } from '../game/facts';
import type { State } from '../game/machine';

/**
 * Notes under the answer: where the region is, then what it does. Room for them is always
 * reserved (two lines; one in Rush on wide screens), so nothing jumps when they change.
 */
export function RegionFact({ state }: { state: State }) {
  const fact = visibleFact(state);
  const rush = state.config.mode === 'rush';
  return (
    <div className={`mx-auto mt-2 min-h-10 max-w-[58rem] text-center text-sm leading-5 ${rush ? 'lg:min-h-5' : ''}`}>
      {fact && (
        <div key={fact.key} className="animate-fade-in">
          {(fact.where || fact.label) && (
            <p className="m-0 text-sub">
              {fact.label && <span className="text-dim">{fact.label} · </span>}
              {fact.name && <span className={fact.label === 'you named' ? 'text-error/90' : 'text-text/85'}>{fact.name}</span>}
              {fact.name && (fact.where || fact.text) && ' · '}
              {fact.where ?? (fact.label ? fact.text : null)}
            </p>
          )}
          {fact.text && !fact.label && (
            <p className={`m-0 ${fact.where ? 'text-dim' : 'text-sub'}`}>
              {!fact.where && fact.name && <span className="text-text/85">{fact.name} · </span>}
              {fact.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
