/** One drawable atlas panel. Produced by the scripts in /scripts; never edited by hand. */
export interface AtlasView {
  /** SVG viewBox as [x, y, width, height]. */
  viewBox: readonly [number, number, number, number];
  /** Silhouette / contour paths drawn beneath the parcels. */
  outline: readonly string[];
  /** Fluid spaces (ventricles) drawn as holes over the silhouette, if the atlas has them. */
  cavities?: readonly string[];
  /** Parcel id → SVG path data (even-odd fill, so polygon holes render correctly). */
  parcels: Readonly<Record<string, string>>;
}
