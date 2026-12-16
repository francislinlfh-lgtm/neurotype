# Damage mode

A symptom is described; the player names or taps the region whose damage causes it. 25 cards,
in [`src/anatomy/lesions.ts`](../src/anatomy/lesions.ts). The rules are in
[`src/game/damage.ts`](../src/game/damage.ts). A link ending in `?damage` opens the mode directly:
`https://playneurotype.com/?damage`.

## How a round works

- Ten cards, no clock: up to four missed last time, then cards never seen, then the oldest.
- Two tries. The first wrong region gets a comparison ("not the angular gyrus: that would give
  Gerstmann syndrome"); the second shows the answer.
- No try is used for the right area but not the part ("temporal lobe"), a region right next
  door, a misspelling, or a tap on a part the game has no name for.
- A missed card comes back once, three cards later. That second go isn't scored.
- A card is "solved" when it was right on the first try the last time it came up.

Damage mode keeps its own record (`lesions` in the saved progress). It doesn't change a region's
recall stats, its spaced-review schedule or the streak: knowing what a region does and
recognising it on a figure are different skills. Rounds are counted in the play counts as mode
`damage`, deck `mixed`.

## The cards

These are textbook localisations cut down to one line. Real lesions are rarely this tidy, and
this is a study aid, not a diagnostic one. Source titles were checked on 17 December 2026.

| symptom | answer | also accepted (examples) | damage | sources |
| --- | --- | --- | --- | --- |
| Follows everything you say, but their own words come out slow, broken and effortful. | **pars opercularis + pars triangularis** | broca's area, broca, inferior frontal gyrus | usually the left side | [Aphasia](https://www.ncbi.nlm.nih.gov/books/NBK559315/) |
| Talks smoothly and at length, but it’s word salad, and they don’t understand you either. | **superior temporal gyrus** | planum temporale, wernicke's area, wernicke, posterior superior temporal gyrus | usually the left side | [Wernicke Aphasia](https://www.ncbi.nlm.nih.gov/books/NBK441951/) |
| Speaks fluently and understands you, but can’t repeat a sentence back. | **supramarginal gyrus** | superior longitudinal fasciculus, arcuate fasciculus, arcuate, inferior parietal lobule | usually the left side | [Conduction Aphasia](https://www.ncbi.nlm.nih.gov/books/NBK537006/), [Repetition deficits in aphasia](https://pmc.ncbi.nlm.nih.gov/articles/PMC4070523/) |
| Can’t do sums, can’t write, mixes up left and right, and can’t say which finger is which. | **angular gyrus** | inferior parietal lobule | usually the left side | [Gerstmann Syndrome](https://www.ncbi.nlm.nih.gov/books/NBK519528/) |
| Eats only the right half of the plate, and shaves only the right half of the face. | **inferior parietal lobule** | parietal lobe, angular gyrus, inferior parietal lobule, inferior parietal lobe, inferior parietal | usually the right side | [Spatial Neglect](https://www.ncbi.nlm.nih.gov/books/NBK562184/) |
| Sees the cup clearly and the arm is strong, but the hand misses when reaching for it. | **superior parietal lobule** | intraparietal sulcus, precuneus, posterior parietal cortex | either side | [Optic ataxia review](https://pmc.ncbi.nlm.nih.gov/articles/PMC4000741/), [Optic ataxia lesions](https://pubmed.ncbi.nlm.nih.gov/15716470/) |
| Feels the key in the hand, but with eyes closed can’t tell that it’s a key. | **postcentral gyrus** | superior parietal lobule, primary somatosensory cortex, somatosensory cortex, s1 | opposite the hand | [Astereognosis](https://www.ncbi.nlm.nih.gov/books/NBK560773/) |
| The face and arm on one side go weak, while the leg is much less affected. | **precentral gyrus** | primary motor cortex, motor cortex, m1 | opposite the weakness | [Precentral Gyrus](https://www.ncbi.nlm.nih.gov/books/NBK544218/) |
| One leg is weak, but the arm and face on that side are nearly normal. | **paracentral lobule** | medial motor cortex, leg area | opposite the weakness | [Anterior cerebral artery infarcts](https://pubmed.ncbi.nlm.nih.gov/29542569/), [Precentral Gyrus](https://www.ncbi.nlm.nih.gov/books/NBK544218/) |
| After a stroke, both eyes keep drifting toward the side of the damage. | **middle frontal gyrus** | precentral sulcus, frontal eye field, frontal eye fields, fef | the side the eyes turn to | [Cerebral Cortex](https://www.ncbi.nlm.nih.gov/books/NBK537247/), [Frontal Cortex](https://www.ncbi.nlm.nih.gov/books/NBK554483/) |
| Walks as if drunk, and the hand overshoots when reaching for things. | **cerebellum** | cerebellar hemisphere, vermis | the same side as the clumsy hand | [Cerebellum](https://www.ncbi.nlm.nih.gov/books/NBK538167/), [Cerebellar Dysfunction](https://www.ncbi.nlm.nih.gov/books/NBK545251/) |
| Restless, dance-like movements that they can’t stop. | **caudate nucleus** | putamen, striatum, corpus striatum, neostriatum | both sides, wasting away slowly | [Chorea](https://www.ncbi.nlm.nih.gov/books/NBK430923/), [Huntington Disease](https://www.ncbi.nlm.nih.gov/books/NBK559166/) |
| Fully awake and aware, but paralysed: they can only blink and move their eyes up and down. | **brainstem** | pons, ventral pons, anterior pons | both sides, at the front | [Locked-in Syndrome](https://www.ncbi.nlm.nih.gov/books/NBK559026/) |
| Since the head injury they’ve turned impulsive, tactless and rude. | **lateral orbitofrontal cortex** | medial orbitofrontal cortex, gyrus rectus, orbitofrontal cortex, orbitofrontal, ofc | often both sides | [Frontal Lobe Syndrome](https://www.ncbi.nlm.nih.gov/books/NBK532981/) |
| Lies awake with open eyes and nothing is paralysed, yet they hardly speak or move. | **anterior cingulate cortex** | – | both sides | [Disorders of Diminished Motivation](https://www.ncbi.nlm.nih.gov/books/NBK537093/), [Akinetic mutism, cingulate lesions](https://pubmed.ncbi.nlm.nih.gov/2849547/) |
| Watches horror films and picks up snakes without feeling any fear. | **amygdala** | – | both sides | [Patient S.M.](https://pmc.ncbi.nlm.nih.gov/articles/PMC3030206/) |
| Remembers childhood, but forgets meeting you as soon as you leave the room. | **hippocampus** | entorhinal cortex, parahippocampal gyrus, medial temporal lobe, hippocampal formation | both sides | [Patient H.M.](https://pmc.ncbi.nlm.nih.gov/articles/PMC6007845/) |
| Can’t recognise their own family by face, but knows them as soon as they speak. | **fusiform gyrus** | fusiform face area, ffa | the right side, or both | [Prosopagnosia](https://www.ncbi.nlm.nih.gov/books/NBK559324/), [Ten prosopagnosia patients](https://pubmed.ncbi.nlm.nih.gov/19334311/) |
| Sees well, but no longer recognises buildings and landmarks, so they get lost. | **parahippocampal gyrus** | parahippocampal place area, ppa | usually the right side | [Landmark agnosia](https://pubmed.ncbi.nlm.nih.gov/12507041/) |
| Has gone blind though the eyes and pupils work, and may insist they can still see. | **pericalcarine cortex** | occipital lobe, calcarine sulcus, primary visual cortex, visual cortex, v1 | both sides | [Anton Syndrome](https://www.ncbi.nlm.nih.gov/books/NBK538155/), [Cortical Blindness](https://www.ncbi.nlm.nih.gov/books/NBK560626/) |
| Both eyes lose the lower quarter of vision on one side. | **cuneus** | – | opposite the blind quarter | [Posterior Cerebral Arteries](https://www.ncbi.nlm.nih.gov/books/NBK538474/) |
| Both eyes lose the upper quarter of vision on one side. | **lingual gyrus** | temporal lobe, meyer's loop, meyer loop | opposite the blind quarter | [Posterior Cerebral Arteries](https://www.ncbi.nlm.nih.gov/books/NBK538474/), [Superior Quadrantanopia](https://www.ncbi.nlm.nih.gov/books/NBK558982/) |
| The ears test normal, but they can’t hear. | **transverse temporal gyrus** | superior temporal gyrus, primary auditory cortex, auditory cortex, a1 | both sides | [Cortical deafness review](https://pmc.ncbi.nlm.nih.gov/articles/PMC8615419/) |
| Months after a stroke, one side of the body burns, and even light touch hurts. | **thalamus** | ventral posterolateral nucleus, vpl | opposite the pain | [Dejerine-Roussy Syndrome](https://www.ncbi.nlm.nih.gov/books/NBK519047/) |
| Eyes closed, can’t name an object in the left hand, but names it at once in the right. | **corpus callosum** | callosum, callosal body | in the middle | [Callosal touch transfer](https://pmc.ncbi.nlm.nih.gov/articles/PMC6541908/), [Callosal disconnection](https://pubmed.ncbi.nlm.nih.gov/10965156/) |

## Left out, or worded carefully

- **Incontinence** isn't used as a sign of paracentral lobule damage. It is often taught that
  way, but a study that looked for a specific site didn't find one
  ([PubMed 18541871](https://pubmed.ncbi.nlm.nih.gov/18541871/)).
- **Orbitofrontal damage** doesn't say that intelligence is spared.
- **Conduction aphasia** accepts the arcuate fasciculus, the classic answer, and says that newer
  imaging points to the cortex.
- **Optic ataxia** says its exact site is still debated.
- **Normal pressure hydrocephalus** was dropped, because nothing is damaged in the sense this
  mode asks about.

## Adding a card

Add it to `LESIONS` with at least one source. `src/game/damage.test.ts` checks that the ids exist,
that the symptom doesn't contain the answer, that every accepted answer is accepted, that the
region can be tapped, and that the text is short enough for a phone.
