# Highlights — build tasks

Chris, 2026-12-22, in chat: "start building the highlights". This file is the task text **and** the progress record for the Highlights build. It is its own track: `ACTIVE-BUILD.md` still points at M7 and `/build-next` does not pick tasks from here.

**Order of authority:** Chris's rulings in §1, then this file, then the PRD `spec-highlights-watch.md`. Work lands on the branch `feat/highlights`; nothing reaches `main` until Chris has seen the preview.

## 1. What Chris ruled

| Date | Ruling (his words) | What it means here |
|---|---|---|
| 2026-11-13 | "there is no reason to check for highlights hourly. i would check once on Tuesday" | One run a week, Tuesday. The feature and its tab are called **Highlights** |
| 2026-11-14 | Vercel is woken only during games, plus one daily check | The Tuesday ping is one wake, one pass, no loop |
| 2026-11-17 | "the idea is to have like a YouTube homepage style view, like at the top, it's like the best plays from last week. And then you get like, oh, here's the best players. And you click on them, and then you can see all the highlights for that player. … highlights from the Broncos game, the Bengals game … Just like different ways of looking at highlight views. But then the user can go search for a specific player and see all the videos of highlights associated with them. Just like how YouTube works." | The hub (§3) |
| 2026-11-17 | "every player should have their own player detail page with all the stuff in it. So their career stats, their weekly stats, all their stats, their player profile, how they rank, but then also their games, and then another tab for their highlight reel." | HL.6 |
| 2026-12-22 | On desktop, a player click still opens the small card first, with Expand going to the player page: "yes." | HL.6 |
| 2026-12-22 | Player pages are visible to signed-out visitors: "yes visible." | HL.6 |

**Defaults in use because he has not answered (say so when reporting):** phone bar = Home · Highlights · Players · Profile (Community joins when it is on); "best plays" = the NFL's own top-plays videos first, then each player's clip ordered by his fantasy points that week (ESPN Standard); no college videos yet; this season only on day one.

## 2. NFL game footage does not play inside other sites (measured 2026-12-22)

139 recent videos were loaded in YouTube's own player on `https://fieldscout.gg`, control video included:

- **NFL channel: blocked** (7 of 7 tried: top plays, every touchdown, game highlights, single plays, a Short), player error 150. YouTube's text: "This video contains content from NFL, who has blocked it from display on this website or application."
- **Team channels:** full-game and player-highlight videos were blocked for nearly every team tried. What plays is mostly mic'd-up clips, press conferences and shows.
- **YouTube's oEmbed lookup answers 200 for the blocked videos,** so a lookup cannot tell them apart. Only playback does.

**So a clip opens on YouTube** (new tab on desktop, the YouTube app or a tab on the phone). There is no in-app player, reel queue, autoplay hero or "report unplayable" route. This replaces the PRD's "Playback" section and its "people never leave the app" line. Never try to get around the block (proxying, re-hosting, spoofing the referrer).

## 3. The hub — `/app/highlights`, flag `highlights`

Top to bottom, all from the latest finished NFL week unless noted:

| Row | Contents |
|---|---|
| Hero | "Best plays from Week N": the NFL channel's top-plays video of that week, else the first Best plays clip. Large thumbnail, title, play mark |
| Best plays | Remaining `top_plays` videos, then `player_highlights` clips by the featured player's points that week; one clip per player; no Shorts |
| Best players | Players with at least one clip, by points that week: headshot, name, team, points, clip count. Tap → that player's highlights |
| One row per game | "Patriots at Chiefs", by kickoff: the game's `game_highlights` first, then its other clips |
| Top QBs / RBs / WRs / TEs | The Best plays rule, one position each |
| Teams | 32 logos → that team's clips, newest first |
| New this week | Every clip, newest first |

Rows with fewer than 3 clips are hidden (the hero, Teams and Best players rows are not subject to it). **Search** at the top is the app's existing player search; picking a player shows every clip of his, featured first, then newest first. `?player=<id>` and `?team=<abbr>` are the two list views, so back and sharing work. On every other `/app` page `?player=` opens the full player window; `PlayerModalUrlSync` leaves it alone here.

**Card:** 16:9 thumbnail, duration chip, play mark white or black (never red), two-line title, meta line (player · team · Wk N), points when it is a player clip, source name, and a small "opens YouTube" icon.

