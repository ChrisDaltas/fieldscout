import type { SupabaseClient } from '@supabase/supabase-js'
import { cache } from 'react'
import { z } from 'zod'

import { homeStateForStatus } from '@/components/leagues/league-home-states-ops'
import {
  COMMISH_LOG_HOME_LIMIT,
  HOME_ACTIVITY_LIMIT,
  homeSeasonTargets,
  scoringLive,
} from '@/components/leagues/league-home-season-ops'
import { seasonStarted } from '@/components/leagues/league-shell-ops'
import { unscoredTeamIds } from '@/components/leagues/matchup-view-ops'
import { weekGamesStarted } from '@/components/leagues/schedule-view-ops'
import type { LeagueDetail } from '@/hooks/use-league'
import { signedInUser } from '@/lib/auth/signed-in-user'
import { readActivity, type ActivityFeed } from '@/lib/leagues/api/activity-service'
import { readCommishLog, type CommishLogPage } from '@/lib/leagues/api/commish-log-service'
import { readLeagueNote, type LeagueNoteView } from '@/lib/leagues/api/league-note-service'
import { getLeagueDetail, type ServiceResult } from '@/lib/leagues/api/leagues-service'
import { readMatchups, type WeekMatchups } from '@/lib/leagues/api/matchups-service'
import { readPlayoffBracket, type PlayoffBracket } from '@/lib/leagues/api/playoffs-service'
import { readStandings, type LeagueStandings } from '@/lib/leagues/api/standings-service'
import { readLeagueChatWith } from '@/lib/leagues/reads/league-chat-read'
import { readTeamLineup } from '@/lib/leagues/reads/lineup-read'
import { readLeaguePlayerValues } from '@/lib/leagues/reads/player-values-read'
import { readLeagueSchedule } from '@/lib/leagues/reads/schedule-read'
import { readScoringRules } from '@/lib/leagues/reads/scoring-rules-read'
import { systemTime } from '@/lib/leagues/time/time-provider'
import { createServerClient } from '@/lib/supabase/server'
import { readLiveScoringFlags } from '@/lib/sync/ingest-flags'
import type { Database } from '@/types/database'

import type { LeagueHomeBundle, LeagueShellBundle, Loaded } from './league-bundle'

/**
 * One server-side load for a league page (performance pass, Chris
 * 2026-12-20: "Yes, build and ship it").
 *
 * BEFORE: the league pages rendered empty on the server and the browser then
 * fetched everything itself — on League Home 26 requests in four chained
 * rounds (the league → its schedule → the week's matchups → each team's
 * lineup), every round waiting on the one before and every API request
 * paying its own sign-in check.
 *
 * NOW: the page's server render makes the same reads once, next to the
 * database, and hands the results to the page (`league-seed.tsx`), which
 * puts each where the page's own hook reads it. The server still renders the
 * page's outline, not its content (`SeededQueries` says why); the content
 * mounts in the browser already holding its data. The hooks, their keys, their
 * live updates and their re-reads are untouched — they simply find their
 * data already there.
 *
 * THE RULES THIS FILE KEEPS
 *  · THE VIEWER'S OWN CLIENT. Every read goes through the request's own
 *    Supabase client (the viewer's sign-in cookies), never the service role:
 *    row-level security and each service's own membership check decide what
 *    comes back, as for the browser's requests. (One difference: the API
 *    routes ask Supabase who is signed in; this reads the session token
 *    locally, as the `/app` layout does. The reads themselves run on that
 *    same token, so nothing is returned that the token could not read.)
 *    Nothing is cached across requests (`cache` below lasts one request).
 *  · THE SAME READS. API-backed parts call the service the API route calls,
 *    with the query the hook would have sent; direct reads call the function
 *    the hook itself calls (`src/lib/leagues/reads/`).
 *  · NOTHING HAPPENED IS NEVER "IT WORKED" (CLAUDE.md). A part is filled
 *    only from a read that succeeded (a service's 200). A refusal, an error
 *    or a throw leaves the part `null`, and the page then fetches it itself
 *    and shows its own error, exactly as before. This file never turns a
 *    failure into an empty list, and never throws.
 *  · NEVER HOLDS THE PAGE. The page waits for this load before it renders,
 *    so the load has a time budget (`LEAGUE_LOAD_BUDGET_MS`). Past it the
 *    page is handed nothing and fetches for itself — the old behaviour, which
 *    is the worst case for a stalled or slow read as much as for a failed
 *    one.
 *  · NOT A GATE. Membership is still decided by the services and by the
 *    page's own reads; a non-member's bundle is simply empty.
 */

type Supabase = SupabaseClient<Database>

const idSchema = z.uuid()

/** One client and one sign-in check per request, shared by layout and page. */
const requestContext = cache(async (): Promise<{ supabase: Supabase; viewerId: string | null }> => {
  const supabase = (await createServerClient()) as unknown as Supabase
  const user = await signedInUser(supabase)
  return { supabase, viewerId: user?.id ?? null }
})

