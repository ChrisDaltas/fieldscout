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

| 2026-12-23 | "what we want are the games like you have, Seahawks at Eagles, Bears at Bills, and then then we want like a players of the week. So the best fantasy player performances, we will then pull the highlights for those players. And so that would be like the top 5 running backs, the top 5 wide receivers, the top 5 quarterbacks. We're not really trying to target top plays though. So I see a section called best plays. That's not really what we're going for. Although that's cool, it just should be less prominent." | Players of the week leads; Best plays drops near the bottom |
| 2026-12-23 | "we're also not really trying to drive traffic back to YouTube. We're trying to keep people here." | Clips that play here fill the page (§2) |
| 2026-12-23 | "have like the plays from my team. And then also plays from like waiver wire targets. So like the top waiver wire ads of the week, you want a section of those players' highlights as well." | Your players; Waiver wire pickups |
| 2026-12-23 | "we also want to see the highlights on the player pages" | A Highlights section in the player view now; HL.6 keeps it |
| 2026-12-23 | "One thing we don't really want is this big thing at the top. We don't need a big top 15 plays of the week at the very top." | No hero |
| 2026-12-23 | "as the user hovers over videos, we'd ideally like them to start playing without the user having to click play" | Hover plays, muted |
| 2026-12-23 | "I'm also wondering if we can have like clips or reels as well … a 3 to, 10-second clip of something. Just having one row of that on the page so that someone can just like hit play and then they just like keep going one at a time." | Quick clips, and one viewer that rolls through any row |
| 2026-12-26 | "Swipes stay as they are, on top of the playing video." | The phone viewer is unchanged |
| 2026-12-29 | "one thing i'm noticing, the highlights are all reels and not highlight videos... we want to index on videos (or reels) that are literally highlight videos but i also want to separate reels from real videos." | §3a: a Videos side and a Reels side; only titles that say they are highlights lead |
| 2026-12-30 | Asked whether the page should open on Videos or Reels: "yes we should start with newest first, but lets say there is a rookie, we want college highlight videos." | Opens on Videos, as recommended to him. Player and team lists are newest first. Rookies get college highlight videos: §3b |

**Defaults in use because he has not answered (say so when reporting):** phone bar = Home · Highlights · Players · Profile (Community joins when it is on); "best plays" = the NFL's own top-plays videos first, then each player's clip ordered by his fantasy points that week (ESPN Standard); NFL clips are this season's only.

## 2. What plays inside FieldScout (measured 2026-12-22 and 2026-12-23)

About 780 real videos were loaded in YouTube's own player on `https://fieldscout.gg`:

| Source | Plays here |
|---|---|
| **Shorts** from 30 team channels | 296 of 296 (35 more did not load in time; none of those was refused) |
| **Shorts** from the NFL Network channel | 8 of 8 (same) |
| Shorts from the Seahawks and the 49ers | 0 of 23 |
| Longer team videos | 18 of 144 |
| The NFL channel, Shorts included | 0 of 24 |

The refusal is player error 150: "This video contains content from NFL, who has blocked it from display on this website or application." YouTube's `embeddable` flag and oEmbed say yes to every one of them, so they are useless here.

**The rule, exact on everything measured: a Short plays here unless it comes from the NFL channel, the Seahawks or the 49ers.** Nothing else is treated as playing here. It is a constant per channel (`shortsPlayHere` in `channels.ts`). If YouTube refuses one anyway, the card stays a still and the viewer moves on; nothing is reported or stored.

A clip that does not play here opens on YouTube and is only used where §3 says so. Never try to get around the block.

**YouTube's player rules we keep:** the player is at least 200 × 200 px; it plays by itself only when more than half of it is visible, and only one at a time; nothing is drawn over it; the YouTube mark in the player stays.

## 3. The page — `/app/highlights`, flag `highlights`

No hero. Top to bottom, from the latest finished NFL week unless noted:

| # | Row | Contents |
|---|---|---|
| 1 | **Players of the week** | Top 5 QBs, top 5 RBs, top 5 WRs by fantasy points (ESPN Standard), whether or not a clip exists. Each card: rank, name, team, points, and his clip |
| 2 | **Your players** | Signed in with a league team: everyone on your rosters across your leagues who has a clip that plays here, most points first; clips from the last two finished weeks. No league or no clips: the row is absent |
| 3 | **Waiver wire pickups** | The week's most-added players (Sleeper's public trending list, saved by the Tuesday run) with a clip that plays here from the last three weeks: name, team, "added by" count |
| 4 | **Quick clips** | One row, up to 25 clips that play here, best fantasy performances first. A **Play all** button |
| 5 | **One row per game** | "Seahawks at Eagles", by kickoff: clips that play here; the full game's highlights is the last card and opens YouTube |
| 6 | **Best plays** | The old row, less prominent |
| 7 | **Teams** · **New this week** | As before |

