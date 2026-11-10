import { VIEWS, type ViewId } from '../anatomy/views';

/**
 * Rough measurements of atlas paths. Curves are treated as straight lines between their
 * points, which is close enough to compare sizes and find which side a parcel is on.
 */

const PAIR = /(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g;

function subpaths(d: string): [number, number][][] {
  return d
    .split(/(?=M)/i)
    .map((part) => [...part.matchAll(PAIR)].map((m) => [Number(m[1]), Number(m[2])] as [number, number]))
    .filter((pts) => pts.length > 2);
}

/** Shoelace area of a path's outline. Holes are rare enough to ignore. */
export function pathArea(d: string): number {
  let total = 0;
  for (const pts of subpaths(d)) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]!;
      const [x2, y2] = pts[(i + 1) % pts.length]!;
      a += x1 * y2 - x2 * y1;
    }
    total += Math.abs(a) / 2;
  }
  return total;
}

function meanX(d: string): number {
  const xs = subpaths(d).flat().map(([x]) => x);
  return xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
}

/** Share of the figure's area the given parcels cover. */
export function coverage(view: ViewId, parcels: readonly string[]): number {
  const { atlas } = VIEWS[view];
  const [, , w, h] = atlas.viewBox;
  const area = parcels.reduce((a, id) => a + (atlas.parcels[id] ? pathArea(atlas.parcels[id]) : 0), 0);
  return area / (w * h);
}

const sideCache = new Map<ViewId, 'left' | 'right' | null>();

/**
 * Which side of the figure the subject's left hemisphere is drawn on, worked out from the
 * atlas's own "-left" and "-right" parcels. Null for views without paired parcels.
 */
export function leftSide(view: ViewId): 'left' | 'right' | null {
  if (sideCache.has(view)) return sideCache.get(view)!;
  const { parcels } = VIEWS[view].atlas;
  const mean = (suffix: string) => {
    const xs = Object.entries(parcels)
      .filter(([id]) => id.endsWith(suffix))
      .map(([, d]) => meanX(d));
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const l = mean('-left');
  const r = mean('-right');
  const side = l === null || r === null ? null : l < r ? 'left' : 'right';
  sideCache.set(view, side);
  return side;
}
