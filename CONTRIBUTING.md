# Contributing

Thanks for helping. You don't need to write code: a clear note that something is wrong is useful.

## Report an anatomy mistake

Open an issue with:

1. the deck and the region's name
2. what's wrong (the name, the highlighted area, where it says the region is, or what it does)
3. a source, such as a textbook page or a paper

Check the [known limits](docs/how-it-works.md#anatomical-accuracy) first. Some choices follow the
atlas on purpose.

## Change the code

For anything bigger than a small fix, open an issue before you start, so we can agree on it.

```bash
npm install
npm run dev
npm test
npm run build      # also checks the types
```

Both `npm test` and `npm run build` should pass before you open a pull request. Keep each pull
request to one change, and say how you checked it.

## Add or change content

- **A structure:** add it to `src/anatomy/structures.ts` using region ids from the atlas, then its
  function in `functions.ts` and its location in `landmarks.ts`. Run `npm run dev` and open
  `/verify.html` to check the highlight by eye.
- **A damage card:** add it to `src/anatomy/lesions.ts` with at least one source. See
  [docs/damage.md](docs/damage.md#adding-a-card).
- **Other accepted names:** add them to the structure's `aliases`. The tests fail if one answer
  could mean two structures.

## What won't be merged

- Atlases or images that don't allow reuse, including non-commercial licences.
- Hand-drawn changes to region outlines. The shapes stay as the atlases published them.
- Anything that collects names, emails or other personal details.
- New runtime dependencies without a strong reason.
- Claims that the game improves grades, unless a study shows it.

By contributing, you agree that your work is released under the [MIT licence](LICENSE).