**Which clip a player shows:** this week's that plays here (best title rank, then newest); else his latest earlier one this season that plays here, with its week on the card; else this week's that opens YouTube, as a still with the YouTube arrow; else his photo with no play mark. (Your players looks back two weeks, Waiver wire pickups three.) The points are always this week's.

**A clip that plays here is a 9:16 card,** at least 200px wide. Desktop: resting on it for about a third of a second starts it, muted, with a mute button beside it; leaving stops it. One plays at a time. Clicking opens the viewer. Phone: tapping opens the viewer.

**The viewer:** the clip large with sound (muted if the browser insists, with a clear unmute), who it is, his points, a link to his highlights and his player view. When a clip ends the next one in that row starts. Next and previous by button, arrow keys, or a swipe on the phone; Escape or swipe down closes. It says where you are ("3 of 25").

**Search,** the player list (`?player=`) and the team list (`?team=`) stay: clips that play here first in one grid, then "More on YouTube".

**The player view** (desktop pop-up and phone profile) gets a Highlights section: the same cards for that player, and nothing at all when he has none.

**States:** loading = skeleton rows; error = rounded-rectangle notice with Retry (never an empty 200); nothing indexed = one line, "Highlights are added every Tuesday."

## 3a. Videos and Reels (2026-12-29; replaces §3 wherever they differ)

**Two sides, never mixed.** A **reel** is a YouTube Short (`isShort`); a **video** is anything longer. No row, grid or viewer holds both. A switch under the page title, **Videos | Reels**, opens on Videos. The address carries it (`?show=reels`), so Back, reload and a shared link keep the side. It uses the existing tab / segmented controls.

**A literal highlight video** is one whose title says so: highlights; best or top plays, catches, runs, throws; every touch, throw, catch, target, touchdown; a stat-line game ("2 Touchdown Game", "113-yard game"); a game-winning or final drive. One pure function, tested on real titles, decides it. Somebody talking after a game ("Khalil Shakir After Comeback Victory Versus Broncos") is not one and leaves the index's results; a lone play in a longer, sideways video ("CALEB TO KALIF!! THAT'S SIX.") is a play, not a highlight video.

| Side | Rows, top to bottom |
|---|---|
| **Videos** (16:9 cards) | Players of the week (the same top 5 QB, RB, WR; each with his own highlight video) · Your players · Waiver wire pickups · one row per game: the full game first, then that game's other highlight videos · Best plays · Teams · New this week |
| **Reels** (9:16 cards) | Players of the week · Your players · Waiver wire pickups · Quick clips with Play all · one row per game · Teams · New this week |

- Videos hold literal highlight videos only. Reels put literal highlights first, then clips that name a play, then a player's own reel whose title says nothing ("Jahmyr Gibbs are you kidding???": all 17 such in Week 15 were real plays from his game). A reel about nobody that names no play is left out of the rows.
- A player card shows this week's; else his latest earlier one this season, with its week on the card; else his photo. The two sides never borrow from each other. Your players and Waiver wire pickups list only players with something on that side.
- A video that YouTube lets play here would play here, at 16:9; one that doesn't opens YouTube, and its card says so with the arrow, as now. **What plays is still §2's rule: no longer video is treated as playing here.** Measured again on fieldscout.gg, 2026-12-29: 57 longer videos, 6 played. Three of those are the Cardinals' "Film Room", a studio show with titles like a highlight's, which the title rule now leaves out. The other three are real highlight videos (Panthers, Jets, Cardinals), all from Week 16 and one or two days old; every older one tried from the Panthers and the Jets was refused, so they may be refused later too.
- **The player and team lists, the player page's Highlights tab and the phone profile's** get the same two groups, in this order, with the headings **Videos** and **Reels**, each newest first. "More on YouTube" goes: the arrow on the card already says it.
- The empty side says so in one line and offers the other side.

## 3b. College highlight videos for rookies (2026-12-30)

