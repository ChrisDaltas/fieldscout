/**
 * load-league-bundle.test.ts — the server load itself, over mocked reads:
 * what it asks for, what it hands over, and what it refuses to hand over.
 *
 * (`league-home-seed.render.test.ts` pins the other half: that a page
 * mounted over a bundle asks for nothing.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { signedInUser } from '@/lib/auth/signed-in-user'
import { readActivity } from '@/lib/leagues/api/activity-service'
import { readCommishLog } from '@/lib/leagues/api/commish-log-service'
import { readLeagueNote } from '@/lib/leagues/api/league-note-service'
import { getLeagueDetail } from '@/lib/leagues/api/leagues-service'
import { readMatchups } from '@/lib/leagues/api/matchups-service'
import { readPlayoffBracket } from '@/lib/leagues/api/playoffs-service'
import { readStandings } from '@/lib/leagues/api/standings-service'
import { readLeagueChatWith } from '@/lib/leagues/reads/league-chat-read'
import { readTeamLineup } from '@/lib/leagues/reads/lineup-read'
import { readLeaguePlayerValues } from '@/lib/leagues/reads/player-values-read'
import { readLeagueSchedule } from '@/lib/leagues/reads/schedule-read'
import { readScoringRules } from '@/lib/leagues/reads/scoring-rules-read'
import { readLiveScoringFlags } from '@/lib/sync/ingest-flags'

import { LEAGUE_LOAD_BUDGET_MS, loadLeagueHomeBundle } from './load-league-bundle'

const CLIENT = { the: 'viewer client' }
vi.mock('@/lib/supabase/server', () => ({ createServerClient: vi.fn(async () => CLIENT) }))
vi.mock('@/lib/auth/signed-in-user', () => ({ signedInUser: vi.fn() }))
vi.mock('@/lib/leagues/api/activity-service', () => ({ readActivity: vi.fn() }))
vi.mock('@/lib/leagues/api/commish-log-service', () => ({ readCommishLog: vi.fn() }))
vi.mock('@/lib/leagues/api/league-note-service', () => ({ readLeagueNote: vi.fn() }))
vi.mock('@/lib/leagues/api/leagues-service', () => ({ getLeagueDetail: vi.fn() }))
vi.mock('@/lib/leagues/api/matchups-service', () => ({ readMatchups: vi.fn() }))
vi.mock('@/lib/leagues/api/playoffs-service', () => ({ readPlayoffBracket: vi.fn() }))
vi.mock('@/lib/leagues/api/standings-service', () => ({ readStandings: vi.fn() }))
vi.mock('@/lib/leagues/reads/league-chat-read', () => ({ readLeagueChatWith: vi.fn() }))
vi.mock('@/lib/leagues/reads/lineup-read', () => ({ readTeamLineup: vi.fn() }))
vi.mock('@/lib/leagues/reads/player-values-read', () => ({ readLeaguePlayerValues: vi.fn() }))
vi.mock('@/lib/leagues/reads/schedule-read', () => ({ readLeagueSchedule: vi.fn() }))
vi.mock('@/lib/leagues/reads/scoring-rules-read', () => ({ readScoringRules: vi.fn() }))
vi.mock('@/lib/sync/ingest-flags', () => ({ readLiveScoringFlags: vi.fn() }))

const LEAGUE = 'bbbbbbbb-0000-4000-8000-000000000001'
const VIEWER = 'user-1'
const T1 = 'aaaaaaaa-0000-4000-8000-000000000001'
const T2 = 'aaaaaaaa-0000-4000-8000-000000000002'
const T3 = 'aaaaaaaa-0000-4000-8000-000000000003'
const T4 = 'aaaaaaaa-0000-4000-8000-000000000004'

const ok = (body: unknown) => ({ status: 200, body })
const detail = (status: string) => ({
  league: { id: LEAGUE, status, season: 2099 },
  members: [
    { user_id: VIEWER, team_id: T1 },
    { user_id: 'user-2', team_id: T2 },
  ],
})
/** Week 1 final, week 2 live: the page opens on week 2. */
const SCHEDULE = {
  weeks: [
    { id: 'w1', season: 2099, week: 1, status: 'final' },
    { id: 'w2', season: 2099, week: 2, status: 'live' },
  ],
  matchups: [],
}
/** Week 2, live; T3 has no score yet. */
const WEEK2 = {
  league_id: LEAGUE,
  season: 2099,
  week: 2,
  league_week: { status: 'live' },
  teams: [T1, T2, T3, T4].map((id) => ({ id, name: id, status: 'active' })),
  matchups: [
    { id: 'm1', week: 2, home_team_id: T1, away_team_id: T2, home_score: 70, away_score: 35, status: 'live' },
    { id: 'm2', week: 2, home_team_id: T3, away_team_id: T4, home_score: null, away_score: 12, status: 'live' },
  ],
  results: [],
}
const lineup = (teamId: string) => ({ id: `l-${teamId}`, team_id: teamId, week: 2 })

