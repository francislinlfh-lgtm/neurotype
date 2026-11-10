import { whereIs } from '../anatomy/landmarks';
import { findStructure, structureNamed } from '../anatomy/structures';
import { VIEWS } from '../anatomy/views';
import type { RegionResult } from '../game/scoring';
import { BrainView } from '../viz/BrainView';

/**
 * A missed region on a results screen: the answer lit on its figure, the structure it was
 * mistaken for shown in red when it is on the same figure, and how to find it next time.
 */
export function MissedCard({ region, detail }: { region: RegionResult; detail: string }) {
  const s = findStructure(region.structureId);
  if (!s) return null;
  const mixedUp = region.confused[0] ? structureNamed(region.confused[0], s.view) : undefined;
  const guess = mixedUp && mixedUp.view === s.view ? mixedUp.parcels.filter((p) => !s.parcels.includes(p)) : undefined;
  const where = whereIs(s);
  return (
    <li>
      <div className="aspect-[1.45] w-full">
        <BrainView view={s.view} highlight={s.parcels} guess={guess} label={`${VIEWS[s.view].caption}; ${s.name}`} className="h-full w-full" />
      </div>
      <div className="mt-1.5 text-sm text-text">{s.name}</div>
      <div className="text-xs text-sub">
        {detail}
        {guess && guess.length > 0 && <span className="text-error/80"> · in red</span>}
      </div>
      {where && <div className="mt-1 text-xs leading-snug text-dim">{where}</div>}
    </li>
  );
}
