import type { ViewId } from './views';

/**
 * A named anatomical structure, defined as a set of atlas parcels in one view.
 *
 * Parcel ids are the ggseg file names (hemisphere suffix stripped for cortical panels,
 * "-left"/"-right" for bilateral subcortical structures). Nothing here draws geometry:
 * every highlight is a union of atlas parcels, so a structure can only exist if the atlas
 * actually delineates it.
 */
export interface Structure {
  id: string;
  /** Canonical answer, shown as the prompt in Practice. */
  name: string;
  /** Other accepted answers in Recall (normalised before matching). */
  aliases: readonly string[];
  /**
   * Answers that name something related but not this structure (usually a functional
   * area). Typing one gives a hint instead of counting as a misidentification.
   */
  related?: readonly { answer: string; hint: string }[];
  view: ViewId;
  parcels: readonly string[];
}

export type DeckId = 'lobes' | 'gyri' | 'sulci' | 'deep' | 'tracts';

export interface Deck {
  id: DeckId;
  label: string;
  structures: readonly Structure[];
}

// Lobe membership follows FreeSurfer's DK → lobe mapping (mri_annotation2label --lobesStrict).
// Only parcels present on the lateral panel are listed; cingulate and insula are not lobes here.
const FRONTAL = ['superiorfrontal', 'rostralmiddlefrontal', 'caudalmiddlefrontal', 'parsopercularis', 'parstriangularis', 'parsorbitalis', 'lateralorbitofrontal', 'precentral'];
const PARIETAL = ['superiorparietal', 'inferiorparietal', 'supramarginal', 'postcentral'];
const TEMPORAL = ['superiortemporal', 'middletemporal', 'inferiortemporal', 'bankssts', 'transversetemporal'];
const OCCIPITAL = ['lateraloccipital'];

// The same mapping on the medial panel. The paracentral lobule straddles the frontal and
// parietal lobes (precentral and postcentral extensions), so it is lit for neither. The
// temporal lobe is not asked here: on this panel it is only a sliver (parahippocampal,
// entorhinal, fusiform), nearly identical to the parahippocampal gyrus question.
const FRONTAL_MEDIAL = ['superiorfrontal', 'medialorbitofrontal'];
const PARIETAL_MEDIAL = ['precuneus', 'superiorparietal'];
const OCCIPITAL_MEDIAL = ['cuneus', 'lingual', 'pericalcarine'];

const LOBES: Structure[] = [
  { id: 'frontal-lobe', name: 'frontal lobe', aliases: ['frontal'], view: 'lateral', parcels: FRONTAL },
  { id: 'parietal-lobe', name: 'parietal lobe', aliases: ['parietal'], view: 'lateral', parcels: PARIETAL },
  { id: 'temporal-lobe', name: 'temporal lobe', aliases: ['temporal'], view: 'lateral', parcels: TEMPORAL },
  { id: 'occipital-lobe', name: 'occipital lobe', aliases: ['occipital'], view: 'lateral', parcels: OCCIPITAL },
  { id: 'frontal-lobe-medial', name: 'frontal lobe', aliases: ['frontal'], view: 'medial', parcels: FRONTAL_MEDIAL },
  { id: 'parietal-lobe-medial', name: 'parietal lobe', aliases: ['parietal'], view: 'medial', parcels: PARIETAL_MEDIAL },
  { id: 'occipital-lobe-medial', name: 'occipital lobe', aliases: ['occipital'], view: 'medial', parcels: OCCIPITAL_MEDIAL },
  { id: 'cerebellum', name: 'cerebellum', aliases: [], view: 'sagittal', parcels: ['cerebellum-cortex', 'cerebellum-white-matter'] },
  { id: 'brainstem', name: 'brainstem', aliases: ['brain stem'], view: 'sagittal', parcels: ['brain-stem'] },
  { id: 'corpus-callosum', name: 'corpus callosum', aliases: [], view: 'sagittal', parcels: ['cc_anterior', 'cc_mid_anterior', 'cc_central', 'cc_mid_posterior', 'cc_posterior'] },
];

const MOTOR = { answer: 'primary motor cortex', hint: 'that’s its function; name the gyrus' };
const SOMATO = { answer: 'primary somatosensory cortex', hint: 'that’s its function; name the gyrus' };
const BROCA = { answer: "broca's area", hint: 'that covers more than one part; which part is this?' };

