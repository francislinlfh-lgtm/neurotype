# How the game works

Every mode, rule and limit in detail. For a short introduction, see the [README](../README.md).

## Modes and decks

- **learn**: no clock and no typing. Browse a deck (or every deck at once) region by region:
  its name, where to find it and what it does. Turn on *cover names* to use the deck as
  flashcards (space reveals the name). The buttons at the bottom start practice or recall on
  the deck you just studied.
- **practice**: the name is shown in faint text and you type over it, with per-letter feedback.
  Measures typing speed (wpm), character accuracy and completed terms.
- **recall**: no name is shown. Identify the structure from memory. Measures identification
  accuracy, how many you named on the first try, and which regions you missed.
- **damage**: a symptom is described ("can't repeat a sentence back"). Name or tap the region whose
  damage causes it. Ten cards a round, no clock, two tries. See [Damage](#damage).
- **rush**: a 60-second continuous run. Name as many highlighted structures as you can.
  Correct answers move to the next region instantly, and consecutive correct answers build a
  combo that multiplies points. See [Rush](#rush).
- **daily**: today's Rush. The same regions for everyone, one attempt per deck, with a result
  you can share. See [Daily challenge](#daily-challenge).

Practice and Recall run as a 60-second session or a 10-question session. Rush is always 60
seconds, and so is the daily. Every mode uses one of five decks (77 questions in all):

| deck  | structures | views |
| ----- | ---------- | ----- |
| lobes | frontal, parietal, temporal and occipital lobes (lateral); frontal, parietal and occipital lobes (medial); cerebellum; brainstem; corpus callosum | lateral and medial surfaces, midsagittal section |
| gyri  | precentral, postcentral, middle frontal, superior frontal, supramarginal, angular, superior/middle/inferior temporal, transverse temporal (Heschl's), lingual, parahippocampal gyri and gyrus rectus; pars opercularis, triangularis and orbitalis; superior parietal and paracentral lobules; cingulate gyrus and anterior cingulate cortex; fusiform gyrus; entorhinal cortex; precuneus; cuneus; insula; planum temporale; temporal pole; pericalcarine, lateral occipital, and lateral and medial orbitofrontal cortex | lateral and medial surfaces; inflated lateral and medial surfaces |
| sulci | central, lateral (Sylvian), precentral, postcentral, superior and inferior frontal, superior and inferior temporal, intraparietal, calcarine, parieto-occipital, callosal, marginal and subparietal sulci; circular sulcus of the insula | inflated lateral and medial surfaces |
| deep  | thalamus, caudate nucleus, putamen, globus pallidus, hippocampus, amygdala, lateral, third and fourth ventricles; brainstem; cerebellum; corpus callosum | coronal and midsagittal sections |
| tracts | forceps major and minor, anterior thalamic radiation, corticospinal tract, cingulum, parahippocampal cingulum, superior and inferior longitudinal fasciculi, uncinate fasciculus | axial and coronal sections |

Anterior faces left on every lateral, medial and sagittal figure, and up on axial sections.
Lateral figures show the left hemisphere; medial figures the right.

Settings has five color themes: dark (the default), paper (light), ocean, high contrast, and
custom, which starts from one of the others and uses a highlight color you pick. Every preset
keeps text at WCAG AA contrast (`src/ui/theme.test.ts`); a custom highlight that is hard to read
gets a warning. The theme is saved in the browser and painted before the app loads.

## Keys

| key | action |
| --- | ------ |
| type | starts the session (the clock waits for your first keystroke) |
| `enter` | submit (recall), or continue after a skipped answer is shown |
| `shift` + `enter` | skip: recall and rush show the answer, then ask that structure again a few questions later |
| `?` | recall: reveal the next letter of the answer (up to half of it); costs the first-try credit |
| `esc` | pause / resume (the session also pauses when the tab is hidden) |
| `tab` + `enter` | restart (not once a daily challenge has started) |
| any letter | brings focus back to the answer field |

Everything is reachable with Tab, and nothing needs a mouse. On touch screens, skip and restart
are buttons. In damage mode, `enter` submits and moves on, `shift` + `enter` shows the answer.

## While you type

In practice, an on-screen keyboard sits under the game, with keys tinted by the finger that
strikes them. It lights up as you press keys, pulses on the next key, and asks for backspace
after a wrong letter. The other modes don't show it: pointing at a key would give away the
answer. It's hidden on touch screens and in windows under 700px tall.

Notes under the answer say how to find the region (relative to landmarks drawn in that view)
and what it does:

- **practice** shows both for the region you're typing.
- **recall**, once an answer is shown after a skip, shows both for that region.
- **recall**, after a wrong name, says where the structure you named really is. The figure
  shows it in red when it's on the same view (only the part outside the answer), or as a
  small figure in the top-right corner when it's asked on a different view.
- otherwise, recall and rush show what the previous answer does, labelled **previous answer**,
  and stay quiet if that line would name the question on screen.

A region answered only after a wrong name or a letter hint comes back a few questions later,
marked **again**, so you can check it sticks without help.

Figures carry orientation letters beside them: A/P on every lateral, medial, sagittal and axial
view, and L/R on coronal and axial sections (worked out from the atlas's own left and right
parcels). Small highlights (thin tracts, the caudate, the fourth ventricle) get a soft ring so
they can be found at a glance.

The keyboard and the notes can each be turned off in settings.

## Anatomical accuracy

Figures come from the ggseg 2D atlases: the Desikan-Killiany (DK) cortical parcellation, the
Destrieux parcellation of gyri and sulci, the FreeSurfer `aseg` segmentation and the TRACULA
white-matter tracts (all MIT-licensed packages; see [ATTRIBUTION.md](../ATTRIBUTION.md)). The
atlas boundaries are used exactly as published. Every highlight is a union of whole atlas regions,
listed by atlas id in [`src/anatomy/structures.ts`](../src/anatomy/structures.ts).

The one-line region functions in [`src/anatomy/functions.ts`](../src/anatomy/functions.ts) are
simplified summaries of standard neuroanatomy. Most regions do more than a line can say, sulci
and ventricles are described by what they mark or hold, and the gyrus rectus says plainly that
its role is unclear. The location lines in [`src/anatomy/landmarks.ts`](../src/anatomy/landmarks.ts)
are keyed by structure id, because the same name can be asked on different views, and describe
each region relative to neighbours drawn on its own figure.

How the label-to-highlight mapping is checked:

1. `src/anatomy/anatomy.test.ts` asserts that every parcel a structure lights exists in that
   structure's view, that no two structures in a deck share a highlight, that lobes don't
   overlap, and that no accepted answer belongs to two structures.
2. `npm run dev`, then open `/verify.html`: a dev-only sheet that draws every structure with its
   name, view and atlas parcels, for checking by eye. It is not part of the production build.

Known limits, stated plainly:

- The ggseg figures are **schematic 2D projections**, not photographs or MRI slices. Regions are
  drawn with small gaps between them.
- The DK lateral panel shows the insula and transverse temporal gyrus as if exposed. On a real
  brain they are hidden in the lateral sulcus, so they are never asked on that panel.
- The Destrieux figures are drawn on the **inflated** cortical surface, and the caption says
  so. Sulci appear as bands rather than folds, and the insula, Heschl's gyrus and planum
  temporale are visible. That is the representation in which the insula and Heschl's gyrus are
  asked.
- DK has no single "inferior frontal gyrus" or "angular gyrus" region. On DK figures the game
  asks for the three pars, and the angular gyrus comes from Destrieux instead.
- Destrieux groups the transverse parietal sulci with the intraparietal sulcus. The game calls
  that region the intraparietal sulcus. It has no separate cingulate-sulcus region, so only its
  marginal ramus is asked.
- The tracts are cross-sections of TRACULA's pathways at three slice positions. The two
  cingulum questions are small targets.
- Some regions are left out because the highlight would be too small to identify fairly: the
  temporal lobe on the medial panel (a sliver almost identical to the parahippocampal gyrus) and
  the occipital pole.
- "Pericalcarine cortex" is the DK name for the cortex lining the calcarine sulcus. Functional
  names ("primary visual cortex", "primary motor cortex", "Broca's area") get a hint, not a
  penalty, because they don't map exactly onto atlas regions.
- Lobes follow FreeSurfer's DK lobe mapping. On the medial surface, the paracentral lobule,
  which straddles the frontal and parietal lobes, is lit for neither.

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
- A misspelling is accepted when it is within 1 edit (2 for names of 13+ characters) of the
  target and strictly closer to the target than to any other structure. The allowance is also
  capped below the distance to the nearest other name: "forceps major" and "forceps minor" are
  two edits apart, so each tolerates only one. Names under 6 characters, and names with digits,
  must be exact.

Personal bests are kept per mode, deck and length: wpm for practice, identified count for 60s
recall, accuracy then speed for 10-question recall, and score (plus longest combo) for rush.
Daily runs keep their own bests, separate from Rush.

**Adaptive order.** Recall and Rush results update per-structure stats. Each deck is dealt in shuffled
"bags" in which every structure appears once, and structures missed more often than not appear
twice. Within a bag, the order is weighted toward missed structures, so in a 10-question
session over a larger deck they are the ones most likely to come up. The same structure never
comes twice in a row. You can turn this off in settings. The daily challenge never adapts.

## Rush

| event | what happens |
| ----- | ------------ |
| correct | 100 points × combo multiplier, and the next region appears at once. The answer you typed drifts up and fades as the next one lands. |
| combo | ×1 for 1–4 in a row, ×2 from the 5th, ×3 from the 10th, ×4 from the 20th. A thin bar under the combo fills toward the next multiplier. Reaching a new multiplier (and every 10 after 20) shows the multiplier large beside the figure, pops the combo, and gets a taller bar in the trail. |
| wrong structure named | A miss. The combo resets, the answer is shown for 1.5 s with the run's clock stopped (Enter can't skip this, and reading the correction costs no run time), and the region comes back four questions later. The first correct answer for it after that is worth 50 instead of 100. |
| skip (`shift` + `enter`) | Same as a miss: no free skips to protect a combo. |
| text that names no structure | A typing slip. The text stays so you can fix it, with no penalty and no combo loss. |
| functional name ("primary motor cortex") | A hint, as in Recall. No penalty. |
| pause (`esc`, or switching tabs) | The clock stops. On resume, a different region comes up and the combo resets, so pausing can't be used to think. |

The HUD shows the countdown, combo with its multiplier, and score. Under the figure,
a row of short bars marks the run so far: accent for identified, red for missed, grey for
skipped. Each answer adds one on the right.

The results screen shows the score beside your personal best for that deck (stored locally), then
regions identified, accuracy and best combo. Each missed region follows as a small figure with
what you typed and how to find it. When anything was missed, **review mistakes** is focused so Enter starts a review (see below); otherwise it's
**play again**.

Before a free run on a deck that isn't known yet (less than 80% of it played, or a first-try rate
under 85% across recall and rush), the line under the input suggests recall first. Timed recall
has no proven learning benefit; rush is meant as a speed drill once a deck is known. The daily
never shows this.

## Spaced review

Recall makes names stick; reviews spread over days make them last. Each region has a place on a
ladder of review gaps: 1, 3, 7, 14, 28 and 56 days (`src/game/schedule.ts`).

- **Learning a region:** it joins the ladder the first time it is named correctly without help
  (no wrong answer, no letters, no hint) in recall or rush, including a retry a few questions
  after a miss. It is then due the next day.
- **On its due day:** a clean recall moves it one rung up; a recall that needed help keeps the
  rung and repeats the gap; a skip or a wrong structure sends it back to tomorrow (a lapse).
- **Once a day:** only a region's first attempt of the day moves it, so a second round, a rush
  run or the daily can't make it look more secure than it is. Practice (copying the name) never
  counts. Reviewing early never moves a region up, but an early miss still pulls it back.
- **Stages:** learning (gaps up to 7 days), learned (after three successful relearning days),
  mastered (after passing the 14- and 28-day gaps).
- **Due today:** when anything is due, the session bar shows **due today · n**. It starts an
  untimed recall round of up to 20 due regions across all decks, most overdue (relative to the
  gap) first; misses come back within the round, as in a review.
- **Exam date (settings):** no gap is longer than 15% of the days left, so everything comes back
  before the exam. After the date passes, the ladder is back to normal.
- **Slow but correct:** a clean answer that took far longer than usual to start typing (more
  than 2.5× the session's median time to first keystroke, and over 4 s; judged once there are
  five clean answers) keeps its rung instead of climbing: right, but not yet fluent. Time to the
  first keystroke is used so that typing speed on a phone doesn't count.
- **Mix-ups:** every "shown A, named B" is counted (`src/game/confusions.ts`). A due review adds
  up to four regions that are mixed up with the due ones, so confusable pairs come up together,
  and the learn tab lists the names a region gets mixed up with.
- **The learn tab's** progress strip is a mastery map: each segment is coloured by stage (new,
  learning, learned, mastered), and its tooltip names the region and stage.
- **Streak:** days in a row on which the player cleared what was due (or played when nothing
  was), or finished the daily, shown from two days in the session bar
  (`src/game/streak.ts`). Up to two missed days are bridged automatically, one bridge is earned
  back every 7 days, and a lost streak quietly starts again: no "you broke your streak" message.
- **Existing players:** a progress record from before spaced review gets a schedule from its
  stats: every region already named correctly on the first try is treated as learned on the day
  it was last seen.

The gaps follow the evidence that spacing matters far more than the exact shape of the schedule
(Latimier, Peyre & Ramus 2021: spaced over massed retrieval g ≈ 0.74; expanding vs equal gaps
g ≈ 0.03). Settings can **export** progress (stats, schedule, bests) as a JSON file and **import**
it on another browser, since everything lives in localStorage.

New players start on untimed 10-question rounds; the 60-second length is still one click away.

## Review mistakes

Every results screen with misses offers **review mistakes (n)**. It deals only those regions,
shuffled, with no clock: rush and recall misses are reviewed in recall, and practice terms in
practice. A region skipped or missed again comes back within the review, up to three times in
all. The counter reads `review 2/5` for regions answered so far. Reviews update the
per-structure stats behind adaptive order, but never set a personal best or appear in your
recent scores. Restarting, or picking a mode or deck, goes back to your usual settings.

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
"cuneus". The fixed 60 seconds rewards fluent recall, but accuracy and misses are reported
separately from the score. Shorter accepted forms ("superior parietal") work as in
Recall.

## Damage

Each card gives one symptom and which side is damaged, over an unlit figure. The answer can be
typed (functional names such as "Broca's area", "V1" or "frontal eye field" count) or tapped. A wrong
region is compared with the right one: "not the angular gyrus: that would give Gerstmann
syndrome". The answer lights up red with the syndrome's name, one line on why, and a link to a
source. Missed cards come back once in the same round and first in the next one.

It keeps its own record and never changes a region's recall stats or review schedule. The cards,
their sources and what was left out are in [docs/damage.md](damage.md). `?damage` at the end
of the address opens the mode directly.

## Daily challenge

The **daily** tab plays today's challenge for the selected deck: a normal Rush run with the same
rules, dealt from a seed made of the local calendar date and the deck. Everyone who plays a
deck on the same date gets the same regions in the same order, and the order ignores your
stats and the adaptive setting. Daily #1 was 6 November 2026, and a new one starts at local
midnight, including in a tab left open.

- **One attempt per deck per day.** The attempt counts from the first keystroke and is saved
  after every answer. Restart is disabled once it starts. Reloading, or switching deck or tab,
  ends the run where it stood, marked *ended early*, so there's no second look at the regions.
  Only runs that reach the end of the 60 seconds update stats and personal bests.
- **Results** show the same breakdown as a Rush run. **copy result** (focused, so Enter works)
  copies a spoiler-free summary. On a phone it opens the share sheet instead:

  ```
  neurotype daily #1 · lobes
  1,450 · 14 identified · 88% · max combo 9
  🟩🟩🟩🟩🟥🟩🟩🟩🟩🟩
  🟩🟩🟩⬜🟩🟩
  https://…
  ```

  The text names no structures, so it can't give anything away. The link is the page's own
  address, and it's left off on localhost. If the clipboard is unavailable, the text is shown
  selected for copying by hand.
- Coming back to a deck you've already played shows that run and the time until the next
  daily. Rush is always available.

It's honour-system and local. Clearing site data or resetting progress in settings allows a
replay. No server is involved, so nothing stops that, and the shared text is self-reported.
