import { visibleFact } from '../game/facts';
import type { State } from '../game/machine';

/** What a region does. Room for it is always reserved, so nothing jumps when it changes. */
export function RegionFact({ state }: { state: State }) {
  const fact = visibleFact(state);
  return (
    <p className="m-0 mx-auto mt-2 min-h-10 max-w-[58rem] text-center text-sm leading-5 text-sub lg:min-h-5">
      {fact && (
        <span key={fact.key} className="animate-fade-in">
          {fact.name && <span className="text-text/85">{fact.name} · </span>}
          {fact.text}
        </span>
      )}
    </p>
  );
}
