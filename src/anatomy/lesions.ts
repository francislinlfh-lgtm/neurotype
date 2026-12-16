/**
 * Damage mode's cards: a symptom, and the region whose damage classically causes it.
 *
 * These are textbook localisations, simplified to one line. Real lesions are rarely this tidy,
 * so each card names the side that matters, accepts every answer its sources support, and links
 * to a source. Where sources disagree, `why` says so. Claims that didn't hold up when checked
 * were left out (see docs/damage.md).
 */
export interface Lesion {
  id: string;
  /** What the patient does. Never names the region, its function's name, or the syndrome. */
  prompt: string;
  /** Which side has to be damaged; shown with the symptom. */
  side: string;
  /** Structure id of the region to find. Its view is the figure shown. */
  target: string;
  /** Structure ids to light with the answer, when it is more than the target. */
  lit?: readonly string[];
  /** Atlas parcels to light as well, where the game's own structure for them is on another figure. */
  litParcels?: readonly string[];
  /** Name shown with the answer, when it is more than the target's. */
  title?: string;
  /** Other structure ids the sources also support. */
  accept?: readonly string[];
  /** Other right answers that aren't structures in the game: functional names and areas. */
  also?: readonly string[];
  /** Right neighbourhood, not specific enough: earns a nudge, not a miss. Ids or plain names. */
  broad?: readonly string[];
  /** Next door, and often damaged along with it: also a nudge. */
  near?: readonly string[];
  /** Short name of the sign or syndrome, used in "that would give …". */
  sign: string;
  why: string;
  sources: readonly string[];
}

const BOOK = (id: string) => `https://www.ncbi.nlm.nih.gov/books/${id}/`;
const PMC = (id: string) => `https://pmc.ncbi.nlm.nih.gov/articles/${id}/`;
const PUBMED = (id: string) => `https://pubmed.ncbi.nlm.nih.gov/${id}/`;