/** Says which part was not loaded — the part's name and the error's name
 *  only, never a message or an id (the logs are public). */
function notLoaded(part: string, err: unknown): null {
  console.warn(`[league-prefetch] ${part} not loaded:`, err instanceof Error ? err.name : typeof err)
  return null
}

/** A direct read: loaded if it returned, not loaded if it threw. */
async function direct<T>(part: string, read: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { data: await read() }
  } catch (err) {
    return notLoaded(part, err)
  }
}

/** A service read: loaded only on its 200. The body is passed through JSON
 *  so the page receives exactly what its own `fetch` would have parsed. */
async function service<T>(part: string, call: () => Promise<ServiceResult>): Promise<Loaded<T>> {
  try {
    const result = await call()
    if (result.status !== 200) {
      // A refusal (403/404) is an answer; a 5xx is a fault worth a line.
      if (result.status >= 500) console.warn(`[league-prefetch] ${part} not loaded: status ${result.status}`)
      return null
    }
    return { data: JSON.parse(JSON.stringify(result.body)) as T }
  } catch (err) {
    return notLoaded(part, err)
  }
}

function emptyShell(leagueId: string, loadedAt: string): LeagueShellBundle {
  return { leagueId, loadedAt, viewerId: null, detail: null, standings: null, scoringRules: null }
}

function emptyHome(): Omit<LeagueHomeBundle, keyof LeagueShellBundle> {
  return {
    note: null,
    schedule: null,
    matchups: null,
    lineups: [],
    playerValues: null,
    flags: null,
    bracket: null,
    activity: null,
    commishLog: null,
    chat: null,
  }
}

/**
 * How long a page waits for its server load. The reads run beside the
 * database and normally finish well inside this; past it the page stops
 * waiting and loads its own data, as it did before this file existed.
 */
export const LEAGUE_LOAD_BUDGET_MS = 2_000

