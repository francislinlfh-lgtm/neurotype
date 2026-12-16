import { memo, useMemo } from 'react';
import { VIEWS, type ViewId } from '../anatomy/views';
import { coverage, leftSide, pathArea } from './geometry';

export type HighlightTone = 'target' | 'revealed' | 'missed' | 'damaged';

interface Props {
  view: ViewId;
  highlight: readonly string[];
  tone?: HighlightTone;
  /** Parcels of a structure the player named instead, drawn in the error color. */
  guess?: readonly string[];
  /** Orientation letters beside the figure (anterior/posterior, left/right). */
  marks?: boolean;
  className?: string;
  /** Rush: near-instant transitions between regions. */
  fast?: boolean;
  /** Makes the parcels tappable: called with the atlas id of the one that was hit. */
  onPick?: (parcel: string) => void;
  /** Accessible description. Must never contain the answer in Recall. */
  label: string;
}

/** Highlights covering less of the figure than this get a halo so they can't be missed. */
const SMALL = 0.018;

/**
 * Draws one atlas panel. Geometry comes straight from the generated atlas module; this
 * component only decides which parcels are lit.
 */
function BrainViewImpl({ view, highlight, tone = 'target', guess, marks, className, fast, onPick, label }: Props) {
  const meta = VIEWS[view];
  const { atlas } = meta;
  const lit = new Set(highlight);
  const wrong = new Set((guess ?? []).filter((id) => !lit.has(id)));
  const [x, y, w, h] = atlas.viewBox;
  const small = useMemo(() => highlight.length > 0 && coverage(view, highlight) < SMALL, [view, highlight]);
  // Tap targets, biggest first, so a small parcel (and the margin around it) wins over its neighbour.
  const targets = useMemo(() => (onPick ? Object.entries(atlas.parcels).sort(([, a], [, b]) => pathArea(b) - pathArea(a)) : []), [onPick !== undefined, atlas]);
  // Halo width and letter size in atlas units, so they look the same on every panel.
  const unit = Math.max(w, h) / 100;

  return (
    <svg
      key={view}
      viewBox={`${x} ${y} ${w} ${h}`}
      className={`animate-fade-in overflow-visible ${fast ? 'brain-fast' : ''} ${className ?? ''}`}
      role="img"
      aria-label={label}
      preserveAspectRatio="xMidYMid meet"
    >
      {atlas.outline.map((d, i) => (
        <path key={`o${i}`} d={d} className={meta.outline === 'silhouette' ? 'silhouette' : 'contour'} />
      ))}
      {atlas.cavities?.map((d, i) => <path key={`c${i}`} d={d} className="cavity" />)}
      {Object.entries(atlas.parcels).map(([id, d]) => (
        <path key={id} d={d} className="parcel" data-parcel={id} data-on={lit.has(id) ? tone : wrong.has(id) ? 'guess' : undefined} />
      ))}
      {small &&
        highlight.map((id) =>
          atlas.parcels[id] ? <path key={`h${id}`} d={atlas.parcels[id]} className="halo" data-tone={tone} style={{ strokeWidth: unit * 2.2 }} /> : null,
        )}
      {targets.map(([id, d]) => (
        <path key={`t${id}`} d={d} className="tap" style={{ strokeWidth: unit * 2.6 }} onClick={() => onPick?.(id)} />
      ))}
      {marks && <Marks view={view} unit={unit} />}
    </svg>
  );
}

/** A/P and L/R letters just outside the figure's edges. Hidden on narrow screens (see CSS). */
function Marks({ view, unit }: { view: ViewId; unit: number }) {
  const meta = VIEWS[view];
  const [x, y, w, h] = meta.atlas.viewBox;
  const gap = unit * 3.2;
  const size = unit * 3;
  const left = leftSide(view);
  const out: { t: string; x: number; y: number; anchor: 'start' | 'middle' | 'end'; title: string }[] = [];
  const atLeft = (t: string, yy: number, title: string) => out.push({ t, x: x - gap, y: yy, anchor: 'end', title });
  const atRight = (t: string, yy: number, title: string) => out.push({ t, x: x + w + gap, y: yy, anchor: 'start', title });
  const mid = y + h / 2;

  if (meta.anterior === 'left') {
    atLeft('A', mid, 'anterior');
    atRight('P', mid, 'posterior');
  } else if (meta.anterior === 'up') {
    atLeft('A', y + size, 'anterior');
    atLeft('P', y + h, 'posterior');
  }
  if (left) {
    const [l, r] = left === 'left' ? [atLeft, atRight] : [atRight, atLeft];
    l('L', mid, 'left');
    r('R', mid, 'right');
  }
  return (
    <g className="fig-mark" aria-hidden style={{ fontSize: size }}>
      {out.map((m) => (
        <text key={`${m.t}${m.x}${m.y}`} x={m.x} y={m.y} textAnchor={m.anchor} dominantBaseline="middle">
          <title>{m.title}</title>
          {m.t}
        </text>
      ))}
    </g>
  );
}

export const BrainView = memo(BrainViewImpl);
