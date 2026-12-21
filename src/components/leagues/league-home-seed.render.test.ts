/**
 * league-home-seed.render.test.ts — League Home mounted over what the server
 * loaded for it asks for NOTHING of its own.
 *
 * The server load (`src/lib/league-prefetch/`) and the page decide
 * separately which week, which lineups and which limits to read. If they
 * drift apart the page quietly goes back to fetching, and nothing else
 * would notice. So this renders the real `LeagueHomeStates` over a cache
 * filled ONLY by `homeSeedEntries` from a bundle put together the way the
 * loader puts it together (the same shared helpers), then lists every query
 * the page created: each must already hold data.
 *
 * THE PROBES: take one part out of the bundle and exactly that hook's query
 * is left without data.
 */
import { QueryClient, QueryClientProvider, type Query } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { LeagueDetail } from '@/hooks/use-league'
import { leagueNoteKeys } from '@/hooks/use-league-note'
import { leaguePlayerValueKeys } from '@/hooks/use-league-player-values'
import { teamLineupKeys, type TeamLineupRow } from '@/hooks/use-lineup'
import { leagueMatchupKeys } from '@/hooks/use-matchups'
import { playoffBracketKeys } from '@/hooks/use-playoff-bracket'
import type { LeagueSchedule } from '@/hooks/use-schedule'
import { resetSeedInstants, seedQueryCache } from '@/hooks/use-seed-queries-ops'
import type { LeagueHomeBundle } from '@/lib/league-prefetch/league-bundle'
import type { MatchupRow, WeekMatchups } from '@/lib/leagues/api/matchups-service'
import type { PlayoffBracket } from '@/lib/leagues/api/playoffs-service'
import { defaultsForTeamCount } from '@/lib/leagues/settings/league-settings'
import type { LiveScoringFlags } from '@/lib/sync/ingest-flags'

import { COMMISH_LOG_HOME_LIMIT, HOME_ACTIVITY_LIMIT, homeSeasonTargets, scoringLive } from './league-home-season-ops'
import { LeagueHomeStates } from './league-home-states'
import { homeSeedEntries } from './league-seed'
import { unscoredTeamIds } from './matchup-view-ops'
import { weekGamesStarted } from './schedule-view-ops'
import { GOLDEN_STANDINGS } from './standings-schedule.fixtures'

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ user: { id: 'user-commish' }, profile: { username: 'chris' } }),
}))
vi.mock('@/hooks/use-league-channel', () => ({
  useLeagueChannel: vi.fn(() => ({ connection: 'live', degraded: false })),
}))

const LEAGUE = 'league-1'
const VIEWER = 'user-commish'
const T1 = 'aaaaaaaa-0000-4000-8000-000000000001'
const T2 = 'aaaaaaaa-0000-4000-8000-000000000002'
const T3 = 'aaaaaaaa-0000-4000-8000-000000000003'
const T4 = 'aaaaaaaa-0000-4000-8000-000000000004'
const TEAMS: Array<[string, string]> = [
  [T1, 'Alpha'],
  [T2, 'Bravo'],
  [T3, 'Charlie'],
  [T4, 'Delta'],
]

function detailWith(status: string): LeagueDetail {
  return {
    league: {
      id: LEAGUE,
      name: 'Seed League',
      avatar_url: null,
      description: null,
      season: 2099,
      status,
      owner_id: VIEWER,
      scoring_system_id: null,
      invite_code: null,
      invite_slug: null,
      max_teams: 8,
      created_at: null,
      updated_at: null,
      champion_team_id: null,
    },
    settings: { ...defaultsForTeamCount(8), regular_season_weeks: 3 },
    members: [
      { id: 'm1', user_id: VIEWER, team_id: T1, role: 'commissioner', is_placeholder: false, is_autodraft: false, joined_at: null, profiles: null },
      { id: 'm2', user_id: 'user-manager', team_id: T2, role: 'manager', is_placeholder: false, is_autodraft: false, joined_at: null, profiles: null },
    ],
    teams: TEAMS.map(([id, name]) => ({ id, name, owner_id: VIEWER, status: 'active', created_at: null })),
    my_role: 'commissioner',
    active_draft: null,
  }
}

