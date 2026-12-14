# Feedback

Players say whether Neurotype is helping them learn: how much, where they noticed it, and
whether a real anatomy test score changed. An anonymous summary of what the game measured
goes with it, so what people say can be compared with what the game saw. Each submission
becomes one row in a Google Sheet that only you can see.

```
browser ──POST /api/feedback──▶ Worker (worker/feedback.ts) ──POST {secret, record}──▶ Apps Script web app ──▶ Sheet "Improvement"
         same origin, JSON            checks, per-IP limit                               lock, dedupe, append
```

- The browser only ever talks to `/api/feedback` on the site's own domain. The Apps Script URL
  and the shared secret live in Worker secrets and never reach the page.
- The Worker runs only for `/api/*` (`run_worker_first` in `wrangler.jsonc`). Every other
  request is served straight from the static assets, as before.
- The Apps Script is bound to the spreadsheet (`@OnlyCurrentDoc`), so it can touch that one
  file and nothing else in your Drive.

## What a row contains

The current form writes to the **Improvement** sheet:

| Column | Example | Notes |
| --- | --- | --- |
| Timestamp (UTC) | `2026-12-20T10:42:05Z` | Set by Apps Script, not the browser |
| Feedback ID | `7c0e…` (UUID v4) | Made in the browser; also the idempotency key |
| Helped (1-5) | `4 · a lot` | "How much has neurotype helped you learn neuroanatomy?", required |
| Noticed | `I name structures faster, class tests, vivas or spotters` | Where they noticed a difference; blank if none picked |
| Test Score Change | `went up a little` | Since they started: up a lot, up a little, about the same, down, no test yet, not sure; blank if skipped |
| Study Stage | `MBBS 1st year` | Blank if skipped |
| Written Feedback | | "What helped most, or what would help you learn more?" Up to 1,000 characters |
| Days Since Start | `12` | Days since this browser first finished a session (or the oldest session still on record) |
| Regions Learned | `18` | Regions at the learned or mastered stage of spaced review |
| Regions Mastered | `3` | Regions past the 14- and 28-day review gaps |
| First-Try Early (%) | `52` | First-try accuracy over the first 40 graded answers ever; blank under 20 |
| First-Try Recent (%) | `81` | Over the latest 40; blank until there are 80, so the two windows don't overlap |
| Answers Counted | `240` | Graded answers in recall, rush and reviews |
| Game Mode … App Version | | As below |

Read early vs recent accuracy with care: players move on to harder decks, so a flat or falling
number can still mean learning. It is the same browser's own trend, not a controlled test.

The earlier general form (rating, purpose, what to improve) still writes to the **Feedback**
sheet when a page loaded before the change sends it:

| Column | Example | Notes |
| --- | --- | --- |
| Timestamp (UTC) | `2026-11-13T10:42:05Z` | Set by Apps Script, not the browser |
| Feedback ID | `7c0e…` (UUID v4) | Made in the browser; also the idempotency key |
| Rating | `4` | 1–5, required |
| Primary Purpose | `Medical school` | Blank if skipped |
| Improvement Categories | `Difficulty, More content` | Blank if none picked |
| Written Feedback | | Up to 1,000 characters |
| Game Mode | `rush` | `practice`, `recall`, `rush`, `daily` or `review`: the mode of the session just finished, or the one selected when sent from the footer |
| Session Number | `3` | Completed sessions in this browser |
| Device Type | `mobile` | `mobile`, `tablet` or `desktop`, from pointer type and screen size |
| Submission Source | `automatic modal` | Or `manual` |
| App Version | `1.0.0+a1b2c3d` | `package.json` version plus the git commit of the build |

Nothing else is collected: no name, email, IP address or user agent. The Worker uses the
connection's IP only as a rate-limit key, held by Cloudflare for about a minute; it is never
written to the sheet or to logs. Every column is stored as plain text, and any value that starts
with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading apostrophe, so nothing a player
types can run as a spreadsheet formula.

## Setup

You need the Google account that should own the sheet and the Cloudflare account that serves
playneurotype.com. Nothing here goes in the repository: the URL and secret only go into Apps
Script's settings and Cloudflare's secret store.

### 1. Make a shared secret

Generate a long random value on your own machine:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Keep it somewhere private for the next steps. It goes in exactly two places: the Apps Script's
script properties and the Worker's `FEEDBACK_SECRET` secret.

### 2. Create the sheet and the script