Chris: "lets say there is a rookie, we want college highlight videos." A **rookie** is a player with `players.experience_years = 0`, asked when the page is read, so his college videos leave by themselves when his second season starts.

**What counts.** A longer video (never a Short) on an official channel whose title says it is a highlight video and names exactly him, published from August 15 of his last college season to July 31 of his rookie year. Never a fan channel, an interview, a podcast, a practice, or another sport.

**Where they come from** (`college-channels.ts`; every id opened and checked on 2026-12-30): the Big Ten, ACC, Big 12 and SEC channels; CBS Sports, NBC Sports, NBC Sports Boston, SNY, FOX, Bleacher Report; Notre Dame, Alabama, USC, Texas Tech, Baylor, Nebraska, Washington, SMU, BYU; and the 32 NFL teams' own uploads from April 20 to May 20, when they post their draft picks' college tape.

**Whose video it is.** His full name (a missing Jr./II/III is fine), and one sign that it is him and not a namesake: his college in the title; the word football; the NFL, the draft or his NFL team; a football-only channel; his own college's channel; his own NFL team's channel. A title that names another college and not his is refused, unless that college is the opponent ("vs. UCLA"). Real trap: "ONE HOUR of Jaden Bradley Highlights" on the Big 12 channel is a basketball player with a rookie's name. One rookie named = he is featured; two or more = each appears.

**What plays here** (measured on fieldscout.gg, 2026-12-30): college, conference and broadcaster videos, 109 of 109. NFL teams' college videos played for ATL, CHI, HOU, IND, JAX, LAR, NE, NYJ, TB, TEN and were refused for LAC, MIN, NO, NYG, SEA. So a college video plays here unless it is from an NFL team outside that list of ten; the rest open on YouTube.

**Stored** as `videos.college = true` with no season, week or game, no team link, and `type = 'player_highlights'`. Loaded once per draft class by hand (`npm run ingest:college`), not by the Tuesday uploads read. Tuesday's re-check keeps them fresh and drops the ones YouTube takes down. The Tuesday run and `--rematch` never change a stored college video.

**Where they show**
- **His own lists** (highlights list, player page tab, phone profile, pop-up): a group headed **College** between Videos and Reels, newest first, up to 24. It comes with the first page of the Videos side.
- **Cards on the Videos side** (Players of the week, Your players, Waiver wire pickups): this week's video, else his latest earlier one this season, else his college video, labelled **College** where an older clip shows its week. For the card a video about him alone beats one he shares, then one that plays here, then a season or career video over a single game, then the newest. Your players and Waiver wire pickups now also list a rookie who has only a college video.
- **Nowhere else:** not in game rows, Best plays, New this week, Teams, team lists, or anything on Reels.

## 4. Tasks