export const LESIONS: readonly Lesion[] = [
  // ── language ────────────────────────────────────────────────────────────────────────
  {
    id: 'broca',
    prompt: 'Follows everything you say, but their own words come out slow, broken and effortful.',
    side: 'usually the left side',
    target: 'pars-opercularis',
    lit: ['pars-opercularis', 'pars-triangularis'],
    title: 'pars opercularis + pars triangularis',
    accept: ['pars-triangularis'],
    also: ["broca's area", 'broca', 'inferior frontal gyrus', 'inferior frontal'],
    broad: ['frontal-lobe'],
    near: ['pars-orbitalis', 'inferior-frontal-sulcus'],
    sign: 'Broca’s aphasia',
    why: 'Together these two make up Broca’s area. Understanding is largely spared; producing speech is not.',
    sources: [BOOK('NBK559315')],
  },
  {
    id: 'wernicke',
    prompt: 'Talks smoothly and at length, but it’s word salad, and they don’t understand you either.',
    side: 'usually the left side',
    target: 'superior-temporal-gyrus',
    accept: ['planum-temporale'],
    also: ["wernicke's area", 'wernicke', 'posterior superior temporal gyrus'],
    broad: ['temporal-lobe'],
    near: ['superior-temporal-sulcus', 'transverse-temporal-gyrus', 'middle-temporal-gyrus'],
    sign: 'Wernicke’s aphasia',
    why: 'Wernicke’s area is the back part of this gyrus. Speech still flows, but its meaning is lost.',
    sources: [BOOK('NBK441951')],
  },
  {
    id: 'conduction',
    prompt: 'Speaks fluently and understands you, but can’t repeat a sentence back.',
    side: 'usually the left side',
    target: 'supramarginal-gyrus',
    accept: ['superior-longitudinal-fasciculus'],
    also: ['arcuate fasciculus', 'arcuate', 'inferior parietal lobule', 'slf'],
    broad: ['parietal-lobe'],
    near: ['angular-gyrus', 'superior-temporal-gyrus', 'planum-temporale'],
    sign: 'conduction aphasia',
    why: 'Classically taught as the arcuate fasciculus. Newer imaging points to the cortex around it, here.',
    sources: [BOOK('NBK537006'), PMC('PMC4070523')],
  },

  // ── parietal ────────────────────────────────────────────────────────────────────────
  {
    id: 'gerstmann',
    prompt: 'Can’t do sums, can’t write, mixes up left and right, and can’t say which finger is which.',
    side: 'usually the left side',
    target: 'angular-gyrus',
    also: ['inferior parietal lobule'],
    broad: ['parietal-lobe'],
    near: ['supramarginal-gyrus', 'intraparietal-sulcus', 'superior-parietal-lobule'],
    sign: 'Gerstmann syndrome',
    why: 'Four signs, one spot. Most patients show only two or three of them.',
    sources: [BOOK('NBK519528')],
  },
  {
    id: 'neglect',
    prompt: 'Eats only the right half of the plate, and shaves only the right half of the face.',
    side: 'usually the right side',
    target: 'supramarginal-gyrus',
    litParcels: ['inferiorparietal'],
    title: 'inferior parietal lobule',
    accept: ['parietal-lobe', 'angular-gyrus'],
    also: ['inferior parietal lobule', 'inferior parietal lobe', 'inferior parietal', 'posterior parietal cortex', 'temporoparietal junction'],
    near: ['superior-temporal-gyrus', 'superior-parietal-lobule', 'intraparietal-sulcus'],
    sign: 'neglect of the opposite side',
    why: 'The eyes work fine. It’s attention to the left side that is gone. “Parietal lobe” counts too.',
    sources: [BOOK('NBK562184')],
  },
  {
    id: 'optic-ataxia',
    prompt: 'Sees the cup clearly and the arm is strong, but the hand misses when reaching for it.',
    side: 'either side',
    target: 'superior-parietal-lobule',
    accept: ['intraparietal-sulcus', 'precuneus'],
    also: ['posterior parietal cortex'],
    broad: ['parietal-lobe'],
    near: ['parieto-occipital-sulcus', 'angular-gyrus'],
    sign: 'optic ataxia',
    why: 'Sight and strength are fine; guiding the hand by sight isn’t. The exact spot is still debated.',
    sources: [PMC('PMC4000741'), PUBMED('15716470')],
  },
  {
    id: 'astereognosis',
    prompt: 'Feels the key in the hand, but with eyes closed can’t tell that it’s a key.',
    side: 'opposite the hand',
    target: 'postcentral-gyrus',
    accept: ['superior-parietal-lobule'],
    also: ['primary somatosensory cortex', 'somatosensory cortex', 's1'],
    broad: ['parietal-lobe'],
    near: ['postcentral-sulcus', 'central-sulcus'],
    sign: 'astereognosis (can’t recognise objects by touch)',
    why: 'Basic touch can survive while recognising shapes by touch is lost. The lobule behind it can do this too.',
    sources: [BOOK('NBK560773')],
  },

  // ── movement and gaze ───────────────────────────────────────────────────────────────
  {
    id: 'face-arm',
    prompt: 'The face and arm on one side go weak, while the leg is much less affected.',
    side: 'opposite the weakness',
    target: 'precentral-gyrus',
    also: ['primary motor cortex', 'motor cortex', 'm1', 'motor strip'],
    broad: ['frontal-lobe', 'corticospinal-tract'],
    near: ['central-sulcus', 'precentral-sulcus'],
    sign: 'weakness of the opposite face and arm',
    why: 'The motor map runs along this strip: face and arm on this outer surface, leg on the inner one.',
    sources: [BOOK('NBK544218')],
  },
  {
    id: 'leg',
    prompt: 'One leg is weak, but the arm and face on that side are nearly normal.',
    side: 'opposite the weakness',
    target: 'paracentral-lobule',
    also: ['medial motor cortex', 'leg area'],
    broad: ['frontal-lobe', 'precentral-gyrus', 'motor cortex', 'primary motor cortex', 'corticospinal-tract'],
    near: ['superior-frontal-gyrus', 'marginal-sulcus', 'precuneus'],
    sign: 'weakness of the opposite leg',
    why: 'The leg’s part of the motor strip folds over onto this inner surface, fed by the anterior cerebral artery.',
    sources: [PUBMED('29542569'), BOOK('NBK544218')],
  },
  {
    id: 'gaze',
    prompt: 'After a stroke, both eyes keep drifting toward the side of the damage.',
    side: 'the side the eyes turn to',
    target: 'middle-frontal-gyrus',
    accept: ['precentral-sulcus'],
    also: ['frontal eye field', 'frontal eye fields', 'fef'],
    broad: ['frontal-lobe'],
    near: ['superior-frontal-sulcus', 'precentral-gyrus', 'superior-frontal-gyrus', 'inferior-frontal-sulcus'],
    sign: 'gaze drifting toward the damage',
    why: 'The frontal eye field, at the back of this gyrus, pushes gaze to the other side. Lose one and the other wins.',
    sources: [BOOK('NBK537247'), BOOK('NBK554483')],
  },
  {
    id: 'ataxia',
    prompt: 'Walks as if drunk, and the hand overshoots when reaching for things.',
    side: 'the same side as the clumsy hand',
    target: 'cerebellum',
    also: ['cerebellar hemisphere', 'vermis'],
    sign: 'ataxia on the same side',
    why: 'Unlike the cortex, each half of the cerebellum looks after its own side of the body.',
    sources: [BOOK('NBK538167'), BOOK('NBK545251')],
  },
  {
    id: 'chorea',
    prompt: 'Restless, dance-like movements that they can’t stop.',
    side: 'both sides, wasting away slowly',
    target: 'caudate-nucleus',
    accept: ['putamen'],
    also: ['striatum', 'corpus striatum', 'neostriatum'],
    broad: ['basal ganglia'],
    near: ['globus-pallidus'],
    sign: 'chorea',
    why: 'Chorea is the classic sign of Huntington’s disease, which shrinks the caudate and putamen.',
    sources: [BOOK('NBK430923'), BOOK('NBK559166')],
  },
  {
    id: 'locked-in',
    prompt: 'Fully awake and aware, but paralysed: they can only blink and move their eyes up and down.',
    side: 'both sides, at the front',
    target: 'brainstem',
    also: ['pons', 'ventral pons', 'anterior pons', 'basis pontis'],
    sign: 'locked-in syndrome',
    why: 'The front of the pons carries the movement fibres. Awareness and up-down gaze are controlled elsewhere.',
    sources: [BOOK('NBK559026')],
  },

  // ── behaviour ───────────────────────────────────────────────────────────────────────
  {
    id: 'disinhibition',
    prompt: 'Since the head injury they’ve turned impulsive, tactless and rude.',
    side: 'often both sides',
    target: 'lateral-orbitofrontal-cortex',
    accept: ['medial-orbitofrontal-cortex', 'gyrus-rectus'],
    also: ['orbitofrontal cortex', 'orbitofrontal', 'ofc', 'ventromedial prefrontal cortex', 'orbital gyri'],
    broad: ['frontal-lobe', 'prefrontal cortex'],
    near: ['pars-orbitalis'],
    sign: 'disinhibition',
    why: 'Damage just above the eyes loosens social brakes. It doesn’t happen in everyone.',
    sources: [BOOK('NBK532981')],
  },
  {
    id: 'akinetic-mutism',
    prompt: 'Lies awake with open eyes and nothing is paralysed, yet they hardly speak or move.',
    side: 'both sides',
    target: 'anterior-cingulate-cortex',
    broad: ['cingulate-gyrus', 'frontal-lobe'],
    near: ['superior-frontal-gyrus', 'medial-orbitofrontal-cortex', 'cingulum'],
    sign: 'akinetic mutism',
    why: 'The drive to act is gone, not the ability. Other midline damage can do it too.',
    sources: [BOOK('NBK537093'), PUBMED('2849547')],
  },
  {
    id: 'no-fear',
    prompt: 'Watches horror films and picks up snakes without feeling any fear.',
    side: 'both sides',
    target: 'amygdala',
    broad: ['temporal-lobe', 'limbic system'],
    near: ['hippocampus', 'temporal-pole'],
    sign: 'loss of fear',
    why: 'This is patient S.M., who lost both. Her other emotions stayed intact.',
    sources: [PMC('PMC3030206')],
  },

  // ── memory and recognition ──────────────────────────────────────────────────────────
  {
    id: 'amnesia',
    prompt: 'Remembers childhood, but forgets meeting you as soon as you leave the room.',
    side: 'both sides',
    target: 'hippocampus',
    accept: ['entorhinal-cortex', 'parahippocampal-gyrus'],
    also: ['medial temporal lobe', 'hippocampal formation'],
    broad: ['temporal-lobe', 'limbic system'],
    near: ['amygdala', 'fornix'],
    sign: 'anterograde amnesia',
    why: 'Patient H.M. lost most of both in 1953, along with nearby cortex, and couldn’t form new memories.',
    sources: [PMC('PMC6007845')],
  },
  {
    id: 'faces',
    prompt: 'Can’t recognise their own family by face, but knows them as soon as they speak.',
    side: 'the right side, or both',
    target: 'fusiform-gyrus',
    also: ['fusiform face area', 'ffa'],
    broad: ['temporal-lobe', 'occipital-lobe'],
    near: ['lingual-gyrus', 'inferior-temporal-gyrus', 'parahippocampal-gyrus', 'inferior-longitudinal-fasciculus'],
    sign: 'prosopagnosia (face blindness)',
    why: 'The fusiform face area sits here. Damage to both sides is worse than to the right alone.',
    sources: [BOOK('NBK559324'), PUBMED('19334311')],
  },
  {
    id: 'landmarks',
    prompt: 'Sees well, but no longer recognises buildings and landmarks, so they get lost.',
    side: 'usually the right side',
    target: 'parahippocampal-gyrus',
    also: ['parahippocampal place area', 'ppa'],
    broad: ['temporal-lobe'],
    near: ['lingual-gyrus', 'fusiform-gyrus', 'hippocampus', 'entorhinal-cortex'],
    sign: 'landmark agnosia',
    why: 'The back of this gyrus responds to places and scenes the way the fusiform does to faces.',
    sources: [PUBMED('12507041')],
  },

  // ── seeing and hearing ──────────────────────────────────────────────────────────────
  {
    id: 'blind',
    prompt: 'Has gone blind though the eyes and pupils work, and may insist they can still see.',
    side: 'both sides',
    target: 'pericalcarine-cortex',
    accept: ['occipital-lobe', 'calcarine-sulcus'],
    also: ['primary visual cortex', 'visual cortex', 'v1', 'striate cortex'],
    near: ['cuneus', 'lingual-gyrus'],
    sign: 'cortical blindness',
    why: 'This is the primary visual cortex. Not noticing the blindness is called Anton syndrome.',
    sources: [BOOK('NBK538155'), BOOK('NBK560626')],
  },
  {
    id: 'lower-quarter',
    prompt: 'Both eyes lose the lower quarter of vision on one side.',
    side: 'opposite the blind quarter',
    target: 'cuneus',
    broad: ['occipital-lobe', 'visual cortex', 'primary visual cortex', 'v1'],
    near: ['pericalcarine-cortex', 'calcarine-sulcus', 'parieto-occipital-sulcus'],
    sign: 'loss of the opposite lower quarter of vision',
    why: 'Vision is stored upside down: the upper bank of the calcarine sulcus sees the lower half.',
    sources: [BOOK('NBK538474')],
  },
  {
    id: 'upper-quarter',
    prompt: 'Both eyes lose the upper quarter of vision on one side.',
    side: 'opposite the blind quarter',
    target: 'lingual-gyrus',
    accept: ['temporal-lobe'],
    also: ["meyer's loop", 'meyer loop'],
    broad: ['occipital-lobe', 'visual cortex', 'primary visual cortex', 'v1'],
    near: ['pericalcarine-cortex', 'calcarine-sulcus', 'fusiform-gyrus'],
    sign: 'loss of the opposite upper quarter of vision',
    why: 'The lower bank of the calcarine sulcus sees the upper half. The temporal lobe can do this too (Meyer’s loop).',
    sources: [BOOK('NBK538474'), BOOK('NBK558982')],
  },
  {
    id: 'deaf',
    prompt: 'The ears test normal, but they can’t hear.',
    side: 'both sides',
    target: 'transverse-temporal-gyrus',
    accept: ['superior-temporal-gyrus'],
    also: ['primary auditory cortex', 'auditory cortex', 'a1'],
    broad: ['temporal-lobe'],
    near: ['planum-temporale', 'lateral-sulcus', 'insula'],
    sign: 'cortical deafness',
    why: 'Heschl’s gyrus is the primary auditory cortex. It’s rare, because both sides have to be hit.',
    sources: [PMC('PMC8615419')],
  },

  // ── relays and connections ──────────────────────────────────────────────────────────
  {
    id: 'burning',
    prompt: 'Months after a stroke, one side of the body burns, and even light touch hurts.',
    side: 'opposite the pain',
    target: 'thalamus',
    also: ['ventral posterolateral nucleus', 'vpl'],
    sign: 'burning pain on the opposite side',
    why: 'Central post-stroke pain (Dejerine-Roussy). It often starts as numbness, then turns to pain.',
    sources: [BOOK('NBK519047')],
  },
  {
    id: 'left-hand',
    prompt: 'Eyes closed, can’t name an object in the left hand, but names it at once in the right.',
    side: 'in the middle',
    target: 'corpus-callosum',
    also: ['callosum', 'callosal body'],
    near: ['forceps-major', 'forceps-minor', 'cingulate-gyrus'],
    sign: 'a left hand that can’t name what it feels',
    why: 'The left hand reports to the right half of the brain, and this is its bridge to the language side.',
    sources: [PMC('PMC6541908'), PUBMED('10965156')],
  },
];