const GYRI: Structure[] = [
  // lateral surface, left hemisphere
  {
    id: 'precentral-gyrus', name: 'precentral gyrus', aliases: ['precentral'], view: 'lateral', parcels: ['precentral'],
    related: [MOTOR, { answer: 'motor cortex', hint: MOTOR.hint }, { answer: 'm1', hint: MOTOR.hint }],
  },
  {
    id: 'postcentral-gyrus', name: 'postcentral gyrus', aliases: ['postcentral'], view: 'lateral', parcels: ['postcentral'],
    related: [SOMATO, { answer: 'somatosensory cortex', hint: SOMATO.hint }, { answer: 's1', hint: SOMATO.hint }],
  },
  { id: 'middle-frontal-gyrus', name: 'middle frontal gyrus', aliases: ['middle frontal'], view: 'lateral', parcels: ['rostralmiddlefrontal', 'caudalmiddlefrontal'] },
  { id: 'pars-opercularis', name: 'pars opercularis', aliases: [], view: 'lateral', parcels: ['parsopercularis'], related: [BROCA, { answer: 'broca', hint: BROCA.hint }, { answer: 'inferior frontal gyrus', hint: 'right gyrus; which part of it?' }] },
  { id: 'pars-triangularis', name: 'pars triangularis', aliases: [], view: 'lateral', parcels: ['parstriangularis'], related: [BROCA, { answer: 'broca', hint: BROCA.hint }, { answer: 'inferior frontal gyrus', hint: 'right gyrus; which part of it?' }] },
  { id: 'pars-orbitalis', name: 'pars orbitalis', aliases: [], view: 'lateral', parcels: ['parsorbitalis'], related: [{ answer: 'inferior frontal gyrus', hint: 'right gyrus; which part of it?' }] },
  { id: 'supramarginal-gyrus', name: 'supramarginal gyrus', aliases: ['supramarginal'], view: 'lateral', parcels: ['supramarginal'] },
  { id: 'superior-parietal-lobule', name: 'superior parietal lobule', aliases: ['superior parietal'], view: 'lateral', parcels: ['superiorparietal'] },
  { id: 'superior-temporal-gyrus', name: 'superior temporal gyrus', aliases: ['superior temporal'], view: 'lateral', parcels: ['superiortemporal'] },
  { id: 'middle-temporal-gyrus', name: 'middle temporal gyrus', aliases: ['middle temporal'], view: 'lateral', parcels: ['middletemporal'] },
  { id: 'inferior-temporal-gyrus', name: 'inferior temporal gyrus', aliases: ['inferior temporal'], view: 'lateral', parcels: ['inferiortemporal'] },
  { id: 'lateral-occipital-cortex', name: 'lateral occipital cortex', aliases: ['lateral occipital'], view: 'lateral', parcels: ['lateraloccipital'] },
  { id: 'lateral-orbitofrontal-cortex', name: 'lateral orbitofrontal cortex', aliases: ['lateral orbitofrontal'], view: 'lateral', parcels: ['lateralorbitofrontal'] },
  // medial surface, right hemisphere
  { id: 'superior-frontal-gyrus', name: 'superior frontal gyrus', aliases: ['superior frontal'], view: 'medial', parcels: ['superiorfrontal'] },
  { id: 'paracentral-lobule', name: 'paracentral lobule', aliases: ['paracentral'], view: 'medial', parcels: ['paracentral'] },
  {
    id: 'cingulate-gyrus', name: 'cingulate gyrus', aliases: ['cingulate', 'cingulate cortex'], view: 'medial', parcels: ['rostralanteriorcingulate', 'caudalanteriorcingulate', 'posteriorcingulate', 'isthmuscingulate'],
    related: [
      { answer: 'anterior cingulate cortex', hint: 'that’s only the front part; name the whole gyrus' },
      { answer: 'anterior cingulate', hint: 'that’s only the front part; name the whole gyrus' },
      { answer: 'acc', hint: 'that’s only the front part; name the whole gyrus' },
    ],
  },
  // The front of the cingulate gyrus: DK's rostral and caudal anterior cingulate.
  {
    id: 'anterior-cingulate-cortex', name: 'anterior cingulate cortex', aliases: ['anterior cingulate', 'anterior cingulate gyrus', 'acc'], view: 'medial', parcels: ['rostralanteriorcingulate', 'caudalanteriorcingulate'],
    related: [
      { answer: 'cingulate gyrus', hint: 'right gyrus; which part of it?' },
      { answer: 'cingulate', hint: 'right gyrus; which part of it?' },
      { answer: 'cingulate cortex', hint: 'right gyrus; which part of it?' },
    ],
  },
  { id: 'precuneus', name: 'precuneus', aliases: [], view: 'medial', parcels: ['precuneus'] },
  { id: 'cuneus', name: 'cuneus', aliases: [], view: 'medial', parcels: ['cuneus'] },
  {
    id: 'pericalcarine-cortex', name: 'pericalcarine cortex', aliases: ['pericalcarine', 'calcarine cortex'], view: 'medial', parcels: ['pericalcarine'],
    related: [
      { answer: 'primary visual cortex', hint: 'that’s its function; name the cortex' },
      { answer: 'visual cortex', hint: 'that’s its function; name the cortex' },
      { answer: 'v1', hint: 'that’s its function; name the cortex' },
      { answer: 'calcarine sulcus', hint: 'that’s the landmark; name the cortex lining it' },
    ],
  },
  { id: 'lingual-gyrus', name: 'lingual gyrus', aliases: ['lingual'], view: 'medial', parcels: ['lingual'] },
  { id: 'parahippocampal-gyrus', name: 'parahippocampal gyrus', aliases: ['parahippocampal'], view: 'medial', parcels: ['parahippocampal'] },
  {
    id: 'entorhinal-cortex', name: 'entorhinal cortex', aliases: ['entorhinal', 'entorhinal area'], view: 'medial', parcels: ['entorhinal'],
    related: [{ answer: 'parahippocampal gyrus', hint: 'right gyrus; which part of it?' }],
  },
  {
    id: 'fusiform-gyrus', name: 'fusiform gyrus', aliases: ['fusiform', 'lateral occipitotemporal gyrus'], view: 'medial', parcels: ['fusiform'],
    related: [
      { answer: 'fusiform face area', hint: 'that’s an area inside it; name the gyrus' },
      { answer: 'ffa', hint: 'that’s an area inside it; name the gyrus' },
    ],
  },
  { id: 'medial-orbitofrontal-cortex', name: 'medial orbitofrontal cortex', aliases: ['medial orbitofrontal'], view: 'medial', parcels: ['medialorbitofrontal'] },
  // Destrieux (inflated surface): regions the Desikan-Killiany atlas does not delineate.
  { id: 'angular-gyrus', name: 'angular gyrus', aliases: ['angular'], view: 'inflatedLateral', parcels: ['G_pariet_inf-Angular'] },
  {
    id: 'transverse-temporal-gyrus', name: 'transverse temporal gyrus', aliases: ["heschl's gyrus", 'heschl gyrus', 'transverse temporal gyri', 'transverse gyrus of heschl'], view: 'inflatedLateral', parcels: ['G_temp_sup-G_T_transv'],
    related: [{ answer: 'primary auditory cortex', hint: 'that’s its function; name the gyrus' }, { answer: 'auditory cortex', hint: 'that’s its function; name the gyrus' }, { answer: 'a1', hint: 'that’s its function; name the gyrus' }],
  },
  { id: 'planum-temporale', name: 'planum temporale', aliases: [], view: 'inflatedLateral', parcels: ['G_temp_sup-Plan_tempo'] },
  { id: 'temporal-pole', name: 'temporal pole', aliases: [], view: 'inflatedLateral', parcels: ['Pole_temporal'] },
  // (The occipital pole is left out: on this panel it is only a thin edge.)
  { id: 'insula', name: 'insula', aliases: ['insular cortex', 'insular lobe', 'island of reil'], view: 'inflatedLateral', parcels: ['G_insular_short', 'G_Ins_lg_and_S_cent_ins'] },
  { id: 'gyrus-rectus', name: 'gyrus rectus', aliases: ['straight gyrus'], view: 'inflatedMedial', parcels: ['G_rectus'] },
];

