/**
 * What each structure does, in one short line, keyed by the structure's name (a name asked in
 * several views shares its line). These are simplified study notes: most regions do more than
 * a line can say, and sulci and ventricles are described by what they mark or hold.
 */
const FUNCTIONS: Readonly<Record<string, string>> = {
  // lobes
  'frontal lobe': 'planning, decision-making, voluntary movement, and speech production',
  'parietal lobe': 'touch and body sense, spatial awareness, and attention',
  'temporal lobe': 'hearing, language comprehension, memory, and recognizing objects and faces',
  'occipital lobe': 'the main visual processing center of the brain',
  cerebellum: 'coordination, balance, timing, and motor learning',
  brainstem: 'breathing, heart rate, and arousal; carries signals between brain and body',
  'corpus callosum': 'the largest bundle of fibers connecting the two hemispheres',

  // gyri and cortex
  'precentral gyrus': 'primary motor cortex: sends the commands for voluntary movement',
  'postcentral gyrus': 'primary somatosensory cortex: receives touch, pain, and body position',
  'middle frontal gyrus': 'working memory, attention, and executive control',
  'superior frontal gyrus': 'working memory and, toward the back, planning of movement',
  'pars opercularis': 'part of Broca’s area: speech production and articulation',
  'pars triangularis': 'part of Broca’s area: language production and word meaning',
  'pars orbitalis': 'semantic processing: linking words to their meaning',
  'supramarginal gyrus': 'phonological processing: holding and manipulating the sounds of words',
  'angular gyrus': 'reading, number processing, semantic memory, and attention',
  'superior parietal lobule': 'spatial orientation, and guiding attention and reaching',
  'superior temporal gyrus': 'hearing and speech comprehension; includes Wernicke’s area on the left',
  'middle temporal gyrus': 'word meaning and semantic memory, plus visual motion toward the back',
  'inferior temporal gyrus': 'visual recognition of objects and shapes',
  'lateral occipital cortex': 'recognizing objects and perceiving their shape',
  'lateral orbitofrontal cortex': 'evaluating negative outcomes and adjusting behavior',
  'medial orbitofrontal cortex': 'valuing rewards and guiding choices',
  'gyrus rectus': 'part of the ventromedial prefrontal cortex; its exact role is unclear',
  'paracentral lobule': 'motor and sensory control of the leg and foot, and bladder control',
  'cingulate gyrus': 'links emotion, attention, pain, and action',
  precuneus: 'self-reflection, episodic memory, and visuospatial imagery',
  cuneus: 'basic visual processing, especially from the lower visual field',
  'lingual gyrus': 'visual processing, especially from the upper visual field',
  'pericalcarine cortex': 'primary visual cortex: the first cortical stop for vision',
  'parahippocampal gyrus': 'memory encoding and recognizing scenes and places',
  'entorhinal cortex': 'gateway between hippocampus and cortex; among the first areas hit by Alzheimer’s',
  'fusiform gyrus': 'recognizing faces and written words',
  'anterior cingulate cortex': 'noticing errors and conflict, and the emotional side of pain',
  'transverse temporal gyrus': 'primary auditory cortex: the first cortical stop for sound',
  'planum temporale': 'processing speech sounds; larger on the left in most people',
  'temporal pole': 'knowledge of people and concepts, and social and emotional processing',
  insula: 'taste, inner body sensation, emotion, and self-awareness',

  // sulci: landmarks more than functions
  'central sulcus': 'separates the motor cortex in front from the sensory cortex behind',
  'lateral sulcus': 'separates the temporal lobe from the frontal and parietal lobes above',
  'precentral sulcus': 'marks the front edge of the primary motor cortex',
  'postcentral sulcus': 'marks the back edge of the primary somatosensory cortex',
  'superior frontal sulcus': 'separates the superior and middle frontal gyri; the frontal eye field is nearby',
  'inferior frontal sulcus': 'separates the middle and inferior frontal gyri',
  'superior temporal sulcus': 'social perception: gaze, biological motion, and voices',
  'inferior temporal sulcus': 'separates the middle and inferior temporal gyri',
  'intraparietal sulcus': 'number sense, eye movements, and reaching toward targets',
  'circular sulcus of the insula': 'the groove that outlines the insular cortex',
  'calcarine sulcus': 'the groove lined by primary visual cortex',
  'parieto-occipital sulcus': 'separates the parietal and occipital lobes on the inner surface',
  'callosal sulcus': 'the groove running along the top of the corpus callosum',
  'marginal sulcus': 'the upturned end of the cingulate sulcus, just behind the paracentral lobule',
  'subparietal sulcus': 'separates the precuneus from the cingulate gyrus below',

  // deep structures
  thalamus: 'relay hub passing sensory and motor signals to the cortex',
  'caudate nucleus': 'part of the basal ganglia: goal-directed action and learning',
  putamen: 'part of the basal ganglia: movement control and habit learning',
  'globus pallidus': 'part of the basal ganglia: regulates movement by inhibiting the thalamus',
  hippocampus: 'forms new memories and supports spatial navigation',
  amygdala: 'emotion processing, especially threat and fear, and emotional memory',
  'lateral ventricle': 'fluid-filled chamber in each hemisphere; its choroid plexus makes CSF',
  'third ventricle': 'narrow fluid-filled midline space between the two thalami',
  'fourth ventricle': 'fluid-filled space between the brainstem and cerebellum',

  // white-matter tracts
  'forceps major': 'connects the occipital lobes through the back of the corpus callosum',
  'forceps minor': 'connects the frontal lobes through the front of the corpus callosum',
  'anterior thalamic radiation': 'connects the thalamus with the frontal lobe',
  'corticospinal tract': 'carries voluntary movement commands from the cortex to the spinal cord',
  cingulum: 'links frontal, parietal, and medial temporal cortex; emotion and memory',
  'parahippocampal cingulum': 'lower part of the bundle: carries memory signals near the hippocampus',
  'superior longitudinal fasciculus': 'connects frontal and parietal cortex: attention, language, movement',
  'inferior longitudinal fasciculus': 'connects the occipital and temporal lobes: visual recognition, reading',
  'uncinate fasciculus': 'connects the front of the temporal lobe to the orbitofrontal cortex',
};

export function regionFunction(name: string): string | undefined {
  return FUNCTIONS[name];
}

export function describedNames(): string[] {
  return Object.keys(FUNCTIONS);
}