**States:** loading = skeleton rows; error = rounded-rectangle notice with Retry (never an empty 200); nothing indexed = one line, "Highlights are added every Tuesday."

## 4. Tasks

| ID | Task | Owns | Rigour | Status |
|---|---|---|---|---|
| HL.0 | This file, the flag, the shared types | `docs/specs/tasks-highlights.md`, `src/lib/highlights/types.ts`, `src/lib/feature-flags.ts` | ONE PASS | done |
| HL.1 | Migration 229 + pgTAP 178: tables, RLS, Tuesday ping, typegen | `supabase/**`, `src/types/database.ts` | FULL (permissions, production writes) | built |
| HL.2 | YouTube Data API client, the 33 channels, title classifier, player/game matcher | `src/lib/highlights/{youtube,channels,classify,match}*`, `src/lib/news/match.ts` | ONE PASS | built |
| HL.3 | Weekly ingest route + first-run script; read service + 2 API routes | `src/lib/highlights/{ingest,read}*`, `src/app/api/cron/ingest-highlights`, `src/app/api/highlights`, `scripts/ingest-highlights.ts` | FULL (production writes) | built |
| HL.4 | Hub, desktop + phone, nav, search and list views | `src/components/highlights/**`, `src/components/mobile/highlights/**`, `src/hooks/use-highlights.ts`, `src/app/app/(shell)/highlights/**`, nav files | ONE PASS | built |
| HL.5 | Preview on real clips, then Chris's look | — | — | on the local preview with real clips; waits for Chris |
| HL.6 | Player detail page with tabs, incl. the highlight reel; open to signed-out visitors | separate breakdown after HL.5 | — | — |

**Older schema (merge deploys before the database push):** with migration 229 absent, the read routes answer a named 503 and the page shows its error notice; the ingest route answers a named 503 and writes nothing; every other page is untouched.

**Needs Chris:** a YouTube Data API key (`YOUTUBE_DATA_API_KEY` in Vercel and `.env.local`) before any live run. Without it the ingest answers a named 503 and makes no request.

## 5. Notes from the build

*(Builders add one short line each: what landed, anything that differs from this file, real follow-ups only.)*

- **HL.1** — migration 229 (four tables, public read, Tuesday 15:00Z ping), pgTAP 178, types. For HL.3: service_role bypasses the visibility rule, so a read that uses it must filter `removed_at`, `hidden_at` and the 28 days itself; changing a clip's featured player means removing the old link first; a clip that can't be re-checked must be deleted by day 30, because hiding it is not enough for YouTube's terms.
- **HL.2:** `readVideo()` (`match.ts`) is the one call the ingest needs; all 33 channel ids checked (Denver and Minnesota were fan accounts). 266 real titles: highlight-or-not precision 98.6%, featured player 98.0%; short team clips with only a surname or nickname get no featured player. The Data API does not mark Shorts: read `shortsPlaylistId()` to set `isShort`.
- **HL.4 (2026-12-22):** the hub, the two list views, search and nav on desktop and phone, tested against fixtures only (the read routes are HL.3). Player names on cards are links to that player's highlights too, not just the Best players row. Follow-up: the desktop player search (`player-search.tsx`, existing) shows "No players found" when its request fails.
- **HL.3a (2026-12-22):** the weekly ingest (`ingest.ts`), its route, the first-run script (`npm run ingest:highlights`) and a keyless local seed (`npm run seed:highlights`). An unchecked clip is deleted at 23 days, not 30: the next weekly run would find it at day 30 or later. The first run must be by hand; a whole season does not fit the route's 50 seconds. Follow-up: "All 19 of X's TDs" is a season or career look-back but gets that week's game.
- **HL.3b (2026-12-22):** the read service and its two routes, checked on real Week 15 clips. The CDN keeps an answer for an hour (at most 70 minutes after a clip is hidden); there is no server cache, so the ingest has nothing to clear. Follow-up: no sync stores NFL final scores (`nfl_games` holds 0–0), so game rows send no score.
- **First real YouTube run (2026-12-23):** a dry run of one week read 1,955 uploads from all 33 channels for 150 quota units (10,000 a day are free). The title rules were tightened on what it showed: the NFL's end-of-game cuts and its loose play titles are kept, gags are not, and a player's clip is ranked week, then play, then newest.