/** Every read answers, for a league in `status`. */
function allAnswer(status = 'in_season') {
  vi.mocked(signedInUser).mockResolvedValue({ id: VIEWER } as never)
  vi.mocked(getLeagueDetail).mockResolvedValue(ok(detail(status)) as never)
  vi.mocked(readStandings).mockResolvedValue(ok({ rows: ['standings'] }) as never)
  vi.mocked(readScoringRules).mockResolvedValue({ rules: 1 } as never)
  vi.mocked(readLeagueNote).mockResolvedValue(ok({ available: true, note: null }) as never)
  vi.mocked(readLeagueSchedule).mockResolvedValue(SCHEDULE as never)
  vi.mocked(readActivity).mockResolvedValue(ok({ items: [] }) as never)
  vi.mocked(readCommishLog).mockResolvedValue(ok({ items: [] }) as never)
  vi.mocked(readLeagueChatWith).mockResolvedValue([] as never)
  vi.mocked(readPlayoffBracket).mockResolvedValue(ok({ rounds: [] }) as never)
  vi.mocked(readMatchups).mockResolvedValue(ok(WEEK2) as never)
  vi.mocked(readTeamLineup).mockImplementation(async (_c, teamId) => lineup(teamId) as never)
  vi.mocked(readLeaguePlayerValues).mockResolvedValue([{ player_id: 'p1' }] as never)
  vi.mocked(readLiveScoringFlags).mockResolvedValue({ degraded: false } as never)
}

const EVERY_READ = [
  getLeagueDetail, readStandings, readScoringRules, readLeagueNote, readLeagueSchedule, readActivity, readCommishLog,
  readLeagueChatWith, readPlayoffBracket, readMatchups, readTeamLineup, readLeaguePlayerValues, readLiveScoringFlags,
] // prettier-ignore

/** No part of the home bundle is filled. */
function expectNothingHandedOver(bundle: Awaited<ReturnType<typeof loadLeagueHomeBundle>>) {
  const { leagueId, loadedAt, viewerId, lineups, ...parts } = bundle
  expect(leagueId).toBe(bundle.leagueId)
  expect(typeof loadedAt).toBe('string')
  expect(viewerId).toBeNull()
  expect(lineups).toEqual([])
  expect(Object.values(parts).every((part) => part === null)).toBe(true)
}

let warn: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.resetAllMocks()
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  warn.mockRestore()
})