/** Week 1 FINAL, week 2 LIVE, week 3 upcoming — the current week is 2. */
const SCHEDULE: LeagueSchedule = {
  weeks: [
    { id: 'w1', season: 2099, week: 1, status: 'final', finalized_at: '2099-09-17T10:05:00Z', median_score: null },
    { id: 'w2', season: 2099, week: 2, status: 'live', finalized_at: null, median_score: null },
    { id: 'w3', season: 2099, week: 3, status: 'upcoming', finalized_at: null, median_score: null },
  ],
  matchups: [],
}

function mrow(over: Partial<MatchupRow> & Pick<MatchupRow, 'id' | 'week' | 'home_team_id' | 'away_team_id'>): MatchupRow {
  return { season: 2099, round_type: 'regular', status: 'live', home_score: null, away_score: null, result: null, is_overridden: false, updated_at: null, ...over }
}

/** Every week's document; week 2 is live, and T3 has no score in it yet —
 *  so the scoreboard also reads the week's projections and T3's lineup. */
function weekDoc(week: number): WeekMatchups {
  return {
    league_id: LEAGUE,
    season: 2099,
    week,
    schedule_mode: 'h2h',
    league_week: { status: SCHEDULE.weeks.find((w) => w.week === week)?.status ?? 'upcoming', median_score: null, finalized_at: null },
    teams: TEAMS.map(([id, name]) => ({ id, name, status: 'active' })),
    matchups: [
      mrow({ id: `w${week}-m1`, week, home_team_id: T1, away_team_id: T2, home_score: 71.5, away_score: 35 }),
      mrow({ id: `w${week}-m2`, week, home_team_id: T3, away_team_id: T4, home_score: null, away_score: 12.25 }),
    ],
    results: [],
  }
}

const lineupRow = (teamId: string, week: number): TeamLineupRow => ({
  id: `l-${teamId}-${week}`,
  team_id: teamId,
  season: 2099,
  week,
  slot_map: { 'qb:0': 'qb1' },
  starters: [],
  bench: [],
  locked_at: null,
  edited_by_commish: false,
  set_at: '2099-09-10T00:00:00.000Z',
})

const FLAGS: LiveScoringFlags = {
  degraded: false,
  consecutive_failures: 0,
  last_failure_at: null,
  last_success_at: '2099-09-13T18:00:00Z',
  last_error: null,
  provider: 'sleeper+nflverse',
  stall: { stalled: false, reasons: [], rows: 0, oldest_enqueued_at: null, threshold_minutes: 10, ingest_stale: false, last_ingest_at: '2099-09-13T18:04:00Z', ingest_threshold_minutes: 120, checked_at: '2099-09-13T18:05:00Z' },
}

/**
 * The bundle `loadLeagueHomeBundle` returns when every read succeeds — the
 * same decisions, from the same shared helpers, over fixtures instead of
 * the database.
 */
