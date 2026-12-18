# Development

How the code is laid out, how the site is deployed, and how to rebuild the atlas files. For a quick
start, see the [README](../README.md).

## Code layout

```
src/
  anatomy/   atlas.generated.ts (DK + aseg geometry), atlas-extra.generated.ts (Destrieux + TRACULA),
             views.ts (panels), structures.ts (names, aliases, parcels, decks),
             functions.ts (what each region does), landmarks.ts (how to find it),
             lesions.ts (damage mode's cards and their sources)
  viz/       BrainView.tsx — draws a panel, lights parcels, marks orientation
             geometry.ts — rough path areas (for the small-highlight ring) and left/right sides
  game/      machine.ts (session state machine), answer.ts (judging), order.ts (adaptive ordering),
             scoring.ts (summaries), daily.ts (daily seed, numbering, share text),
             schedule.ts (spaced review ladder, due list), readiness.ts (when to suggest recall over rush),
             confusions.ts (mix-ups), streak.ts (the forgiving streak),
             facts.ts (the notes under the answer, without spoilers; where a wrong name points),
             learn.ts (the learn tab's lists and cards),
             damage.ts (damage mode: judging, taps, dealing, the round),
             useGame.ts (dealing, clocks, reveal timer, auto-pause)
  input/     TypingLine.tsx — the single input; practice letter rendering
             Keyboard.tsx + keyLayout.ts — the on-screen keyboard and its next-key logic
  storage/   progress.ts — localStorage: stats, review schedule, personal bests, recent sessions, daily attempts,
             settings; parse/export for import and export
  feedback/  fields.ts (form fields, validation shared with the Worker), prompt.ts (when to ask),
             submit.ts (sending, retries), useFeedbackPrompt.ts (the React hook)
  analytics/ events.ts (play-count fields, validation shared with the Worker),
             track.ts (when to send, traffic source)
  ui/        header, config bar, stage, feedback, results, missed-region cards, settings,
             Learn.tsx (the learn tab), Damage.tsx (damage mode), theme.ts (color themes, contrast checks),
             FeedbackDialog.tsx (the player feedback form)
  ui/rush/   RushHud (live readout), RushTrail (sequence bars), RushResults
worker/      index.ts (routes /api/*), feedback.ts (checks a submission, forwards it to Apps Script),
             events.ts (checks a play count, writes it to Analytics Engine)
apps-script/ Code.gs + appsscript.json — pasted into the sheet's Apps Script (docs/feedback.md)
scripts/build-atlas.mjs — regenerates the atlas module from a python-ggseg checkout
scripts/mock-feedback-backend.mjs — local stand-in for the Apps Script, for wrangler dev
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

Destrieux and TRACULA ship as R data, so there is one extra conversion step. It needs Python
and the pure-Python `rdata` reader, not R:

```bash
curl -L -o /tmp/fs.rda https://raw.githubusercontent.com/ggsegverse/ggsegFreeSurfer/82d71b9235c3929fef6f71426ccdd7fc4ae5295f/R/sysdata.rda
curl -L -o /tmp/tracula.rda https://raw.githubusercontent.com/ggsegverse/ggsegTracula/a31b2300145609a104bd4f1aab543148e5c95cd4/data/tracula.rda
python -m venv /tmp/venv && /tmp/venv/bin/pip install rdata
/tmp/venv/bin/python scripts/extract_ggseg_rda.py /tmp/fs.rda .destrieux /tmp/destrieux.json
/tmp/venv/bin/python scripts/extract_ggseg_rda.py /tmp/tracula.rda tracula /tmp/tracula.json
node scripts/build-atlas-extra.mjs /tmp/destrieux.json /tmp/tracula.json
```

## Deploying

The live site is https://playneurotype.com/, served by Cloudflare Workers static assets
(`wrangler.jsonc`), plus a small Worker (`worker/`) that answers `/api/*` only. `www.playneurotype.com` redirects there (a redirect rule
on the Cloudflare zone, not in this repo), and the original
https://neurotype.francis-lin-lfh.workers.dev/ still works for links shared before the domain.
To publish a new version:

```bash
npm run deploy
```

That builds and runs a pinned Wrangler through `npx`, so Wrangler isn't a project dependency.
The first run on a machine needs `npx wrangler@4.158.0 login`.

`SITE_URL` in `.env.production` is the address the site lives at. If the site moves, change it
there and in the `routes` in `wrangler.jsonc`.

`SITE_ANALYTICS_TOKEN` in the same file adds Cloudflare Web Analytics to production builds:
page views, referrers and load times, with no cookies and nothing stored in the browser. The
*about, privacy and sources* section says so (the footer's **about** link, or the end of
settings). The numbers are in the Cloudflare dashboard under Analytics & Logs →
Web Analytics. Remove the line to build without it; `npm run dev` never includes it. For a one-off build elsewhere, set it on the command line instead:

```bash
SITE_URL=https://example.com/neurotype/ npm run build
```

On another host's build settings, add `SITE_URL` as an environment variable. In PowerShell, run
`$env:SITE_URL='https://example.com/neurotype/'; npm run build`.

The build adds the absolute `og:url`, `og:image` and canonical tags that link previews
need, so a shared daily result shows a card with `public/og.png`. Without `SITE_URL` the build
still works and warns that previews will have no image. A malformed value fails the build.

What ships besides the app:

- `licenses/`: the three ggseg MIT licenses, the FreeSurfer Software License terms the atlases
  require (with the preface that license prescribes), and `third-party.txt` with the full
  license of every bundled package. All are linked from *about, privacy and sources* in the app. See
  [ATTRIBUTION.md](../ATTRIBUTION.md).
- `og.png`: the 1200×630 preview image. To regenerate it, run `npm run dev`, open `/og.html`
  in a 1200×630 window, and save a screenshot over `public/og.png`. That page is dev-only, like
  `/verify.html`.
- `_headers` (Cloudflare reads it; it isn't served): the licence files are sent as UTF-8, and
  the hashed files in `assets/` are cached for a year.

The daily numbering starts at `DAILY_EPOCH` in `src/game/daily.ts` (daily #1), set to the
launch date, 2026-11-06. Don't change it after launch: every shared result's number would shift.

### Hosting your own copy

The settings in this repository point at playneurotype.com. Before you deploy a copy, change:

- `SITE_URL` in `.env.production` to your address, and delete the `SITE_ANALYTICS_TOKEN` line or use
  your own. Otherwise your build links to this site and sends its page views there.
- `name`, `routes` and `FEEDBACK_ALLOWED_ORIGINS` in `wrangler.jsonc`.
- `DAILY_EPOCH` in `src/game/daily.ts`, if you want your own daily numbering.

The feedback form and play counts need their own setup: [feedback.md](feedback.md) and
[analytics.md](analytics.md). The game works without either. Keep `public/licenses/` and
`ATTRIBUTION.md` with any copy, because the atlas licences require it.

## Feedback

A **feedback** link in the footer opens a short form about whether Neurotype is helping: how much (1–5, required), where the player noticed a difference, whether
an anatomy test score changed since they started, their study stage, and an optional note. An
anonymous summary of what the game measured goes with it (days since starting, regions
learned, first-try accuracy at the start and lately). After six completed sessions and a week
since the first, the form also offers itself once over the results screen, never during play.
It then stays away for 7 days after being dismissed, or 30 days after feedback is sent.

Each submission goes to `/api/feedback` on the site's own domain. The Worker checks it and
forwards it, with a shared secret, to a Google Apps Script that appends one row to a Google
Sheet. No name, email or IP address is stored. Setup, the sheet's columns, the prompting rules
and the limits of the spam protection are in [docs/feedback.md](feedback.md).

## Play counts

Starting a run and finishing one (with at least one answer) each send an anonymous event to
`/api/event`. The Worker checks it, adds the country, and writes it to a Workers Analytics
Engine dataset. An event carries the mode, deck, length, device type, the site that linked to
the visit, a bucket of how many sessions the browser had finished before, and the app version.
It has no ID of any kind and no IP address. Production builds only. The fields, example queries
and limits are in [docs/analytics.md](analytics.md).
