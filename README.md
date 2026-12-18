# neurotype

**A brain region lights up. You type its name.**

Neurotype is a free neuroanatomy game that runs in the browser, for medical, neuroscience and
high-school students. No account needed.

**[Play it at playneurotype.com](https://playneurotype.com/)**

![Rush mode: regions light up one after another and their names are typed in, building a combo](docs/images/rush.gif)

## Why I made it

I struggle to stay engaged when I study neuroanatomy, so I wanted to make it fun.

## What it does

| mode | what you do |
| --- | --- |
| **learn** | Browse each region with no clock: its name, where it is and what it does. |
| **practice** | The name is shown faintly and you type over it. |
| **recall** | No name is shown. Type it from memory. |
| **damage** | Read a symptom, then name or tap the region whose damage causes it. |
| **rush** | 60 seconds. Right answers in a row multiply your points. |
| **daily** | One rush a day, with the same regions for everyone. |

There are 77 questions in five decks (lobes, gyri, sulci, deep structures and white-matter
tracts) and 25 damage cards, each with its source.

| learn | damage |
| --- | --- |
| ![The learn tab: the thalamus lit on a coronal section, with notes on where it is and what it does](docs/images/learn.png) | ![Damage mode: a symptom, the precentral gyrus lit in red, and one line on why](docs/images/damage.png) |

## How it's designed

- **You recall, you don't recognise.** There are no multiple-choice options to pick from. Being
  tested beats rereading for long-term memory, including in
  [a trial with medical residents](https://pubmed.ncbi.nlm.nih.gov/19930508/).
- **It brings regions back over days.** A region you know returns after 1, 3, 7, 14, 28 and then
  56 days, and one you miss returns tomorrow.
  [Spacing practice out](https://link.springer.com/10.1007/s10648-020-09572-8) matters much more
  than the exact gaps.
- **A wrong answer teaches you something.** Name the wrong region and the game shows you where that
  one really is.
- **The anatomy isn't drawn by hand.** Every outline comes from a published brain atlas, and tests
  check that each name lights the right parts.
- **It collects very little.** Progress stays in your browser. The site counts plays without any ID.

Neurotype hasn't been tested in a study, so I can't say that it raises exam scores. The figures are
simplified 2D drawings, not MRI scans. It's a study aid, not a clinical tool.

## Run it

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm test
```

## How it works

React, TypeScript and Vite, with no game engine. React is the only runtime dependency besides the
font.

- Each session is one pure state machine ([`src/game/machine.ts`](src/game/machine.ts)). Time is
  passed in with every action, so the rules can be tested without a browser.
- Each question is a list of atlas region ids and accepted names
  ([`src/anatomy/structures.ts`](src/anatomy/structures.ts)).
- Typos are forgiven only when the answer is clearly closer to the right name than to any other
  ([`src/game/answer.ts`](src/game/answer.ts)).
- The site is static. One small Cloudflare Worker handles feedback and anonymous play counts.

More detail:

- [How the game works](docs/how-it-works.md): every rule, the scoring, the review schedule and the
  known limits
- [Development](docs/development.md): code layout, deploying, hosting your own copy
- [Damage cards and their sources](docs/damage.md)

## How it was built

I built Neurotype with Claude Code, an AI coding assistant. I decided what to make, how it should
look and feel, and what to ship. Claude wrote most of the code, and it's credited as co-author on
the commits.

## Contributing

Corrections from people who know neuroanatomy are the most useful thing you can send. See
[CONTRIBUTING.md](CONTRIBUTING.md).

Ideas for later, not promises:

- structures that are missing, such as the internal capsule, fornix, hypothalamus and cranial nerve
  nuclei
- more than one view of each structure
- the same regions on real MRI slices

## Credits and licence

The code is under the [MIT licence](LICENSE). The brain atlases are not mine and keep their own
licences. They come from the [ggseg](https://github.com/ggsegverse) project and
[FreeSurfer](https://surfer.nmr.mgh.harvard.edu/). [ATTRIBUTION.md](ATTRIBUTION.md) lists every
source, what was changed and the papers to cite. If you reuse the figures, keep the files in
[`public/licenses/`](public/licenses) with them.
