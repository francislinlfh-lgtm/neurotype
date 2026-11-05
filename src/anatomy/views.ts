import { coronalView, lateralView, medialView, sagittalView, type AtlasView } from './atlas.generated';

export type ViewId = 'lateral' | 'medial' | 'sagittal' | 'coronal';

export interface ViewMeta {
  id: ViewId;
  atlas: AtlasView;
  /** Short orientation caption shown under the figure. */
  caption: string;
  /** Which side of the figure anterior points to; null when not applicable. */
  anterior: 'left' | null;
  /**
   * How outline paths are drawn. Cortical panels ship a closed hemisphere silhouette;
   * the aseg slices ship cortical contour lines.
   */
  outline: 'silhouette' | 'contour';
}

// Every panel is oriented with anterior to the left so the brain never "flips" between
// questions. Lateral uses the left hemisphere; medial uses the right hemisphere (whose
// medial surface naturally faces anterior-left); the midsagittal slice is mirrored at
// build time (see scripts/build-atlas.mjs).
export const VIEWS: Record<ViewId, ViewMeta> = {
  lateral: { id: 'lateral', atlas: lateralView, caption: 'lateral surface · left hemisphere', anterior: 'left', outline: 'silhouette' },
  medial: { id: 'medial', atlas: medialView, caption: 'medial surface · right hemisphere', anterior: 'left', outline: 'silhouette' },
  sagittal: { id: 'sagittal', atlas: sagittalView, caption: 'midsagittal section', anterior: 'left', outline: 'contour' },
  coronal: { id: 'coronal', atlas: coronalView, caption: 'coronal section', anterior: null, outline: 'contour' },
};