// Destrieux sulci. Parcel names are the atlas's own (Destrieux et al. 2010).
const SULCI: Structure[] = [
  // inflated lateral surface, left hemisphere
  { id: 'central-sulcus', name: 'central sulcus', aliases: ['central fissure', 'rolandic fissure', 'fissure of rolando', 'sulcus of rolando'], view: 'inflatedLateral', parcels: ['S_central'] },
  {
    id: 'lateral-sulcus', name: 'lateral sulcus', aliases: ['lateral fissure', 'sylvian fissure', 'sylvian sulcus', 'fissure of sylvius'], view: 'inflatedLateral',
    // posterior ramus plus the anterior horizontal and vertical rami
    parcels: ['Lat_Fis-post', 'Lat_Fis-ant-Horizont', 'Lat_Fis-ant-Vertical'],
  },
  { id: 'precentral-sulcus', name: 'precentral sulcus', aliases: [], view: 'inflatedLateral', parcels: ['S_precentral-sup-part', 'S_precentral-inf-part'] },
  { id: 'postcentral-sulcus', name: 'postcentral sulcus', aliases: [], view: 'inflatedLateral', parcels: ['S_postcentral'] },
  { id: 'superior-frontal-sulcus', name: 'superior frontal sulcus', aliases: [], view: 'inflatedLateral', parcels: ['S_front_sup'] },
  { id: 'inferior-frontal-sulcus', name: 'inferior frontal sulcus', aliases: [], view: 'inflatedLateral', parcels: ['S_front_inf'] },
  { id: 'superior-temporal-sulcus', name: 'superior temporal sulcus', aliases: [], view: 'inflatedLateral', parcels: ['S_temporal_sup'] },
  { id: 'inferior-temporal-sulcus', name: 'inferior temporal sulcus', aliases: [], view: 'inflatedLateral', parcels: ['S_temporal_inf'] },
  // Destrieux groups the transverse parietal sulci with the intraparietal sulcus.
  { id: 'intraparietal-sulcus', name: 'intraparietal sulcus', aliases: ['interparietal sulcus'], view: 'inflatedLateral', parcels: ['S_intrapariet_and_P_trans'] },
  {
    id: 'circular-sulcus', name: 'circular sulcus of the insula', aliases: ['circular sulcus', 'circular insular sulcus', 'limiting sulcus', 'limiting sulcus of the insula'], view: 'inflatedLateral',
    parcels: ['S_circular_insula_ant', 'S_circular_insula_inf', 'S_circular_insula_sup'],
  },
  // inflated medial surface, right hemisphere
  {
    id: 'calcarine-sulcus', name: 'calcarine sulcus', aliases: ['calcarine fissure'], view: 'inflatedMedial', parcels: ['S_calcarine'],
    related: [{ answer: 'pericalcarine cortex', hint: 'that’s the cortex around it; name the sulcus' }],
  },
  { id: 'parieto-occipital-sulcus', name: 'parieto-occipital sulcus', aliases: ['parieto-occipital fissure', 'parietooccipital sulcus'], view: 'inflatedMedial', parcels: ['S_parieto_occipital'] },
  { id: 'callosal-sulcus', name: 'callosal sulcus', aliases: ['pericallosal sulcus', 'sulcus of the corpus callosum'], view: 'inflatedMedial', parcels: ['S_pericallosal'] },
  {
    id: 'marginal-sulcus', name: 'marginal sulcus', aliases: ['marginal ramus', 'marginal branch', 'pars marginalis', 'marginal ramus of the cingulate sulcus', 'marginal branch of the cingulate sulcus'], view: 'inflatedMedial', parcels: ['S_cingul-Marginalis'],
    related: [{ answer: 'cingulate sulcus', hint: 'right sulcus; which part of it?' }],
  },
  { id: 'subparietal-sulcus', name: 'subparietal sulcus', aliases: [], view: 'inflatedMedial', parcels: ['S_subparietal'] },
];

