# neurotype

A keyboard-first neuroanatomy game. One brain structure is highlighted; type its name.

- **practice**: the name is shown in faint text and you type over it, with per-letter feedback.
  Measures typing speed (wpm), character accuracy and completed terms.
- **recall**: no name is shown. Identify the structure from memory. Measures identification
  accuracy, response time, attempts, and how each region went.
- **rush**: a 60-second continuous run. Name as many highlighted structures as you can.
  Correct answers move to the next region instantly, and consecutive correct answers build a
  combo that multiplies points. See [Rush](#rush).

Practice and Recall run as a 60-second session or a 10-question session. Rush is always 60
seconds. Every mode uses one of three decks:

| deck  | structures | views |
| ----- | ---------- | ----- |
| lobes | frontal, parietal, temporal and occipital lobes; cerebellum; brainstem; corpus callosum | lateral surface, midsagittal section |
| gyri  | precentral, postcentral, middle frontal, superior frontal, supramarginal, superior/middle/inferior temporal, lingual and parahippocampal gyri; pars opercularis, triangularis and orbitalis; superior parietal lobule; paracentral lobule; cingulate gyrus; precuneus; cuneus; pericalcarine and lateral occipital cortex | lateral surface (left hemisphere), medial surface (right hemisphere) |
| deep  | thalamus, caudate nucleus, putamen, globus pallidus, hippocampus, amygdala, lateral, third and fourth ventricles; brainstem; cerebellum; corpus callosum | coronal and midsagittal sections |

Anterior faces left on every lateral, medial and sagittal figure.

## Keys

| key | action |
| --- | ------ |
| type | starts the session (the clock waits for your first keystroke) |
| `enter` | submit (recall), or continue after a skipped answer is shown |
| `shift` + `enter` | skip: recall and rush show the answer, then ask that structure again a few questions later |
| `esc` | pause / resume (the session also pauses when the tab is hidden) |
| `tab` + `enter` | restart |
| any letter | brings focus back to the answer field |

Everything is reachable with Tab, and nothing needs a mouse. On touch screens, skip and restart
are buttons.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests: state machine, rush rules, answer judging, scoring, ordering, atlas mapping
npm run build      # type-check + production build into dist/
```

`dist/` is a static site with relative asset paths. Upload it to any static host (Netlify,
Vercel, Cloudflare Pages, GitHub Pages, S3). There is no backend; progress lives in
`localStorage` under `neurotype:v1`.

## Anatomical accuracy

Figures come from the ggseg 2D atlases: the Desikan-Killiany (DK) cortical parcellation and the
FreeSurfer `aseg` segmentation (MIT licensed; see [ATTRIBUTION.md](ATTRIBUTION.md)). The atlas
boundaries are used exactly as published. Every highlight is a union of whole atlas regions,
listed by atlas id in [`src/anatomy/structures.ts`](src/anatomy/structures.ts).

How the label-to-highlight mapping is checked:

1. `src/anatomy/anatomy.test.ts` asserts that every parcel a structure lights exists in that
   structure's view, that no two structures in a deck share a highlight, that lobes don't
   overlap, and that no accepted answer belongs to two structures.
2. `npm run dev`, then open `/verify.html`: a dev-only sheet that draws every structure with its
   name, view and atlas parcels, for checking by eye. It is not part of the production build.

Known limits, stated plainly:

- The ggseg figures are **schematic 2D projections**, not photographs or MRI slices. Regions are
  drawn with small gaps between them.
- The lateral panel shows the insula and transverse temporal gyrus as if exposed, as the atlas
  does. On a real brain they are hidden in the lateral sulcus, so neither is ever asked. They
  appear only as muted context.
- DK has no single "inferior frontal gyrus" or "angular gyrus" region. The game asks for the
  three pars, which DK does delineate, and does not ask about inferior parietal cortex.
- "Pericalcarine cortex" is the DK name for the cortex lining the calcarine sulcus. Functional
  names ("primary visual cortex", "primary motor cortex", "Broca's area") get a hint, not a
  penalty, because they don't map exactly onto atlas regions.
- Lobes follow FreeSurfer's DK lobe mapping. Only lateral-surface regions are used, so the lobe
  questions never depend on contested medial assignments such as the paracentral lobule.

## Scoring

**Practice**

- wpm = (characters of completed terms + one separator per term + correctly typed prefix of a
  term cut off by the timer) ÷ 5 ÷ active minutes
- accuracy = correct keystrokes ÷ all keystrokes, including ones later backspaced

**Recall**

- accuracy = correct answers ÷ (every judged answer + skips). Accepted misspellings and hints
  for functional names are not counted as errors.
- identified = structures named correctly. *first try* = named correctly with no wrong answer
  or hint first.
- avg correct time = mean time from the question appearing to the correct answer. Paused time
  is excluded.
- A misspelling is accepted when it is within 1 edit (2 for names of 13+ characters) of the
  target and strictly closer to the target than to any other structure. Names under 6
  characters, and names with digits, must be exact.

Personal bests are kept per mode, deck and length: wpm for practice, identified count for 60s
recall, accuracy then speed for 10-question recall, and score (plus longest combo) for rush.

**Adaptive order.** Recall and Rush results update per-structure stats. Each deck is dealt in shuffled
"bags" in which every structure appears once, and structures missed more often than not appear
twice. Within a bag, the order is weighted toward missed structures, so in a 10-question
session over a larger deck they are the ones most likely to come up. The same structure never
comes twice in a row. You can turn this off in settings.

## Rush

| event | what happens |
| ----- | ------------ |
| correct | 100 points × combo multiplier, and the next region appears at once. The answer you typed drifts up and fades as the next one lands. |
| combo | ×1 for 1–4 in a row, ×2 from the 5th, ×3 from the 10th, ×4 from the 20th. Reaching a new multiplier (and every 10 after 20) gets a brief pop and a taller bar in the trail. |
| wrong structure named | A miss. The combo resets, the answer is shown for 0.9 s (Enter can't skip this), and the region comes back four questions later. The first correct answer for it after that is worth 50 instead of 100. |
| skip (`shift` + `enter`) | Same as a miss: no free skips to protect a combo. |
| text that names no structure | A typing slip. The text stays so you can fix it, with no penalty and no combo loss. Slips are reported separately in the results. |
| functional name ("primary motor cortex") | A hint, as in Recall. No penalty. |
| pause (`esc`, or switching tabs) | The clock stops. On resume, a different region comes up and the combo resets, so pausing can't be used to think. |

The HUD shows the countdown, accuracy, combo with its multiplier, and score. Under the figure,
a row of short bars marks the run so far: accent for identified, red for missed, grey for
skipped. Each answer adds one on the right.

The results screen compares the run with your personal best for that deck (score and longest
combo, both stored locally) and shows how far off you were. It lists earlier scores, shows each
missed region as a small figure with what you typed, and focuses **play again** so Enter starts
another run.

**Why scores can't be inflated.**

- Each region takes one judged answer. A repeated Enter is dropped by the state machine's
  question-index guard.
- Naming the wrong structure costs the combo and 0.9 s. A misspelling of a wrong structure
  counts as naming it, so misspelt guesses can't be used to probe for free.
- Nothing hints at a match while you type: no live highlight and no auto-submit. Either would
  let you try names without consequence.
- A bot that types "frontal lobe" for every region scores less than a fifth of one that answers
  correctly at under half its speed (see `src/game/rush.test.ts`).

**Speed is not knowledge.** Points come only from correct identifications and the streak.
There is no time bonus, so a long name like "superior parietal lobule" earns the same as
"cuneus". The fixed 60 seconds rewards fluent recall, but accuracy, misses and typing slips are
reported separately from the score. Shorter accepted forms ("superior parietal") work as in
Recall.

## Code layout

```
src/
  anatomy/   atlas.generated.ts (geometry), views.ts (panels), structures.ts (names, aliases, parcels, decks)
  viz/       BrainView.tsx — draws a panel and lights parcels
  game/      machine.ts (session state machine), answer.ts (judging), order.ts (adaptive ordering),
             scoring.ts (summaries), useGame.ts (clocks, reveal timer, auto-pause)
  input/     TypingLine.tsx — the single input; practice letter rendering
  storage/   progress.ts — localStorage: stats, personal bests, recent sessions, settings
  ui/        header, config bar, stage, feedback, results, settings
  ui/rush/   RushHud (live readout), RushTrail (sequence bars), RushResults
scripts/build-atlas.mjs — regenerates the atlas module from a python-ggseg checkout
```

The state machine (`ready → running ⇄ paused → finished`, with `answering`/`revealed` inside
each question) is a pure reducer. Time is passed in on every action, and each question-scoped
action carries the index it was issued for, so double Enter, key repeat and late timers are
dropped instead of double-counting.

### Regenerating the atlas

```bash
git clone https://github.com/ggsegverse/python-ggseg /tmp/python-ggseg
git -C /tmp/python-ggseg checkout c68bfc628d08e941cb96a1121ec3fd44057031ff
npm run atlas -- /tmp/python-ggseg
```
