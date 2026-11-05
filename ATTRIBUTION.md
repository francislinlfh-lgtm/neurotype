# Attribution

## Brain figures

All anatomical geometry in Neurotype comes from the 2D atlas path data distributed with
**python-ggseg**, which ports the 2D atlases of the R package **ggseg**.

- Source: https://github.com/ggsegverse/python-ggseg (pinned to commit `c68bfc6`)
- Files used: `ggseg/data/dk/*` (Desikan-Killiany cortical parcellation, lateral and medial
  views) and `ggseg/data/aseg/*` (FreeSurfer `aseg` subcortical segmentation, coronal and
  sagittal slices)
- License: MIT. Copyright (c) 2021 ggseg - LCBC - University of Oslo. The full license text
  ships with the app at [`public/licenses/ggseg-MIT.txt`](public/licenses/ggseg-MIT.txt) and
  is linked from the in-app *sources* panel.

### What was changed

`scripts/build-atlas.mjs` converts the path files into `src/anatomy/atlas.generated.ts`. It:

1. splits each file into sub-paths and assigns each one to the panel whose outline contains it
   (left-hemisphere lateral, right-hemisphere medial, midsagittal, coronal),
2. rounds coordinates to 0.1 units,
3. mirrors the midsagittal panel horizontally so anterior faces left, matching the other panels.

No region boundary is drawn, edited, smoothed or merged by hand. A structure that spans several
atlas regions (e.g. the frontal lobe, the cingulate gyrus, the corpus callosum) is highlighted by
lighting each of its atlas regions together.

### Please cite

- Mowinckel AM, Vidal-Piñeiro D (2020). Visualization of brain statistics with R packages ggseg
  and ggseg3d. *Advances in Methods and Practices in Psychological Science* 3(4):466–483.
  doi:10.1177/2515245920928009
- Desikan RS, Ségonne F, Fischl B, et al. (2006). An automated labeling system for subdividing
  the human cerebral cortex on MRI scans into gyral based regions of interest. *NeuroImage*
  31(3):968–980. doi:10.1016/j.neuroimage.2006.01.021
- Fischl B, Salat DH, Busa E, et al. (2002). Whole brain segmentation: automated labeling of
  neuroanatomical structures in the human brain. *Neuron* 33(3):341–355.
  doi:10.1016/S0896-6273(02)00569-X

## Lobe grouping

Lobes are unions of Desikan-Killiany regions following FreeSurfer's lobe mapping
(`mri_annotation2label --lobesStrict`). Cingulate and insular regions are not assigned to a lobe.

## Font

DM Mono, Copyright 2020 The DM Mono Project Authors (https://github.com/googlefonts/dm-mono),
self-hosted via `@fontsource/dm-mono`. SIL Open Font License 1.1.