// TRACULA tracts, both hemispheres lit together.
const both = (id: string) => [`${id}-left`, `${id}-right`];
const TRACTS: Structure[] = [
  { id: 'forceps-major', name: 'forceps major', aliases: ['occipital forceps', 'posterior forceps'], view: 'tractAxialB', parcels: ['forceps-major'] },
  { id: 'forceps-minor', name: 'forceps minor', aliases: ['frontal forceps', 'anterior forceps'], view: 'tractAxialB', parcels: ['forceps-minor'] },
  { id: 'anterior-thalamic-radiation', name: 'anterior thalamic radiation', aliases: ['anterior thalamic radiations'], view: 'tractAxialB', parcels: both('anterior-thalamic-radiation') },
  { id: 'corticospinal-tract', name: 'corticospinal tract', aliases: ['pyramidal tract', 'corticospinal tracts'], view: 'tractCoronal', parcels: both('corticospinal-tract') },
  { id: 'cingulum', name: 'cingulum', aliases: ['cingulum bundle', 'dorsal cingulum'], view: 'tractCoronal', parcels: both('cingulum-cingulate-gyrus') },
  {
    id: 'parahippocampal-cingulum', name: 'parahippocampal cingulum', aliases: ['hippocampal cingulum', 'ventral cingulum', 'cingulum hippocampal part'], view: 'tractCoronal', parcels: both('cingulum-hippocampus'),
    related: [{ answer: 'cingulum', hint: 'right bundle; which part of it?' }, { answer: 'cingulum bundle', hint: 'right bundle; which part of it?' }],
  },
  { id: 'superior-longitudinal-fasciculus', name: 'superior longitudinal fasciculus', aliases: [], view: 'tractCoronal', parcels: both('superior-longitudinal-fasciculus') },
  { id: 'inferior-longitudinal-fasciculus', name: 'inferior longitudinal fasciculus', aliases: [], view: 'tractAxialA', parcels: both('inferior-longitudinal-fasciculus') },
  { id: 'uncinate-fasciculus', name: 'uncinate fasciculus', aliases: ['uncinate'], view: 'tractAxialA', parcels: both('uncinate-fasciculus') },
];