describe('loadLeagueHomeBundle — a live week, every read answering', () => {
  it('reads what the page reads, as the viewer, with the page’s own arguments', async () => {
    allAnswer()
    const bundle = await loadLeagueHomeBundle(LEAGUE)

    expect(vi.mocked(getLeagueDetail).mock.calls[0]?.slice(0, 3)).toEqual([CLIENT, VIEWER, LEAGUE])
    expect(readStandings).toHaveBeenCalledWith(CLIENT, LEAGUE, {})
    expect(readActivity).toHaveBeenCalledWith(CLIENT, LEAGUE, { limit: '8' })
    expect(readCommishLog).toHaveBeenCalledWith(CLIENT, LEAGUE, { limit: '8' })
    expect(readLeagueChatWith).toHaveBeenCalledWith(CLIENT, LEAGUE, null)
    // The CURRENT week (2), not week 1 — and the viewer's own lineup for it.
    expect(readMatchups).toHaveBeenCalledWith(CLIENT, LEAGUE, { week: '2' })
    expect(readLeaguePlayerValues).toHaveBeenCalledWith(CLIENT, LEAGUE, 2099, 2)
    expect(vi.mocked(readTeamLineup).mock.calls.map((c) => [c[1], c[2]])).toEqual([
      [T1, 2],
      [T3, 2],
    ])
    // Not the playoffs: the bracket is not read.
    expect(readPlayoffBracket).not.toHaveBeenCalled()

    expect(bundle.viewerId).toBe(VIEWER)
    expect(bundle.detail?.data.league.status).toBe('in_season')
    expect(bundle.standings).toEqual({ data: { rows: ['standings'] } })
    expect(bundle.schedule).toEqual({ data: SCHEDULE })
    expect(bundle.matchups?.data.week).toBe(2)
    expect(bundle.lineups).toEqual([
      { teamId: T1, week: 2, row: lineup(T1) },
      { teamId: T3, week: 2, row: lineup(T3) },
    ])
    expect(bundle.playerValues).toEqual({ data: { season: 2099, week: 2, rows: [{ player_id: 'p1' }] } })
    expect(bundle.flags).toEqual({ data: { degraded: false } })
    expect(bundle.bracket).toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })

  it('reads the bracket in the playoffs', async () => {
    allAnswer('playoffs')
    const bundle = await loadLeagueHomeBundle(LEAGUE)
    expect(readPlayoffBracket).toHaveBeenCalledWith(CLIENT, LEAGUE)
    expect(bundle.bracket).toEqual({ data: { rounds: [] } })
  })

  it('a team with no lineup row is handed over as a real "none", not left out', async () => {
    allAnswer()
    vi.mocked(readTeamLineup).mockImplementation(async (_c, teamId) => (teamId === T3 ? null : (lineup(teamId) as never)))
    const bundle = await loadLeagueHomeBundle(LEAGUE)
    expect(bundle.lineups).toContainEqual({ teamId: T3, week: 2, row: null })
  })
})

describe('only a read that succeeded is handed over', () => {
  it('a refused read (403) is left out with what hangs off it — and never as an empty success', async () => {
    allAnswer()
    vi.mocked(readMatchups).mockResolvedValue({ status: 403, body: { error: 'not a member', matchups: [] } } as never)
    const bundle = await loadLeagueHomeBundle(LEAGUE)
    expect(bundle.matchups).toBeNull()
    expect(bundle.playerValues).toBeNull()
    expect(bundle.flags).toBeNull()
    // The viewer's own lineup does not hang off the matchups.
    expect(bundle.lineups).toEqual([{ teamId: T1, week: 2, row: lineup(T1) }])
    expect(readLeaguePlayerValues).not.toHaveBeenCalled()
    // The rest still arrives.
    expect(bundle.schedule).not.toBeNull()
    expect(bundle.activity).not.toBeNull()
  })

  it('a server fault (500) is left out and logged by part and status only', async () => {
    allAnswer()
    vi.mocked(readActivity).mockResolvedValue({ status: 500, body: { error: 'secret detail' } } as never)
    const bundle = await loadLeagueHomeBundle(LEAGUE)
    expect(bundle.activity).toBeNull()
    expect(bundle.commishLog).not.toBeNull()
    expect(warn.mock.calls.flat().join(' ')).toBe('[league-prefetch] activity not loaded: status 500')
  })

  it('a read that throws is left out (never an empty list), the rest still arrives, and the log names no detail', async () => {
    allAnswer()
    vi.mocked(readLeagueChatWith).mockRejectedValue(new Error(`boom for ${LEAGUE}`))
    vi.mocked(readTeamLineup).mockImplementation(async (_c, teamId) => {
      if (teamId === T3) throw new Error('lineup read failed')
      return lineup(teamId) as never
    })
    const bundle = await loadLeagueHomeBundle(LEAGUE)
    expect(bundle.chat).toBeNull()
    expect(bundle.lineups).toEqual([{ teamId: T1, week: 2, row: lineup(T1) }])
    expect(bundle.matchups).not.toBeNull()
    const logged = warn.mock.calls.flat().join(' ')
    expect(logged).toContain('message board not loaded')
    expect(logged).not.toContain(LEAGUE)
    expect(logged).not.toContain('boom')
  })
})

