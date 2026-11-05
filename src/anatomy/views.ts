import { coronalView, lateralView, medialView, sagittalView } from './atlas.generated';
import { inflatedLateralView, inflatedMedialView, tractAxialAView, tractAxialBView, tractCoronalView } from './atlas-extra.generated';
import type { AtlasView } from './atlas-types';

export type ViewId = 'lateral' | 'medial' | 'sagittal' | 'coronal' | 'inflatedLateral' | 'inflatedMedial' | 'tractAxialA' | 'tractAxialB' | 'tractCoronal';

export interface ViewMeta {
  id: ViewId;
  atlas: AtlasView;
  /** Short orientation caption shown under the figure. */
  caption: string;
  /** Which side of the figure anterior points to; null when not applicable. */
  anterior: 'left' | 'up' | null;
  /**
   * How outline paths are drawn. Cortical panels ship a closed hemisphere silhouette;
   * the aseg slices ship cortical contour lines.
   */
  outline: 'silhouette' | 'contour';
}

// Every lateral, medial and sagittal panel is oriented with anterior to the left so the
// brain never "flips" between questions. Lateral uses the left hemisphere; medial uses the
// right hemisphere (whose medial surface naturally faces anterior-left); the midsagittal
// slice is mirrored at build time (see scripts/build-atlas.mjs). Axial slices are shown
// with anterior at the top, as is conventional.
export const VIEWS: Record<ViewId, ViewMeta> = {
  lateral: { id: 'lateral', atlas: lateralView, caption: 'lateral surface · left hemisphere', anterior: 'left', outline: 'silhouette' },
  medial: { id: 'medial', atlas: medialView, caption: 'medial surface · right hemisphere', anterior: 'left', outline: 'silhouette' },
  sagittal: { id: 'sagittal', atlas: sagittalView, caption: 'midsagittal section', anterior: 'left', outline: 'contour' },
  coronal: { id: 'coronal', atlas: coronalView, caption: 'coronal section', anterior: null, outline: 'contour' },
  // Destrieux is drawn on the inflated cortical surface: sulci show as bands rather than
  // folds, and the insula is exposed. The caption says so.
  inflatedLateral: { id: 'inflatedLateral', atlas: inflatedLateralView, caption: 'inflated lateral surface · left hemisphere', anterior: 'left', outline: 'silhouette' },
  inflatedMedial: { id: 'inflatedMedial', atlas: inflatedMedialView, caption: 'inflated medial surface · right hemisphere', anterior: 'left', outline: 'silhouette' },
  tractAxialA: { id: 'tractAxialA', atlas: tractAxialAView, caption: 'axial section', anterior: 'up', outline: 'silhouette' },
  tractAxialB: { id: 'tractAxialB', atlas: tractAxialBView, caption: 'axial section', anterior: 'up', outline: 'silhouette' },
  tractCoronal: { id: 'tractCoronal', atlas: tractCoronalView, caption: 'coronal section', anterior: null, outline: 'silhouette' },
};