const DEEP: Structure[] = [
  // coronal section; bilateral structures highlight both sides
  { id: 'thalamus', name: 'thalamus', aliases: [], view: 'coronal', parcels: ['thalamus-left', 'thalamus-right'] },
  { id: 'caudate-nucleus', name: 'caudate nucleus', aliases: ['caudate'], view: 'coronal', parcels: ['caudate-left', 'caudate-right'] },
  { id: 'putamen', name: 'putamen', aliases: [], view: 'coronal', parcels: ['putamen-left', 'putamen-right'] },
  {
    id: 'globus-pallidus', name: 'globus pallidus', aliases: ['pallidum'], view: 'coronal', parcels: ['pallidum-left', 'pallidum-right'],
    related: [{ answer: 'lentiform nucleus', hint: 'that includes the putamen; name this part' }],
  },
  { id: 'hippocampus', name: 'hippocampus', aliases: [], view: 'coronal', parcels: ['hippocampus-left', 'hippocampus-right'] },
  { id: 'amygdala', name: 'amygdala', aliases: [], view: 'coronal', parcels: ['amygdala-left', 'amygdala-right'] },
  { id: 'lateral-ventricle', name: 'lateral ventricle', aliases: ['lateral ventricles'], view: 'coronal', parcels: ['lateral-ventricle-left', 'lateral-ventricle-right'] },
  // midsagittal section
  { id: 'third-ventricle', name: 'third ventricle', aliases: ['3rd ventricle'], view: 'sagittal', parcels: ['3rd-ventricle'] },
  { id: 'fourth-ventricle', name: 'fourth ventricle', aliases: ['4th ventricle'], view: 'sagittal', parcels: ['4th-ventricle'] },
  { id: 'deep-brainstem', name: 'brainstem', aliases: ['brain stem'], view: 'sagittal', parcels: ['brain-stem'] },
  { id: 'deep-cerebellum', name: 'cerebellum', aliases: [], view: 'sagittal', parcels: ['cerebellum-cortex', 'cerebellum-white-matter'] },
  { id: 'deep-corpus-callosum', name: 'corpus callosum', aliases: [], view: 'sagittal', parcels: ['cc_anterior', 'cc_mid_anterior', 'cc_central', 'cc_mid_posterior', 'cc_posterior'] },
];

export const DECKS: Record<DeckId, Deck> = {
  lobes: { id: 'lobes', label: 'lobes', structures: LOBES },
  gyri: { id: 'gyri', label: 'gyri', structures: GYRI },
  sulci: { id: 'sulci', label: 'sulci', structures: SULCI },
  deep: { id: 'deep', label: 'deep', structures: DEEP },
  tracts: { id: 'tracts', label: 'tracts', structures: TRACTS },
};

export const DECK_ORDER: readonly DeckId[] = ['lobes', 'gyri', 'sulci', 'deep', 'tracts'];

/**
 * Progress is tracked per anatomical structure, not per deck entry: the cerebellum asked in
 * "lobes" and in "deep" is the same structure in the same view, so it shares one record.
 */
export function statKey(s: Structure): string {
  return `${s.name}@${s.view}`;
}

/** The structure with this name, preferring the one drawn in `view` when it is asked in several. */
export function structureNamed(name: string, view?: ViewId): Structure | undefined {
  let any: Structure | undefined;
  for (const deck of Object.values(DECKS)) {
    for (const s of deck.structures) {
      if (s.name !== name) continue;
      if (s.view === view) return s;
      any ??= s;
    }
  }
  return any;
}

export function findStructure(id: string): Structure | undefined {
  for (const deck of Object.values(DECKS)) {
    const s = deck.structures.find((x) => x.id === id);
    if (s) return s;
  }
  return undefined;
}

/** The deck a structure id belongs to (ids are unique across decks). */
export function deckOf(id: string): DeckId | undefined {
  return DECK_ORDER.find((d) => DECKS[d].structures.some((s) => s.id === id));
}
