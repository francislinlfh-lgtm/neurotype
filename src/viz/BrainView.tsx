import { memo } from 'react';
import { VIEWS, type ViewId } from '../anatomy/views';

export type HighlightTone = 'target' | 'revealed' | 'missed';

interface Props {
  view: ViewId;
  highlight: readonly string[];
  tone?: HighlightTone;
  className?: string;
  /** Rush: near-instant transitions between regions. */
  fast?: boolean;
  /** Accessible description. Must never contain the answer in Recall. */
  label: string;
}

/**
 * Draws one atlas panel. Geometry comes straight from the generated atlas module; this
 * component only decides which parcels are lit.
 */
function BrainViewImpl({ view, highlight, tone = 'target', className, fast, label }: Props) {
  const meta = VIEWS[view];
  const { atlas } = meta;
  const lit = new Set(highlight);
  const [x, y, w, h] = atlas.viewBox;
  return (
    <svg
      key={view}
      viewBox={`${x} ${y} ${w} ${h}`}
      className={`animate-fade-in ${fast ? 'brain-fast' : ''} ${className ?? ''}`}
      role="img"
      aria-label={label}
      preserveAspectRatio="xMidYMid meet"
    >
      {atlas.outline.map((d, i) => (
        <path key={`o${i}`} d={d} className={meta.outline === 'silhouette' ? 'silhouette' : 'contour'} />
      ))}
      {atlas.cavities?.map((d, i) => <path key={`c${i}`} d={d} className="cavity" />)}
      {Object.entries(atlas.parcels).map(([id, d]) => (
        <path key={id} d={d} className="parcel" data-parcel={id} data-on={lit.has(id) ? tone : undefined} />
      ))}
    </svg>
  );
}

export const BrainView = memo(BrainViewImpl);
