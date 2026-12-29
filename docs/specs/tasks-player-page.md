# Player detail page (HL.6): build breakdown

Branch `feat/player-page` (from `main` @ 490bc8d). No migration. No new flag: the
page replaces a redirect, and the Highlights tab keeps its own switch.

## 1. What Chris asked for (verbatim)

| Date | Words | Meaning here |
|---|---|---|
| 2026-11-17 | "every player should have their own player detail page with all the stuff in it. So their career stats, their weekly stats, all their stats, their player profile, how they rank, but then also their games, and then another tab for their highlight reel." | The tabs in §4 |
| 2026-12-22 | On desktop, a player click still opens the small card first, with Expand going to the player page: "4. yes." | §3 Expand |
| 2026-12-22 | Player pages visible to signed-out visitors: "5. yes visible." | §3 public address |
| 2026-12-23 | "we also want to see the highlights on the player pages" / "we're also not really trying to drive traffic back to YouTube. We're trying to keep people here." | Highlights tab plays here first |
| 2026-10-05 | "any instance where a player name exists it should be a clickable element that opens the modal path mini to full." | Clicks are unchanged; "full" is now the page |
| 2026-10-15 | On the phone a player tap opens the full profile straight away | Unchanged |
| 2026-12-29 | "go, start the player detail page" | The go |

## 2. What the design draws

`FieldScout Next v7.dc.html` has a player page (`isPlayerPage`): an 833px column,
a quiet Back button, a 65px headshot beside a 26px name with position chip, team
and status, actions at the right, a segmented control (Overview · Game log ·
News), then:

- **Overview:** stat tiles (grey, 14px radius, 10px label over a 19px value) and
  "Upcoming", four rows of week · opponent · kickoff · rank against his position.
- **Game log:** week · opponent · two stats · points.
- **News:** source and time, headline.

It has no career stats, ranks, profile facts or highlights. Those tabs extend its
language. Left out because nothing backs them: Rostered %, Started %, Scout AI's
written take (the app never writes advice of its own, D486), W/L beside a game
(no final scores are stored).

## 3. Addresses

| Address | Who sees it | What it is |
|---|---|---|
| `/app/players/<id>` | signed in | The page inside the app. `?league=<id>` keeps a league's view; `?tab=<key>` opens a tab. |
| `/players/<id>` | signed out, search engines | The same page in the guest shell, server-rendered, with its own title and description. |

- **Middleware**, same pattern and cookie handling as `/app/u/…` and
  `/trade-calculator`: signed out on `/app/players/<id>` → `/players/<id>`;
  signed in on `/players/<id>` → `/app/players/<id>`. `?tab=` survives both ways;
  every other parameter is dropped going public. Exactly one path segment:
  `/app/players` (the table) still asks for sign-in.
- **Unknown player** → a real 404 on both. **A failed read is not a 404**: it
  throws, so a cached page keeps its last good copy.
- **Links.** `playerPageHref(id, leagueId?)` → `/app/players/<id>[?league=]` for
  links inside the app. `playerShareHref(id)` → `/players/<id>` for Copy link.
- **Old links** (`/app?player=<id>`) keep opening the pop-up.
- **Expand on the mini card** (and More → "Open player page") goes to the page
  and closes the card. The league the card was opened in rides along as
  `?league=`; "Remove from list" must not be lost, so the list the card was opened
  from is handed to the page through a small store (a reload forgets it).
  **Exception: in a draft room Expand keeps the pop-up**, so nobody leaves a draft.
- **Sitemap** lists the public address of every player on an NFL team. That is
  more than 1000 rows: page through it (`pageAll`).

## 4. The page

One component, `PlayerPage`, for both addresses; it reuses the pop-up's pieces and
does not fork them. Tabs, in order; the open one is in the address (`?tab=`), and
switching tabs replaces the entry so Back leaves the page:

| Tab | Holds |
|---|---|
| **Overview** `overview` | Five tiles (position rank, overall, average, total, this week's projection), this week, key stats, Upcoming (next four, byes included), and his **profile**: age, height, weight, college, drafted, experience, number, bye, 40 time, and a status the header has no chip for. |
| **Stats** `stats` | **Career** table, one row per season on file with games, points, average, position rank and his position's box stats; then **Season totals**, a card each for this season, projected and last season, opening on his NFL stats. A card with nothing in it is left out. Says "Stats go back to 2022" for a player who entered the league earlier. |
| **Game log** `log` | **His games**, a season at a time: week, opponent with its rank against his position, kickoff for a game to come, projection, points, and the weekly box line. |
| **Ranks** `ranks` | **How he ranks**: position and overall rank by points this season under each scoring, the same for past seasons under the chosen scoring, and draft value (ADP, auction, schedule). |
| **Highlights** `highlights` | Every clip, those that play here first. Only when he has some and the Highlights switch is on. |
| **News** `news` | Signed in only (the news tables are). |

- The scoring picker sits with the tabs, except on Highlights and News, where it
  changes nothing.
- This season's points include the week being played; games and average wait for it
  to finish. When it has added points, one line under the career and ranks tables
  says so.
- A season card counts the games he appeared in, as the career table does, not his
  empty lines.
- Four clips fit across the column, each at least 200px (YouTube's smallest player);
  on a touch phone, where a card never plays, two.
- The clip viewers' code loads when a view with his clips opens, not with the page.
- The player's name is the page's one `h1`.
- Must work at 375px: a signed-out phone gets this page, not the phone profile.

**Signed out:** no league block, no list actions, no News tab, no request that
would answer 401. In their place, a "Sign up to add to lists" button that comes back to
this page after signing up, as the header's and the banner's do. Team name is text, not a link into the app. Weekly projections
are readable only when signed in, so the projection tile and column are left out
rather than shown as dashes.

**Phone, signed in:** `/app/players/<id>` draws the existing phone profile
full-screen. Its open tab is kept in the address too. Close goes back, or to the Players tab when there is nothing to go
back to. A teammate opened from it opens over it. No second phone profile.

## 5. Numbers

- **Regular season only.** `player_stats` holds playoff weeks (19–22) for
  2022–2025, and every season total added them in: one receiver's 2025 read 2,047
  receiving yards, not 1,715. Season totals everywhere stop at week 18
  (`REGULAR_SEASON_WEEKS` in `src/lib/stats/seasons.ts`), in the shared reader
  (`fetchWeeklyStatsForPlayers`), the player stats route, the core-stats reads and
  the profile's own read, so the Stats tables, the mini card and the page agree.
  League scoring does not read through any of these and is untouched.
- **Past-season ranks** come from the same calculation as this season's
  (`computePoolStandings`), one shared copy per season and scoring. A past season's
  copy is keyed to that season's own last change, so a live game never throws it
  away.
- A league's scoring ranks the current season only; past seasons then use ESPN
  Standard and say so.

## 6. Signed-out reads

`GET /api/players/[id]/core-stats` opens to signed-out visitors for the preset
scorings only. `?league=` still needs sign-in and membership. Signed out, the
projections table is not asked, and the answer says so (`projections: 'sign_in'`)
instead of returning silent nulls. The answer depends on who asks, so it is never
cached publicly by address. Someone who signs in from the page must not keep the
signed-out copy.

`GET /api/players/[id]/season-ranks?scoring=` is new, public, presets only.

## 7. Work split

| Part | Owner | Files |
|---|---|---|
| **P1 Numbers** | builder A | `src/lib/stats/**`, `src/lib/players/**`, `src/app/api/players/**`, `use-player-core-stats.ts`, `use-mobile-pprofile-stat-lines.ts`, new `use-player-season-ranks.ts`, and their tests |
| **P2 Addresses and phone** | builder B | middleware, `src/app/players/**`, `src/app/app/(shell)/players/[playerId]/**`, sitemap, `player-page-ops.ts` (hrefs only), `player-window.tsx`, `player-detail-actions.tsx`, `players-spreadsheet.tsx` (link only), the new hand-off store, `src/components/mobile/player/**` except `profile-ops.ts`, a first `player-page.tsx`, and their tests |
| **P3 The page** | builder C, after P1 and P2 are joined | `player-page*.tsx`, `player-detail-page-view.tsx`, `player-detail-header.tsx`, `player-detail-panels.tsx`, highlights pieces it reuses, `profile-ops.ts` |
| **P4 Review** | reviewers, then one fixer | One pass; the signed-out reads get their own reviewer |

Also in this PR: the stale HL.5 / HL.6 rows in `tasks-highlights.md` and the
"clips open on YouTube" comment in `feature-flags.ts`.

## 8. Tests that change on purpose

`player-page.render.test.ts` (the share URL; the expand wiring),
`player-click-routing.test.ts` if the link text moves, `route-groups.test.ts`
(new public address), `page-header-rule.test.ts` (the identity `h1`), and any
test holding a last-season total that included a playoff week. Everything else
must pass unchanged.

## 9. Not in this build

Clip buttons on game rows, a teammates / depth-chart tab on desktop, final scores
beside games (not stored), stats before 2022 (not stored), expert and user
rankings on the Ranks tab.