function bundleFor(status: 'in_season' | 'playoffs' | 'complete'): LeagueHomeBundle {
  const detail = detailWith(status)
  const targets = homeSeasonTargets({ state: status, members: detail.members, weeks: SCHEDULE.weeks, viewerId: VIEWER })
  const lineups: LeagueHomeBundle['lineups'] = []
  if (targets.lineup) lineups.push({ ...targets.lineup, row: lineupRow(targets.lineup.teamId, targets.lineup.week) })
  const doc = targets.matchupsWeek !== null ? weekDoc(targets.matchupsWeek) : null
  const unscored = doc && weekGamesStarted(doc.league_week.status) ? unscoredTeamIds(doc) : []
  for (const teamId of unscored) {
    if (doc && !lineups.some((l) => l.teamId === teamId && l.week === doc.week)) lineups.push({ teamId, week: doc.week, row: null })
  }
  return {
    leagueId: LEAGUE,
    loadedAt: '2099-09-13T18:05:00.000Z',
    viewerId: VIEWER,
    detail: { data: detail },
    standings: { data: GOLDEN_STANDINGS },
    scoringRules: { data: null },
    note: { data: { available: true, note: null } },
    schedule: { data: SCHEDULE },
    matchups: doc ? { data: { week: doc.week, doc } } : null,
    lineups,
    playerValues: doc && unscored.length > 0 ? { data: { season: doc.season, week: doc.week, rows: [] } } : null,
    flags: doc && targets.inPlay && scoringLive(doc.league_week.status) ? { data: FLAGS } : null,
    bracket: status === 'playoffs' ? { data: { rounds: [] } as unknown as PlayoffBracket } : null,
    activity: { data: { items: [], limit: HOME_ACTIVITY_LIMIT, has_more: false, next_before: null, next_before_id: null } },
    commishLog: { data: { limit: COMMISH_LOG_HOME_LIMIT, filters: { type: null, team_id: null, week: null }, has_more: false, next_cursor: null, items: [] } },
    chat: { data: [] },
  }
}

/** A query the page would go and fetch: created by the render, switched on,
 *  and holding nothing. */
function wouldFetch(query: Query): boolean {
  const enabled = (query.options as { enabled?: unknown }).enabled
  return enabled !== false && query.state.data === undefined
}

function mountOver(bundle: LeagueHomeBundle): { html: string; asked: string[] } {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false } } })
  seedQueryCache(qc, homeSeedEntries(bundle), 1_000)
  const html = renderToStaticMarkup(createElement(QueryClientProvider, { client: qc }, createElement(LeagueHomeStates, { leagueId: LEAGUE })))
  const asked = qc
    .getQueryCache()
    .getAll()
    .filter(wouldFetch)
    .map((q) => JSON.stringify(q.queryKey))
  return { html, asked }
}

beforeEach(() => resetSeedInstants())

describe('League Home over the server load asks for nothing', () => {
  it.each(['in_season', 'playoffs', 'complete'] as const)('%s: every query the page creates already holds data', (status) => {
    const { html, asked } = mountOver(bundleFor(status))
    expect(asked).toEqual([])
    // …and it rendered the page, not its loading outline.
    expect(html).toContain('Alpha')
  })

  it('the in-season load covers the live week: its matchups, the viewer lineup, the unscored team and the projections', () => {
    const bundle = bundleFor('in_season')
    expect(bundle.matchups?.data.week).toBe(2)
    expect(bundle.lineups.map((l) => `${l.teamId}:${l.week}`)).toEqual([`${T1}:2`, `${T3}:2`])
    expect(bundle.playerValues?.data.week).toBe(2)
    expect(bundle.flags).not.toBeNull()
  })
})

describe('the probes — a part left out is the one request the page makes', () => {
  const without = (patch: Partial<LeagueHomeBundle>) => mountOver({ ...bundleFor('in_season'), ...patch }).asked

  it('the note', () => {
    expect(without({ note: null })).toEqual([JSON.stringify(leagueNoteKeys.detail(LEAGUE))])
  })

  it("the week's matchups (and nothing that hangs off them is asked for yet)", () => {
    expect(without({ matchups: null })).toEqual([JSON.stringify(leagueMatchupKeys.week(LEAGUE, 2))])
  })

  it("the unscored team's lineup", () => {
    const bundle = bundleFor('in_season')
    const asked = mountOver({ ...bundle, lineups: bundle.lineups.filter((l) => l.teamId !== T3) }).asked
    expect(asked).toEqual([JSON.stringify(teamLineupKeys.week(T3, 2))])
  })

  it("the week's projections", () => {
    expect(without({ playerValues: null })).toEqual([JSON.stringify(leaguePlayerValueKeys.week(LEAGUE, 2099, 2))])
  })

  it('the bracket, in the playoffs', () => {
    const asked = mountOver({ ...bundleFor('playoffs'), bracket: null }).asked
    expect(asked).toEqual([JSON.stringify(playoffBracketKeys.all(LEAGUE))])
  })
})
