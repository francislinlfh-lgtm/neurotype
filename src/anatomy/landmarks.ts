import type { Structure } from './structures';

/**
 * How to find each structure, in one short line, relative to landmarks drawn in the view it
 * is asked in. Keyed by structure id because the same name can be asked in different views
 * (the frontal lobe on the lateral and the medial surface). Like the function lines, these
 * are simplified study notes. They are shown only once the name is on screen (practice, or
 * after an answer), so they may name neighbouring structures freely.
 */
const WHERE: Readonly<Record<string, string>> = {
  // lobes · lateral surface (anterior left)
  'frontal-lobe': 'everything in front of the central sulcus and above the lateral sulcus',
  'parietal-lobe': 'behind the central sulcus, above the lateral sulcus, before the occipital lobe',
  'temporal-lobe': 'below the lateral sulcus: the lower lobe, pointing forward like a thumb',
  'occipital-lobe': 'the back pole, behind the parietal and temporal lobes',
  // lobes · medial surface (anterior left)
  'frontal-lobe-medial': 'the front of the medial surface, above and in front of the cingulate gyrus',
  'parietal-lobe-medial': 'above the back of the cingulate, in front of the parieto-occipital sulcus',
  'occipital-lobe-medial': 'the back of the medial surface, behind the parieto-occipital sulcus',
  // midsagittal section (anterior left)
  cerebellum: 'the folded mass at the back and bottom, behind the brainstem',
  brainstem: 'the stalk running down from the middle, in front of the cerebellum',
  'corpus-callosum': 'the arch of white matter in the middle, above the third ventricle',

  // gyri · lateral surface
  'precentral-gyrus': 'the strip just in front of the central sulcus, running from top to bottom',
  'postcentral-gyrus': 'the strip just behind the central sulcus, running from top to bottom',
  'middle-frontal-gyrus': 'the middle band of the frontal lobe, above the pars of the inferior frontal',
  'pars-opercularis': 'the back part of the inferior frontal gyrus, just before the precentral gyrus',
  'pars-triangularis': 'the middle, triangular part of the inferior frontal gyrus',
  'pars-orbitalis': 'the front, lowest part of the inferior frontal gyrus',
  'supramarginal-gyrus': 'arches over the back end of the lateral sulcus, behind the postcentral gyrus',
  'superior-parietal-lobule': 'the top of the parietal lobe, behind the postcentral gyrus',
  'superior-temporal-gyrus': 'the top band of the temporal lobe, right under the lateral sulcus',
  'middle-temporal-gyrus': 'the middle band of the temporal lobe, under the superior temporal gyrus',
  'inferior-temporal-gyrus': 'the bottom edge of the temporal lobe, under the middle temporal gyrus',
  'lateral-occipital-cortex': 'the back pole of the lateral surface, behind the parietal lobe',
  'lateral-orbitofrontal-cortex': 'the underside of the frontal lobe, below the pars orbitalis',
  // gyri · medial surface
  'superior-frontal-gyrus': 'the broad band along the top front of the medial surface, above the cingulate',
  'paracentral-lobule': 'the top middle of the medial surface, where the central sulcus reaches over',
  'cingulate-gyrus': 'the curved band wrapped around the corpus callosum',
  precuneus: 'behind the paracentral lobule, in front of the parieto-occipital sulcus',
  cuneus: 'the wedge between the parieto-occipital and calcarine sulci, at the back',
  'pericalcarine-cortex': 'the strip lining the calcarine sulcus, under the cuneus',
  'lingual-gyrus': 'below the calcarine sulcus, along the lower back edge',
  'parahippocampal-gyrus': 'the lower inner edge of the temporal lobe, under the back of the cingulate',
  'entorhinal-cortex': 'the front end of the parahippocampal gyrus, at the tip of the inner temporal lobe',
  'fusiform-gyrus': 'the thin sliver on the bottom edge, below the parahippocampal gyrus',
  'anterior-cingulate-cortex': 'the front of the cingulate gyrus, curving around the front of the corpus callosum',
  'medial-orbitofrontal-cortex': 'the front lower corner of the medial surface, under the superior frontal',
  // gyri · inflated surfaces
  'angular-gyrus': 'curls around the end of the superior temporal sulcus, behind the supramarginal',
  'transverse-temporal-gyrus': 'runs across the top of the superior temporal gyrus, inside the lateral sulcus',
  'planum-temporale': 'the flat top of the superior temporal gyrus, behind the transverse gyrus',
  'temporal-pole': 'the front tip of the temporal lobe',
  insula: 'the island inside the lateral sulcus, ringed by the circular sulcus',
  'gyrus-rectus': 'the straight strip along the bottom front edge of the medial surface',

  // sulci · inflated lateral surface
  'central-sulcus': 'the long groove from the top down, between the precentral and postcentral gyri',
  'lateral-sulcus': 'the deep groove that sets the temporal lobe apart from the lobes above it',
  'precentral-sulcus': 'just in front of the precentral gyrus, parallel to the central sulcus',
  'postcentral-sulcus': 'just behind the postcentral gyrus, parallel to the central sulcus',
  'superior-frontal-sulcus': 'runs front to back between the superior and middle frontal gyri',
  'inferior-frontal-sulcus': 'runs front to back between the middle and inferior frontal gyri',
  'superior-temporal-sulcus': 'runs along the temporal lobe, between the superior and middle temporal gyri',
  'inferior-temporal-sulcus': 'runs along the temporal lobe, between the middle and inferior temporal gyri',
  'intraparietal-sulcus': 'runs back from the postcentral sulcus, splitting the parietal lobe in two',
  'circular-sulcus': 'the ring around the edge of the insula',
  // sulci · inflated medial surface
  'calcarine-sulcus': 'runs forward from the occipital pole, between the cuneus and lingual gyrus',
  'parieto-occipital-sulcus': 'slants down and forward from the top, between precuneus and cuneus',
  'callosal-sulcus': 'hugs the corpus callosum, just under the cingulate gyrus',
  'marginal-sulcus': 'the upturned back end of the cingulate sulcus, behind the paracentral lobule',
  'subparietal-sulcus': 'carries the cingulate sulcus on under the precuneus',

  // tracts
  'forceps-major': 'the U of fibers through the back of the corpus callosum, into the occipital lobes',
  'forceps-minor': 'the U of fibers through the front of the corpus callosum, into the frontal lobes',
  'anterior-thalamic-radiation': 'runs forward and outward from the thalamus toward the frontal lobe',
  'corticospinal-tract': 'the bands running down from the motor cortex and converging toward the brainstem',
  cingulum: 'the small bundle just above the corpus callosum, inside the cingulate gyrus',
  'parahippocampal-cingulum': 'low and medial, inside the parahippocampal gyrus next to the hippocampus',
  'superior-longitudinal-fasciculus': 'high and to the side, outside the corticospinal tract',
  'inferior-longitudinal-fasciculus': 'runs front to back along the outer temporal and occipital lobes',
  'uncinate-fasciculus': 'the hook from the front of the temporal lobe to the orbitofrontal cortex',

  // deep · coronal section
  thalamus: 'the paired masses either side of the midline, below the lateral ventricles',
  'caudate-nucleus': 'hugs the outer wall of each lateral ventricle',
  putamen: 'the outer, lens-shaped nucleus, just inside the insula',
  'globus-pallidus': 'the inner part of the lens, between the putamen and the thalamus',
  hippocampus: 'low in the temporal lobe, on the floor of the temporal horn',
  amygdala: 'deep in the front of the temporal lobe, just above the hippocampus',
  'lateral-ventricle': 'the paired fluid spaces near the midline, under the corpus callosum',
  // deep · midsagittal section
  'third-ventricle': 'the thin fluid space in the middle, under the corpus callosum',
  'fourth-ventricle': 'the small tent of fluid between the brainstem and the cerebellum',
  'deep-brainstem': 'the stalk running down from the middle, in front of the cerebellum',
  'deep-cerebellum': 'the folded mass at the back and bottom, behind the brainstem',
  'deep-corpus-callosum': 'the arch of white matter in the middle, above the third ventricle',
};

/** How to find this structure in the view it is asked in. */
export function whereIs(s: Pick<Structure, 'id'>): string | undefined {
  return WHERE[s.id];
}

/** Every structure id with a location line (for tests). */
export function locatedIds(): string[] {
  return Object.keys(WHERE);
}