| ID | Task | Owns | Rigour | Status |
|---|---|---|---|---|
| HL.0 | This file, the flag, the shared types | `docs/specs/tasks-highlights.md`, `src/lib/highlights/types.ts`, `src/lib/feature-flags.ts` | ONE PASS | done |
| HL.1 | Migration 232 + pgTAP 180: tables, RLS, Tuesday ping, typegen | `supabase/**`, `src/types/database.ts` | FULL (permissions, production writes) | built |
| HL.2 | YouTube Data API client, the 33 channels, title classifier, player/game matcher | `src/lib/highlights/{youtube,channels,classify,match}*`, `src/lib/news/match.ts` | ONE PASS | built |
| HL.3 | Weekly ingest route + first-run script; read service + 2 API routes | `src/lib/highlights/{ingest,read}*`, `src/app/api/cron/ingest-highlights`, `src/app/api/highlights`, `scripts/ingest-highlights.ts` | FULL (production writes) | built |
| HL.4 | Hub, desktop + phone, nav, search and list views | `src/components/highlights/**`, `src/components/mobile/highlights/**`, `src/hooks/use-highlights.ts`, `src/app/app/(shell)/highlights/**`, nav files | ONE PASS | built |
| HL.5 | Preview on real clips, then Chris's look | — | — | done: live since 2026-12-26 (Chris: "Go live as built.") |
| HL.7a | **Redesign, data in:** NFL Network channel, `shortsPlayHere`, better names for Shorts, waiver adds (migration 232 amended: it has never left this branch) | `supabase/**`, `src/types/database.ts`, `src/lib/highlights/{channels,classify,match*,ingest*}`, `scripts/*highlights*` | FULL (production writes) | built |
| HL.7b | **Redesign, data out:** the new hub answer, `/api/highlights/mine`, lists | `src/lib/highlights/read*`, `src/app/api/highlights/**` | FULL for `mine` (one person's rosters) | built |
| HL.7c | **Redesign, desktop:** hover play, viewer, new rows, lists | `src/components/highlights/**`, `src/hooks/use-highlights.ts` | ONE PASS | built |
| HL.7d | **Redesign, phone + player view** | `src/components/mobile/highlights/**`, the player view's section on both layouts | ONE PASS | built |
| HL.8a | **Videos and Reels, data:** the literal-highlight rule, both sides in `/api/highlights` and `/mine`, lists grouped | `src/lib/highlights/**`, `src/app/api/highlights/**` | ONE PASS | built |
| HL.8b | **Videos and Reels, screens:** the switch, the rows, the lists, the player tabs, both layouts | `src/components/highlights/**`, `src/components/mobile/{highlights,player}/**`, `src/hooks/use-highlights.ts` | ONE PASS | built |
| HL.8 | Together | — | — | done: live since 2026-12-30 (Chris: "yes we should start with newest first") |
| HL.9a | **College, data:** migration 235 + pgTAP 181, the channels, the title rule, `npm run ingest:college`, the read service | `supabase/**`, `src/types/database.ts`, `src/lib/highlights/**`, `scripts/ingest-college.ts`, `package.json` | FULL (production writes) | built |
| HL.9b | **College, screens:** the College group and the card label, both layouts | `src/components/highlights/**`, `src/components/mobile/{highlights,player}/**`, `src/components/players/player-highlights-section.tsx`, `src/hooks/use-highlights.ts` | ONE PASS | built |
| HL.6 | Player detail page with tabs, incl. the highlight reel; open to signed-out visitors | [tasks-player-page.md](tasks-player-page.md) | — | done: live since 2026-12-29 (Chris, 2026-12-29: "go, start the player detail page") |

**HL.9 goes live in this order:** push migration 235 (it only adds), then merge, then load the videos.

**Older schema (merge deploys before the database push):** with migration 232 absent, the read routes answer a named 503 and the page shows its error notice; the ingest route answers a named 503 and writes nothing; every other page is untouched.

**Needs Chris:** a YouTube Data API key (`YOUTUBE_DATA_API_KEY` in Vercel and `.env.local`) before any live run. Without it the ingest answers a named 503 and makes no request.

## 5. Notes from the build

*(Builders add one short line each: what landed, anything that differs from this file, real follow-ups only.)*

- **HL.1** — migration 232 (four tables, public read, Tuesday 15:00Z ping), pgTAP 180, types. For HL.3: service_role bypasses the visibility rule, so a read that uses it must filter `removed_at`, `hidden_at` and the 28 days itself; changing a clip's featured player means removing the old link first; a clip that can't be re-checked must be deleted by day 30, because hiding it is not enough for YouTube's terms.
- **HL.2:** `readVideo()` (`match.ts`) is the one call the ingest needs; all 33 channel ids checked (Denver and Minnesota were fan accounts). 266 real titles: highlight-or-not precision 98.6%, featured player 98.0%; short team clips with only a surname or nickname get no featured player. The Data API does not mark Shorts: read `shortsPlaylistId()` to set `isShort`.
- **HL.4 (2026-12-22):** the hub, the two list views, search and nav on desktop and phone, tested against fixtures only (the read routes are HL.3). Player names on cards are links to that player's highlights too, not just the Best players row. Follow-up: the desktop player search (`player-search.tsx`, existing) shows "No players found" when its request fails.
- **HL.3a (2026-12-22):** the weekly ingest (`ingest.ts`), its route, the first-run script (`npm run ingest:highlights`) and a keyless local seed (`npm run seed:highlights`). An unchecked clip is deleted at 23 days, not 30: the next weekly run would find it at day 30 or later. The first run must be by hand; a whole season does not fit the route's 50 seconds. Follow-up: "All 19 of X's TDs" is a season or career look-back but gets that week's game.
- **HL.3b (2026-12-22):** the read service and its two routes, checked on real Week 15 clips. The CDN keeps an answer for an hour (at most 70 minutes after a clip is hidden); there is no server cache, so the ingest has nothing to clear. Follow-up: no sync stores NFL final scores (`nfl_games` holds 0–0), so game rows send no score.
- **First real YouTube run (2026-12-23):** a dry run of one week read 1,955 uploads from all 33 channels for 150 quota units (10,000 a day are free). The title rules were tightened on what it showed: the NFL's end-of-game cuts and its loose play titles are kept, gags are not, and a player's clip is ranked week, then play, then newest.
- **HL.7a (2026-12-23):** NFL Network's Shorts, names read from surnames, first names, nicknames and hashtags, in-game team clips kept, `--rematch`, and the week's waiver adds. In "Stroud to Marv touchdown" the scorer is featured and the passer only appears, so a quarterback's card should also use clips he appears in. Follow-up: titles that give only jersey numbers ("The 17 ➡️ 2 connection") name nobody.
- **HL.7a fixes (2026-12-23):** `--rematch` reads only the loaded season's clips again and counts the rest, because without their games and stat lines older clips would be lost. A dated next-game tag ("#INDvsTEN 12/20") no longer costs a clip its week.
- **HL.7b (2026-12-23):** the page answer, `/api/highlights/mine` (only the caller's own seats, from his session) and lists with what plays here first. 9 queries for the page, 7 plus the session check for `mine`, 6 or 3 for a list. Quick clips leaves out Shorts over a minute, because Chris asked for very short clips. A card's points are from its clip's week. `more` stops at 12.
- **HL.7c (2026-12-23):** the desktop page, hover play and the viewer, checked in Chrome on real clips over canned data (the new routes are HL.7b). For the phone: `useClipRoll`, `ClipViewerProvider`, `SoundButton` and `ClipThumb shape="tall"` carry no desktop assumptions; `hubRows`, `hubIsEmpty`, `heroHeading`, `heroMeta`, `useHighlightsHub` and `HighlightsHub` go once it is off them.
- **HL.7c fix (2026-12-23):** closing the viewer gives the focus back to its card without starting that clip; tabbing to a card still does. The phone viewer should use `returnFocus` too.
- **HL.7d (2026-12-23):** the phone page and viewer, a Highlights tab and section on the player views, and the first version removed. Phone cards are 138px, because nothing plays on them; a clip that opens YouTube stays a wide card. While a clip plays, touches pass through YouTube's player so a swipe works over it with nothing on top; paused, the player takes its own. The player views ask for his clips once, with their other reads, and show nothing if that read fails.
- **HL.7d fix (2026-12-23):** on narrow phones the viewer’s count sits beside the clip’s title, so Unmute has room, and the points are never cut off.
- **Together (2026-12-23):** the migration went from 229 to 232 and its test from 178 to 180, because 231 reached production first. A card's points are always the page's week now, and an older clip says its week (this replaces HL.7b's note). **Open, for Chris:** while a clip plays, touches and clicks pass through YouTube's player (phone viewer, desktop hover). YouTube's rules don't mention it, but they do say not to change the player or disable its links.
- **HL.8a, HL.8b (2026-12-29):** both sides on every surface, checked in the browser on real Week 15 clips, desktop and phone. `/api/highlights/clips` now needs `side`, so a page left open across the deploy shows its error notice in lists until a reload. Follow-ups: a few titles still sort wrong (an analyst's segment, "FULL Fourth Quarter Comeback"); reels of somebody talking stay in the lists; the pop-up's clips have no "Highlights" heading.
- **HL.9a (2026-12-30):** migration 235, 20 college channels, the title rule and the yearly run (`npm run ingest:college`, `--dry-run` first), and college videos in the read service. A rookie is also found by the other form of his first name (Nick for Nicholas). Loaded into a local database from YouTube's real lists: 404 videos for 103 of 153 rookies. A page read adds no query.
- **HL.9a, for later:** a video of a rookie and a teammate who is not one (“Duke RBs Nate Sheppard & Anderson Castle”) counts as about the rookie alone. Uploads are listed back from today, so the run reads up to 400 pages of a channel, YouTube's own limit, not the 200 planned. Next spring the Tuesday run may store an NFL team's college tape as an ordinary clip before the yearly run reaches it; that clip is then left as it is.
- **HL.9b (2026-12-30):** the College group and label on every surface, desktop and phone. Checked in the browser on the real videos: the list, the player page, playing and seeking on both layouts, the phone in light and dark. In the viewer a longer video now has YouTube's own seek bar, on the phone while it is paused. Longer videos don't play on hover: their cards are under YouTube's 200px height.