1. Create a new Google Sheet (any name, e.g. *Neurotype feedback*).
2. **Extensions → Apps Script.** This makes a script bound to the sheet.
3. Replace the contents of `Code.gs` with [`apps-script/Code.gs`](../apps-script/Code.gs).
4. **Project Settings** (gear icon) → tick **Show "appsscript.json" manifest file in editor**.
   Back in the editor, replace `appsscript.json` with
   [`apps-script/appsscript.json`](../apps-script/appsscript.json). Save.
5. **Project Settings → Script properties → Add script property**: name `FEEDBACK_SECRET`,
   value the secret from step 1. Save.
6. In the editor, pick `setup` in the function menu and click **Run**. Google asks you to
   authorize the script. It requests access to *this spreadsheet only*. Because the script is
   yours and unpublished, Google shows "Google hasn't verified this app"; choose **Advanced →
   Go to … (unsafe)** to continue. `setup` creates the **Feedback** tab with the header row.

### 3. Deploy it as a web app

1. **Deploy → New deployment**, gear icon → **Web app**.
2. **Execute as: Me**. **Who has access: Anyone**. ("Anyone with a Google account" won't
   work: the Worker doesn't sign in to Google.)
3. **Deploy**, then copy the **Web app URL**. It looks like
   `https://script.google.com/macros/s/<long id>/exec`.

Treat that URL as private. Requests to it without the secret are refused, but they still count
against your Apps Script quotas.

**Changing the script later:** edit `Code.gs`, then **Deploy → Manage deployments → ✎ Edit →
Version: New version → Deploy**. That keeps the same URL. A *New deployment* gets a new URL,
which you would then have to set in the Worker again.

### 4. Configure and deploy the Worker

1. In `wrangler.jsonc`, check two settings:
   - `ratelimits[0].namespace_id` (`"1001"`) must not be used by another rate limiter in this
     Cloudflare account. Rate limiters that share an id share counters. Change it to any other
     positive integer if it's taken.
   - `vars.FEEDBACK_ALLOWED_ORIGINS` lists the addresses the site is served from. It already
     has playneurotype.com, www and the workers.dev address. Add any new domain here.
2. Deploy the code:

   ```bash
   npm run deploy
   ```

   Until the two secrets below are set, sending feedback shows "Feedback couldn't be saved
   just now", and the game itself works as before.

3. Set the secrets. Each command asks for the value, so it never lands in your shell history.
   Each one also publishes a new version of the Worker straight away.

   ```bash
   npx -y wrangler@4.158.0 secret put FEEDBACK_ENDPOINT
   ```

   ```bash
   npx -y wrangler@4.158.0 secret put FEEDBACK_SECRET
   ```

   `FEEDBACK_ENDPOINT` is the web app URL from step 3. `FEEDBACK_SECRET` is the value from
   step 1.

4. Open https://playneurotype.com/, click **feedback** in the footer, give a rating and send.
   A row should appear in the sheet within a few seconds.

If it fails, `npx -y wrangler@4.158.0 tail` shows the Worker's log while you retry. The log has
fixed messages only, for example `feedback: upstream sent non-JSON (HTTP 200)`, which means the
web app's access isn't set to **Anyone** or the URL is wrong. Apps Script's own log is under
**Executions** in the script editor.

## Upgrading an existing setup to the improvement form

The site and the script both accept the old and the new form, but the old script rejects the new
one. Update the script **before** deploying the site:

1. Open the sheet → **Extensions → Apps Script**, replace `Code.gs` with the new
   [`apps-script/Code.gs`](../apps-script/Code.gs) and save.
2. Run `setup` once from the function menu. It creates the **Improvement** sheet with its header
   row; the **Feedback** sheet and its rows stay as they are.
3. **Deploy → Manage deployments → ✎ Edit → Version: New version → Deploy** (same URL, so the
   Worker needs no change).
4. Then deploy the site (`npm run deploy`).

If the site goes first, new submissions fail with "Feedback couldn’t be saved just now" until
the script is updated. Nothing is lost on the player's side: the form keeps their answers.

## When the prompt appears

Rules live in [`src/feedback/prompt.ts`](../src/feedback/prompt.ts) (`PROMPT_RULES`), and the
React side in [`src/feedback/useFeedbackPrompt.ts`](../src/feedback/useFeedbackPrompt.ts).

- A session counts when it reaches the results screen with at least one answered question.
  Each finished session is counted once, however many times React renders or calls back.
- Never during play. The form asks whether the game is helping, which takes time to judge: it
  can first appear on the results of the **6th** completed session, and only once a **week**
  has passed since the first one, 1.2 seconds after the results show.
- At most once per browser session (tab lifetime), and at most once every 7 days.
- Closed without sending (Esc, **not now**, a click outside an empty form): no prompt for
  7 days. Sent: none for 30 days, so a player can say again a month later whether it is
  still helping. Sending from the footer counts too.
- The **feedback** link in the footer, and the **feedback** row in settings, are always there
  and ignore these rules.
- If localStorage is blocked (some private modes), the prompt never appears. The manual link
  still works.

State is in localStorage under `neurotype:feedback:v1`
(`{sessions, firstAt, lastPromptAt, lastDismissAt, lastSubmitAt}`; browsers from before `firstAt`
existed start their week at their next session) and in sessionStorage under
`neurotype:feedback:prompted`. Resetting progress in settings doesn't touch either.

## Reliability

- **One submission per click.** The send button locks while a request is in flight, and a
  second click or Enter does nothing.
- **Success means saved.** The thank-you appears only after the Worker relays Apps Script's
  confirmation that the row is written (or already exists).
- **Failures keep the answers.** Every error leaves the form as it was with a **try again**
  button. Requests give up after 25 seconds.
- **Retries never double up.** The Feedback ID doubles as an idempotency key: the same answers
  keep the same ID across retries, and Apps Script, holding a script lock, checks the ID column
  before appending. So if the row was written but the reply was lost, the retry is answered
  "already saved" and no second row appears. Changing an answer before retrying makes a new ID.

## Abuse protection, and its limits

A public Google Apps Script web app has no built-in per-user rate limiting. It can't see the
caller's IP or read request headers. The per-user limit therefore lives in the Worker, and Apps
Script only adds a global backstop.

| Layer | What it does | What it doesn't do |
| --- | --- | --- |
| Origin check (Worker) | Refuses requests sent by other websites' pages | Stop scripts, which can send any `Origin` |
| Rate limit (Worker) | About 5 submissions per minute per IP | Strict counting: it's approximate and kept separately in each Cloudflare location. People behind one IP (a campus, a carrier) share it, and rotating IPs get round it |
| Size and schema checks (Worker and Apps Script) | 8 KB body, known fields only, comment ≤ 1,000 characters, values from fixed lists | |
| Honeypot field and minimum fill time (1 second) | Silently drop naive bots: they get "thanks" and nothing is written | Stop a bot written for this form |
| Shared secret | Apps Script refuses anything that didn't come through the Worker | |
| Global cap (Apps Script) | At most 30 rows per minute from everyone together | Tell spam from a real burst of players |
| Duplicate text (Apps Script) | The same written comment (10+ characters) is stored once per 10 minutes | |

If spam shows up anyway, the next steps are Cloudflare Turnstile (an invisible challenge the
Worker verifies before forwarding) or a Durable Object for exact counting.

Other limits worth knowing:

- Apps Script has daily quotas and a cap on simultaneous executions per account
  ([quotas](https://developers.google.com/apps-script/guides/services/quotas)). Feedback volume
  is far below them, but a determined flood that got past the Worker could use them up.
- A spreadsheet holds 10 million cells, about 900,000 rows at 11 columns.
- Apps Script answers every request with HTTP 200 after a redirect, so the outcome is in the
  JSON body. The Worker turns it into proper status codes for the browser.
- Apps Script errors reach the browser only as "unavailable": no stack traces or sheet
  contents. The script never returns sheet data.

## Local testing

`npm run dev` (Vite) has no `/api`, so sending feedback there shows the "couldn't be saved"
error, as intended. To try the whole path, run the Worker locally against a stand-in for
Apps Script. The stand-in runs the real `Code.gs` against an in-memory sheet.

```bash
cp .dev.vars.example .dev.vars
```

```bash
node scripts/mock-feedback-backend.mjs
```

```bash
npm run build && npx -y wrangler@4.158.0 dev --port 8787
```

Open http://127.0.0.1:8787/. The stand-in has two extra routes:

- `http://127.0.0.1:8788/__rows` lists the rows written so far.
- `http://127.0.0.1:8788/__mode?set=fail` makes it fail. The other modes are `html` (a sign-in
  page), `slow` (30 seconds), `write-then-fail` (writes the row, then drops the reply) and
  `ok`.

To see the automatic prompt without playing three sessions, run this in the browser console,
reload, and finish one session:

```js
localStorage.setItem('neurotype:feedback:v1', JSON.stringify({ sessions: 2 }));
sessionStorage.removeItem('neurotype:feedback:prompted');
```

Unit tests cover the rules, validation, the Worker handler and `Code.gs` itself (run in Node
with fake Google services, `apps-script/fake-google.mjs`): `npm test`.