/** `load`, or `onExpiry()` if it has not settled within `ms`. */
async function withinBudget<T>(part: string, load: Promise<T>, onExpiry: () => T, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const expiry = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      console.warn(`[league-prefetch] ${part} not loaded: over the ${ms} ms budget`)
      resolve(onExpiry())
    }, ms)
  })
  try {
    return await Promise.race([load, expiry])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * What the league sidebar reads on every league page: the league itself, the
 * standings (the viewer's record and rank) and the scoring rules. Memoised
 * for the request. Loaded as part of a page's own load below — the sidebar
 * mounts before the page's data arrives, so on a first visit it still makes
 * these three reads itself; they are handed over for every part of the page
 * that reads them too.
 */
export const loadLeagueShellBundle = cache(async (leagueId: string): Promise<LeagueShellBundle> => {
  const loadedAt = systemTime.now().toISOString()
  try {
    if (!idSchema.safeParse(leagueId).success) return emptyShell(leagueId, loadedAt)
    const { supabase, viewerId } = await requestContext()
    if (!viewerId) return emptyShell(leagueId, loadedAt)

    const [detail, standings, scoringRules] = await Promise.all([
      // The waiver window is read at the TimeProvider's now, as the route does.
      service<LeagueDetail>('league', () => getLeagueDetail(supabase, viewerId, leagueId, systemTime.now())),
      service<LeagueStandings>('standings', () => readStandings(supabase, leagueId, {})),
      direct('scoring rules', () => readScoringRules(supabase, leagueId)),
    ])
    // No league (not a member, or the read failed): hand over nothing at all.
    if (!detail) return emptyShell(leagueId, loadedAt)
    return {
      leagueId,
      loadedAt,
      viewerId,
      detail,
      // The header reads standings only once the season has started.
      standings: seasonStarted(detail.data.league.status) ? standings : null,
      scoringRules,
    }
  } catch (err) {
    notLoaded('league header', err)
    return emptyShell(leagueId, loadedAt)
  }
})

/** What the scoreboard reads once the schedule says which week it is on. */
interface WeekParts {
  matchups: LeagueHomeBundle['matchups']
  lineups: LeagueHomeBundle['lineups']
  playerValues: LeagueHomeBundle['playerValues']
  flags: LeagueHomeBundle['flags']
}

const NO_WEEK: WeekParts = { matchups: null, lineups: [], playerValues: null, flags: null }

/**
 * The week's matchups and the viewer's own lineup, picked the way the page
 * picks them (`homeSeasonTargets`); then what the scoreboard reads once it
 * has the week — the "stats delayed" flags while the week is scoring, and a
 * projected total for each team with no score yet in a started week.
 */
async function loadWeekParts(
  supabase: Supabase,
  leagueId: string,
  targets: ReturnType<typeof homeSeasonTargets>,
): Promise<WeekParts> {
  const parts: WeekParts = { matchups: null, lineups: [], playerValues: null, flags: null }
  const { matchupsWeek, lineup: mine } = targets
  const [matchups, myLineup] = await Promise.all([
    matchupsWeek !== null
      ? service<WeekMatchups>('matchups', () => readMatchups(supabase, leagueId, { week: String(matchupsWeek) }))
      : null,
    mine ? direct('lineup', () => readTeamLineup(supabase, mine.teamId, mine.week)) : null,
  ])
  if (mine && myLineup) parts.lineups.push({ ...mine, row: myLineup.data })
  if (!matchups || matchupsWeek === null) return parts
  parts.matchups = { data: { week: matchupsWeek, doc: matchups.data } }

  const doc = matchups.data
  const unscored = weekGamesStarted(doc.league_week.status) ? unscoredTeamIds(doc) : []
  const others = unscored.filter((teamId) => !parts.lineups.some((l) => l.teamId === teamId && l.week === doc.week))
  const [flags, playerValues, ...otherLineups] = await Promise.all([
    targets.inPlay && scoringLive(doc.league_week.status) ? direct('stats flags', () => readLiveScoringFlags(supabase)) : null,
    unscored.length > 0 ? direct('player values', () => readLeaguePlayerValues(supabase, leagueId, doc.season, doc.week)) : null,
    ...others.map((teamId) => direct('lineup', () => readTeamLineup(supabase, teamId, doc.week))),
  ])
  parts.flags = flags
  if (playerValues) parts.playerValues = { data: { season: doc.season, week: doc.week, rows: playerValues.data } }
  others.forEach((teamId, i) => {
    const lineup = otherLineups[i]
    if (lineup) parts.lineups.push({ teamId, week: doc.week, row: lineup.data })
  })
  return parts
}

/**
 * Everything League Home reads on its first render.
 *
 * The browser made these reads in four rounds, each waiting on the one
 * before. Here each read starts the moment what it depends on is known: the
 * league, its schedule, the standings, the note and the scoring rules at
 * once; the activity, the commissioner log, the message board and the
 * bracket as soon as the league says the season has started; the week's
 * matchups as soon as the league and the schedule are both in; the projected
 * totals as soon as the matchups are.
 *
 * The schedule and the note are asked for before the league has answered.
 * That is safe — each is its own member-only read — and nothing from them is
 * handed over unless the league itself loaded.
 */
async function loadHomeParts(leagueId: string): Promise<LeagueHomeBundle> {
  const empty = emptyHome()
  let shell: LeagueShellBundle = emptyShell(leagueId, systemTime.now().toISOString())
  try {
    if (!idSchema.safeParse(leagueId).success) return { ...shell, ...empty }
    const { supabase, viewerId } = await requestContext()
    if (!viewerId) return { ...shell, ...empty }

    // None of these ever rejects (`direct` / `service`), so one left
    // un-awaited on an early return is not an unhandled rejection.
    const shellLoad = loadLeagueShellBundle(leagueId)
    const scheduleLoad = direct('schedule', () => readLeagueSchedule(supabase, leagueId))
    const noteLoad = service<LeagueNoteView>('note', () => readLeagueNote(supabase, leagueId))

    shell = await shellLoad
    if (!shell.detail || !shell.viewerId) return { ...shell, ...empty }
    const detail = shell.detail.data
    const state = homeStateForStatus(detail.league.status)
    // The season's parts are read only in the states whose home shows them.
    if (state !== 'in_season' && state !== 'playoffs' && state !== 'complete') {
      return { ...shell, ...empty, note: await noteLoad }
    }

    const [note, schedule, activity, commishLog, chat, bracket, week] = await Promise.all([
      noteLoad,
      scheduleLoad,
      service<ActivityFeed>('activity', () => readActivity(supabase, leagueId, { limit: String(HOME_ACTIVITY_LIMIT) })),
      service<CommishLogPage>('commissioner log', () =>
        readCommishLog(supabase, leagueId, { limit: String(COMMISH_LOG_HOME_LIMIT) }),
      ),
      direct('message board', () => readLeagueChatWith(supabase, leagueId, null)),
      state === 'playoffs' ? service<PlayoffBracket>('bracket', () => readPlayoffBracket(supabase, leagueId)) : null,
      scheduleLoad.then((loaded) =>
        loaded
          ? loadWeekParts(
              supabase,
              leagueId,
              homeSeasonTargets({ state, members: detail.members, weeks: loaded.data.weeks, viewerId }),
            )
          : NO_WEEK,
      ),
    ])
    return { ...shell, note, schedule, activity, commishLog, chat, bracket, ...week }
  } catch (err) {
    notLoaded('league home', err)
    return { ...shell, ...empty }
  }
}

/**
 * League Home's server load, within its time budget: everything the page
 * reads on its first render, or — if the reads have not all answered in
 * time — nothing, and the page loads its own data.
 */
export function loadLeagueHomeBundle(leagueId: string): Promise<LeagueHomeBundle> {
  return withinBudget(
    'league home',
    loadHomeParts(leagueId),
    () => ({ ...emptyShell(leagueId, systemTime.now().toISOString()), ...emptyHome() }),
    LEAGUE_LOAD_BUDGET_MS,
  )
}
