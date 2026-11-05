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

export type DeckId = 'lobes' | 'gyri' | 'deep';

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

const LOBES: Structure[] = [
  { id: 'frontal-lobe', name: 'frontal lobe', aliases: ['frontal'], view: 'lateral', parcels: FRONTAL },
  { id: 'parietal-lobe', name: 'parietal lobe', aliases: ['parietal'], view: 'lateral', parcels: PARIETAL },
  { id: 'temporal-lobe', name: 'temporal lobe', aliases: ['temporal'], view: 'lateral', parcels: TEMPORAL },
  { id: 'occipital-lobe', name: 'occipital lobe', aliases: ['occipital'], view: 'lateral', parcels: OCCIPITAL },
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
  // medial surface, right hemisphere
  { id: 'superior-frontal-gyrus', name: 'superior frontal gyrus', aliases: ['superior frontal'], view: 'medial', parcels: ['superiorfrontal'] },
  { id: 'paracentral-lobule', name: 'paracentral lobule', aliases: ['paracentral'], view: 'medial', parcels: ['paracentral'] },
  { id: 'cingulate-gyrus', name: 'cingulate gyrus', aliases: ['cingulate', 'cingulate cortex'], view: 'medial', parcels: ['rostralanteriorcingulate', 'caudalanteriorcingulate', 'posteriorcingulate', 'isthmuscingulate'] },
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
  deep: { id: 'deep', label: 'deep', structures: DEEP },
};

export const DECK_ORDER: readonly DeckId[] = ['lobes', 'gyri', 'deep'];

/**
 * Progress is tracked per anatomical structure, not per deck entry: the cerebellum asked in
 * "lobes" and in "deep" is the same structure in the same view, so it shares one record.
 */
export function statKey(s: Structure): string {
  return `${s.name}@${s.view}`;
}

export function findStructure(id: string): Structure | undefined {
  for (const deck of Object.values(DECKS)) {
    const s = deck.structures.find((x) => x.id === id);
    if (s) return s;
  }
  return undefined;
}
