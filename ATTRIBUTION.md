# Attribution

All anatomical geometry in Neurotype comes from the 2D atlases of the **ggseg** project. No
region boundary is drawn, edited, smoothed or merged by hand. A structure that spans several
atlas regions (the frontal lobe, the cingulate gyrus, the lateral sulcus, the corpus callosum)
is highlighted by lighting each of its atlas regions together.

## Sources

| atlas | figures | package | license |
| ----- | ------- | ------- | ------- |
| Desikan-Killiany cortical parcellation | lateral and medial surfaces | [python-ggseg](https://github.com/ggsegverse/python-ggseg) @ `c68bfc6`, `ggseg/data/dk/*` | MIT, © 2021 ggseg - LCBC - University of Oslo ([text](public/licenses/ggseg-MIT.txt)) |
| FreeSurfer `aseg` segmentation | coronal and midsagittal sections | python-ggseg @ `c68bfc6`, `ggseg/data/aseg/*` | same as above |
| Destrieux parcellation of gyri and sulci (FreeSurfer `aparc.a2009s`) | inflated lateral and medial surfaces | [ggsegFreeSurfer](https://github.com/ggsegverse/ggsegFreeSurfer) @ `82d71b9`, `R/sysdata.rda`, object `.destrieux` | MIT, © 2025 ggsegFreeSurfer authors ([text](public/licenses/ggsegFreeSurfer-MIT.txt)) |
| TRACULA white-matter tracts | axial and coronal sections | [ggsegTracula](https://github.com/ggsegverse/ggsegTracula) @ `a31b230`, `data/tracula.rda` | MIT, © 2020 Athanasia Monika Mowinckel ([text](public/licenses/ggsegTracula-MIT.txt)) |

All license texts ship with the app under `public/licenses/` and are linked from the in-app
*sources* panel.

The underlying atlases (Desikan-Killiany, aseg, Destrieux, TRACULA) are distributed with
FreeSurfer under the [FreeSurfer Software License](https://surfer.nmr.mgh.harvard.edu/fswiki/FreeSurferSoftwareLicense).
That license allows use, modification and redistribution, including commercially, on
conditions that Neurotype meets as follows:

- **Part B's terms travel with every copy, under the preface the license prescribes.**
  [`public/licenses/FreeSurfer-Software-License.txt`](public/licenses/FreeSurfer-Software-License.txt)
  ships with the app and is linked from the *sources* panel. `npm run licenses:freesurfer`
  regenerates it verbatim from the license page.
- **Modified versions are marked as modified.** That file, this one ("What was changed",
  below) and the in-app sources note all say the geometry is simplified and transformed.
- **Not for clinical use.** The license says clinical applications are not advised. The
  sources panel states that Neurotype is a study aid, not a clinical tool.
- **No endorsement.** MGH and FreeSurfer are named only as the source of the data.

The JHU white-matter atlas, which also has a ggseg version, is deliberately **not** used: it
is distributed under FSL terms that exclude commercial use.

## What was changed

**Desikan-Killiany and aseg.** `scripts/build-atlas.mjs` converts the python-ggseg path files
into `src/anatomy/atlas.generated.ts`. It:

1. splits each file into sub-paths and assigns each one to the panel whose outline contains it
   (left-hemisphere lateral, right-hemisphere medial, midsagittal, coronal),
2. rounds coordinates to 0.1 units,
3. mirrors the midsagittal panel horizontally so anterior faces left, matching the other panels.

**Destrieux and TRACULA.** These ship only as R data. `scripts/extract_ggseg_rda.py` reads the
`.rda` files with the pure-Python [`rdata`](https://pypi.org/project/rdata/) reader and writes
the polygons out unchanged as JSON. `scripts/build-atlas-extra.mjs` then writes
`src/anatomy/atlas-extra.generated.ts`. It:

1. keeps the left-hemisphere lateral and right-hemisphere medial Destrieux panels (anterior
   left, like every other cortical figure) and all three TRACULA panels,
2. flips y (the source is y-up) and scales each panel to 800 units wide,
3. simplifies each outline with Ramer–Douglas–Peucker at 0.35 units (about 0.04% of the panel
   width, well under a pixel at any size the game draws), and rounds to 0.1 units.

**A source labelling inconsistency.** In ggsegTracula's coronal panel, the two polygons whose
region is "Corticospinal tract" carry the label `atr` (anterior thalamic radiation). Their
shape, a vertical band from the cortex down to the brainstem, is the corticospinal tract, which
the anterior thalamic radiation never reaches. Parcels are therefore keyed by region name, not
by label. ggseg names the two axial panels by their position in its own figure ("upper",
"lower"), not by slice height, so the game captions both simply as "axial section".

## Please cite

- Mowinckel AM, Vidal-Piñeiro D (2020). Visualization of brain statistics with R packages ggseg
  and ggseg3d. *Advances in Methods and Practices in Psychological Science* 3(4):466–483.
  doi:10.1177/2515245920928009
- Desikan RS, Ségonne F, Fischl B, et al. (2006). An automated labeling system for subdividing
  the human cerebral cortex on MRI scans into gyral based regions of interest. *NeuroImage*
  31(3):968–980. doi:10.1016/j.neuroimage.2006.01.021
- Fischl B, Salat DH, Busa E, et al. (2002). Whole brain segmentation: automated labeling of
  neuroanatomical structures in the human brain. *Neuron* 33(3):341–355.
  doi:10.1016/S0896-6273(02)00569-X
- Destrieux C, Fischl B, Dale A, Halgren E (2010). Automatic parcellation of human cortical gyri
  and sulci using standard anatomical nomenclature. *NeuroImage* 53(1):1–15.
  doi:10.1016/j.neuroimage.2010.06.010
- Yendiki A, Panneck P, Srinivasan P, et al. (2011). Automated probabilistic reconstruction of
  white-matter pathways in health and disease using an atlas of the underlying anatomy.
  *Frontiers in Neuroinformatics* 5:23. doi:10.3389/fninf.2011.00023

## Lobe grouping

Lobes are unions of Desikan-Killiany regions following FreeSurfer's lobe mapping
(`mri_annotation2label --lobesStrict`). Cingulate and insular regions are not assigned to a lobe.
On the medial surface, the paracentral lobule, which straddles the frontal and parietal lobes,
is lit for neither.

## Font and libraries

DM Mono, Copyright 2020 The DM Mono Project Authors (https://github.com/googlefonts/dm-mono),
self-hosted via `@fontsource/dm-mono`. SIL Open Font License 1.1.

The build includes React, ReactDOM and scheduler (MIT) in its JavaScript, and Tailwind CSS
(MIT) in its stylesheet. The minifier strips license headers, so `npm run build` first writes
[`public/licenses/third-party.txt`](public/licenses/third-party.txt) with the full license
text of each shipped package, the font included. The build fails if a runtime dependency is
added without being listed there.

## Link preview image

`public/og.png` is drawn from the same Desikan-Killiany geometry as the game, with the
precentral gyrus lit. It is rendered by the dev-only page `og.html` (see docs/development.md).