describe('who gets nothing', () => {
  it('not a member: nothing is handed over, even though the note and the schedule had been asked for', async () => {
    allAnswer()
    vi.mocked(getLeagueDetail).mockResolvedValue({ status: 404, body: { error: 'League not found' } } as never)
    const bundle = await loadLeagueHomeBundle(LEAGUE)
    expectNothingHandedOver(bundle)
    expect(readMatchups).not.toHaveBeenCalled()
    expect(readActivity).not.toHaveBeenCalled()
  })

  it('signed out: nothing is read at all', async () => {
    allAnswer()
    vi.mocked(signedInUser).mockResolvedValue(null as never)
    expectNothingHandedOver(await loadLeagueHomeBundle(LEAGUE))
    for (const read of EVERY_READ) expect(read).not.toHaveBeenCalled()
  })

  it('an id that is not a league id: nothing is read at all', async () => {
    allAnswer()
    expectNothingHandedOver(await loadLeagueHomeBundle('not-a-league'))
    expect(signedInUser).not.toHaveBeenCalled()
    for (const read of EVERY_READ) expect(read).not.toHaveBeenCalled()
  })
})

describe('before the season', () => {
  it.each(['setup', 'scheduled', 'drafting'])('%s: the league and its note only — no standings, no season reads', async (status) => {
    allAnswer(status)
    const bundle = await loadLeagueHomeBundle(LEAGUE)
    expect(bundle.detail?.data.league.status).toBe(status)
    expect(bundle.note).toEqual({ data: { available: true, note: null } })
    expect(bundle.standings).toBeNull()
    expect(bundle.schedule).toBeNull()
    expect(bundle.matchups).toBeNull()
    expect(bundle.activity).toBeNull()
    expect(bundle.chat).toBeNull()
    for (const read of [readActivity, readCommishLog, readLeagueChatWith, readMatchups, readTeamLineup]) {
      expect(read).not.toHaveBeenCalled()
    }
  })
})

describe('the page never waits on a stalled read', () => {
  it('past the budget the page is handed nothing (it loads for itself), and it never throws', async () => {
    vi.useFakeTimers()
    allAnswer()
    vi.mocked(readTeamLineup).mockImplementation(() => new Promise(() => {}))
    const load = loadLeagueHomeBundle(LEAGUE)
    let settled = false
    void load.then(() => (settled = true))
    await vi.advanceTimersByTimeAsync(LEAGUE_LOAD_BUDGET_MS - 1)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expectNothingHandedOver(await load)
    expect(warn.mock.calls.flat().join(' ')).toContain('over the 2000 ms budget')
  })

  it('a load that answers in time leaves no timer behind', async () => {
    vi.useFakeTimers()
    allAnswer()
    const bundle = await loadLeagueHomeBundle(LEAGUE)
    expect(bundle.matchups).not.toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })
})
