# Play counts

Cloudflare Web Analytics counts page loads. It can't tell whether a visitor played. Play
counts fill that gap with two anonymous events per game, so it's possible to answer questions
like "do phone visitors from Instagram finish a session?" and "does Reddit bring players who
come back?".

```
browser ──POST /api/event──▶ Worker (worker/events.ts) ──writeDataPoint──▶ Analytics Engine dataset "neurotype_plays"
         same origin, JSON         checks, per-IP limit,
                                   adds the country
```

## When an event is sent

| event | when | answered |
| --- | --- | --- |
| `start` | The first keystroke of a run, once per run. Pausing and resuming doesn't count again. | 0 |
| `finish` | A run reaches its results with at least one question answered (correct, skipped or missed). That's the same rule the feedback form uses to count a session. | 1–500 |

A daily attempt that ends early (reload, deck switch) sends a `start` but no `finish`. A
review of mistakes counts as its own run, under the mode `review`.

Events go out only from production builds. `npm run dev` sends nothing. A failed send is
ignored and never affects the game.

## What's in an event

| column | field | values |
| --- | --- | --- |
| blob1 | type | `start`, `finish` |
| blob2 | mode | `practice`, `recall`, `rush`, `daily`, `review`, `damage` |
| blob3 | deck | `lobes`, `gyri`, `sulci`, `deep`, `tracts`, or `mixed` for damage mode |
| blob4 | length | `time60`, `count10` (Rush and the daily always `time60`) |
| blob5 | device | `mobile`, `tablet`, `desktop`, from pointer type and screen size, as in feedback |
| blob6 | source | `instagram`, `facebook`, `tiktok`, `youtube`, `reddit`, `hackernews`, `producthunt`, `google`, `search` (other search engines), `direct`, `other` |
| blob7 | played | sessions this browser had finished before this one: `0`, `1`, `2-4`, `5-9`, `10+`, or `unknown` when storage is blocked |
| blob8 | country | Cloudflare's two-letter country code, added by the Worker, or `unknown` |
| blob9 | version | the app version, e.g. `1.0.0+a36c9f3` |
| double1 | | always 1 (one event) |
| double2 | answered | questions answered; 0 on `start` |
| index1 | | the event type |

There is no ID of any kind: no user ID, no session ID, no IP address, no user agent, no URL.
The Worker uses the connection's IP only as the rate-limit key, which Cloudflare keeps for
about a minute. `played` comes from the counter the feedback form already keeps in
localStorage (`neurotype:feedback:v1`), reduced to a bucket. The settings panel lists every
field.

**Source.**

- A `utm_source` tag on the link wins when it names one of the sources, e.g.
  `https://playneurotype.com/?utm_source=reddit`. Short forms work too: `ig`, `fb`, `tt`, `yt`,
  `hn` and `ph`.
- Otherwise the source comes from the referrer's site.
- In-app browsers (Instagram, TikTok) often send no referrer, so some social visits show up as
  `direct`. Tagging the link in the bio, in ManyChat's DM and in posts fixes that.
- The source is kept for the tab (sessionStorage), so a reload doesn't turn it into `direct`.
- Daily share links never carry the tag, because they are built without the query string.

## Reading the numbers

Data is kept for three months. Query it with the
[Analytics Engine SQL API](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/):
POST the SQL to `https://api.cloudflare.com/client/v4/accounts/<account id>/analytics_engine/sql`
with an API token that has **Account → Account Analytics → Read**. Or ask Claude, which can run
these through the Cloudflare connector. `SUM(_sample_interval)` counts events correctly even
if Analytics Engine starts sampling at high volume.

Starts and finishes by device, last 7 days:

```sql
SELECT blob1 AS event, blob5 AS device, SUM(_sample_interval) AS events
FROM neurotype_plays
WHERE timestamp > NOW() - INTERVAL '7' DAY
GROUP BY event, device
ORDER BY device, event
```

Which sources bring players who finish:

```sql
SELECT blob6 AS source, blob1 AS event, SUM(_sample_interval) AS events
FROM neurotype_plays
WHERE timestamp > NOW() - INTERVAL '7' DAY
GROUP BY source, event
ORDER BY source, event
```

Returning players (finishes by how many sessions came before):

```sql
SELECT blob7 AS played_before, SUM(_sample_interval) AS finishes
FROM neurotype_plays
WHERE blob1 = 'finish' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY played_before
ORDER BY played_before
```

Finishes per day by country:

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, blob8 AS country, SUM(_sample_interval) AS finishes
FROM neurotype_plays
WHERE blob1 = 'finish' AND timestamp > NOW() - INTERVAL '14' DAY
GROUP BY day, country
ORDER BY day, finishes DESC
```

## Limits

- **The counts are a floor.** Some privacy extensions block analytics-looking requests. A
  `finish` sent as the tab closes can occasionally be lost.
- **They can be faked.** Anyone can post well-formed events with a script. The origin check
  stops other websites' pages, and the rate limit (about 30 events per minute per IP, counted
  separately in each Cloudflare location) slows a single machine, but rotating IPs gets round
  it. Treat sudden jumps with suspicion and compare them with the page loads in Web Analytics.
- **Plan quotas.** Workers Free includes 100,000 Analytics Engine data points a day and 100,000
  Worker requests a day for the whole account. Each game uses two of each. Static pages don't
  count. At today's traffic this is far below both limits.
- **Local development.** `wrangler dev` accepts events and answers 204 but throws the data
  points away, as Analytics Engine does locally.

## Setup

- **Turn on Analytics Engine once per Cloudflare account:** dashboard → Workers → Analytics
  Engine. Until then, `npm run deploy` fails with "You need to enable Analytics Engine" (code
  10089), and the live site keeps running the previous version.
- **Nothing else to create by hand.** `wrangler.jsonc` declares the `PLAY_EVENTS` binding
  (dataset `neurotype_plays`) and the `EVENT_RATE_LIMITER` (namespace `1002`, which must be
  unused in the account). The dataset appears on the first write after `npm run deploy`.
- **New events take a few minutes to show up in queries.**

To check a deploy by hand, send an event with the version `deploy-check`, then leave it out of
real numbers with `AND blob9 != 'deploy-check'`:

```bash
curl -i -X POST https://playneurotype.com/api/event -H 'content-type: application/json' -H 'origin: https://playneurotype.com' -d '{"type":"start","mode":"practice","deck":"lobes","length":"time60","device":"desktop","source":"direct","played":"0","answered":0,"version":"deploy-check"}'
```
