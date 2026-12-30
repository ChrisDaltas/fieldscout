/**
 * The player page (docs/specs/tasks-player-page.md §4): each tab, signed in
 * and signed out, the players who are missing something, and what the public
 * page may ask for.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  usePathname: () => '/app/players/p1',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, back: () => {} }),
}))
vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: () => ({
    auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) },
    from: () => ({}),
  }),
}))
vi.mock('@/components/layout/app-header', async () => {
  const { createElement: h } = await import('react')
  return {
    PageHeader: ({ title, actions }: { title: string; actions?: never }) => h('div', { 'data-page-header': title }, actions),
  }
})
const flags = vi.hoisted(() => ({ leagues: true, messages: false, highlights: true }))
vi.mock('@/lib/feature-flags', () => ({ featureFlags: flags }))

import { NABERS_LIST } from '@/components/highlights/highlights.fixtures'
import { highlightsKeys } from '@/hooks/use-highlights'
import type { PlayerStatsPlayer, PlayerStatsResponse, StatTotals } from '@/hooks/use-player-stats'
import { type CoreStatsPayload, playerCoreStatsKey, SCORING_SYSTEM_KEYS } from '@/lib/players/core-stats-ops'
import { playerStatsKeys } from '@/lib/players/player-stats-keys'
import { PROFILE_BOX_COLUMNS, type ProfileStatLine, profileStatLinesKey } from '@/lib/players/profile-stat-lines'
import { playerSeasonRanksKey, type SeasonRanksPayload } from '@/lib/players/season-ranks-ops'

import { PlayerPage, type PlayerPageProps } from './player-page'
import { keepTabInAddress, liveWeekNote, openTab, playerTabs, startedBeforeStats, tabHref } from './player-page-tab-ops'

function player(over: Partial<PlayerStatsPlayer> = {}): PlayerStatsPlayer {
  return {
    id: 'p1',
    full_name: 'Test Runner',
    position: 'RB',
    team: 'DAL',
    headshot_url: null,
    status: 'Active',
    jersey_number: 20,
    height: '71',
    weight: 215,
    birth_date: '2000-01-15',
    college: 'Texas',
    experience_years: 3,
    bye_week: 7,
    draft_year: 2023,
    draft_round: 1,
    draft_pick: 8,
    adp: 12.4,
    sos: 9,
    auction_value: 41,
    injury_body_part: null,
    injury_notes: null,
    injury_start_date: null,
    practice_participation: null,
    ...over,
  }
}

const NO_TOTALS = {} as StatTotals
const block = (season: number, points = 0) => ({ season, totals: NO_TOTALS, fantasy: { ppr: points, standard: points } })
const stats = (p: PlayerStatsPlayer): PlayerStatsResponse => ({
  player: p,
  seasons: { current: { ...block(2026, 30), gamesPlayed: 2 }, last: { ...block(2025), gamesPlayed: 0 }, projection: { ...block(2026), basis: 'pace' } },
  gameLog: [],
})

const CORE: CoreStatsPayload = {
  basis: { kind: 'system', system: 'espn_standard' } as CoreStatsPayload['basis'],
  season: 2026,
  week: 3,
  total_points: 30.4,
  games: 2,
  avg_points: 15.2,
  projected_points: 13.7,
  projections: 'on',
  pos_rank: 3,
  overall_rank: 11,
  weekly: [
    { week: 1, points: 18.2, proj: 14 },
    { week: 2, points: 12.2, proj: 14.5 },
    { week: 3, points: null, proj: 13.7 },
  ],
  box: { games: 2, totals: { rush_attempts: 40, rush_yards: 210, rush_tds: 2, targets: 6, receptions: 5, receiving_yards: 34, receiving_tds: 0 } },
  usage: null,
}
const GUEST_CORE: CoreStatsPayload = {
  ...CORE,
  projected_points: null,
  projections: 'sign_in',
  weekly: CORE.weekly.filter((w) => w.points !== null).map((w) => ({ ...w, proj: null })),
}
const NO_CORE: CoreStatsPayload = {
  ...GUEST_CORE,
  total_points: null,
  games: 0,
  avg_points: null,
  pos_rank: null,
  overall_rank: null,
  weekly: [],
  box: { games: 0, totals: {} },
}

function line(season: number, week: number, over: Partial<ProfileStatLine> = {}): ProfileStatLine {
  const empty = Object.fromEntries(PROFILE_BOX_COLUMNS.map((c) => [c, 0]))
  const scoring = { two_point_conversions: 0, pass_2pt: 0, rush_2pt: 0, rec_2pt: 0, fumbles_lost: 0 }
  return { ...empty, ...scoring, season, week, is_live: false, ...over } as unknown as ProfileStatLine
}
const LINES = [
  line(2026, 1, { rush_attempts: 22, rush_yards: 122, rush_tds: 1 }),
  line(2026, 2, { rush_attempts: 18, rush_yards: 88, rush_tds: 1 }),
  line(2025, 1, { rush_attempts: 15, rush_yards: 100, rush_tds: 1 }),
  line(2025, 4, { rush_attempts: 10, rush_yards: 50 }),
]
const GAMES = [
  { week: 1, home_team: 'DAL', away_team: 'PHI', kickoff_at: '2026-09-13T17:00:00Z', status: 'final' },
  { week: 2, home_team: 'NYG', away_team: 'DAL', kickoff_at: '2026-09-20T17:00:00Z', status: 'final' },
  { week: 3, home_team: 'DAL', away_team: 'SEA', kickoff_at: '2026-09-27T17:00:00Z', status: 'scheduled' },
  { week: 4, home_team: 'LAR', away_team: 'DAL', kickoff_at: '2026-10-04T20:25:00Z', status: 'scheduled' },
  { week: 5, home_team: 'DAL', away_team: 'WAS', kickoff_at: '2026-10-11T17:00:00Z', status: 'scheduled' },
  { week: 6, home_team: 'DAL', away_team: 'NYG', kickoff_at: '2026-10-18T17:00:00Z', status: 'scheduled' },
  { week: 8, home_team: 'DAL', away_team: 'PHI', kickoff_at: '2026-11-01T17:00:00Z', status: 'scheduled' },
]
const SPLITS = [
  { defense: 'SEA', position: 'RB', rank: 1 },
  { defense: 'LAR', position: 'RB', rank: 2 },
  { defense: 'WAS', position: 'RB', rank: 3 },
]
const NONE = { games: 0, total: null, avg: null, pos_rank: null, overall_rank: null }
const RANKS: SeasonRanksPayload = {
  scoring: 'espn_standard',
  seasons: [
    { season: 2026, games: 2, total: 30.4, avg: 15.2, pos_rank: 3, overall_rank: 11 },
    { season: 2025, games: 2, total: 21, avg: 10.5, pos_rank: 17, overall_rank: 88 },
  ],
  this_season: SCORING_SYSTEM_KEYS.map((scoring, i) => ({ scoring, games: 2, total: 30.4 + i, avg: 15.2, pos_rank: 3 + i, overall_rank: 11 + i })),
}
const NO_RANKS: SeasonRanksPayload = { scoring: 'espn_standard', seasons: [], this_season: SCORING_SYSTEM_KEYS.map((scoring) => ({ scoring, ...NONE })) }

interface Seed {
  who?: PlayerStatsPlayer
  core?: CoreStatsPayload
  lines?: ProfileStatLine[]
  ranks?: SeasonRanksPayload | null
  clips?: 'some' | 'none' | 'failed' | 'loading'
}

/** `retryOnMount` off, or a seeded failure draws as loading. */
const newClient = () => new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })

function client({ who = player(), core = CORE, lines = LINES, ranks = RANKS, clips = 'some' }: Seed = {}) {
  const qc = newClient()
  qc.setQueryData(playerStatsKeys.detail(who.id), stats(who))
  qc.setQueryData(playerCoreStatsKey(who.id, { kind: 'system', system: 'espn_standard' }), core)
  qc.setQueryData(profileStatLinesKey(who.id, 2026), lines)
  if (ranks) qc.setQueryData(playerSeasonRanksKey(who.id, 'espn_standard'), ranks)
  if (who.team) qc.setQueryData(['nfl-team-schedule', 2026, who.team], GAMES)
  qc.setQueryData(['defense-splits', 2026], SPLITS)
  for (const side of ['videos', 'reels'] as const) {
    const key = highlightsKeys.clips({ kind: 'player', id: who.id }, side)
    const list = clips === 'some' && side === 'videos' ? NABERS_LIST : { ...NABERS_LIST, clips: [], nextCursor: null }
    if (clips === 'some' || clips === 'none') qc.setQueryData(key, { pages: [list], pageParams: [null] })
    if (clips === 'failed') fail(qc, key)
  }
  return qc
}

function fail(qc: QueryClient, key: readonly unknown[], message = 'boom') {
  qc.getQueryCache().build(qc, { queryKey: key }).setState({ status: 'error', error: new Error(message), fetchStatus: 'idle' })
}

const html = (el: ReactElement, qc: QueryClient) =>
  renderToStaticMarkup(createElement(QueryClientProvider, { client: qc }, el))
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')

const page = (over: Partial<PlayerPageProps> = {}, qc = client()) =>
  html(createElement(PlayerPage, { playerId: 'p1', surface: 'app', asOf: '2026-12-29T12:00:00Z', ...over }), qc)
const guest = (over: Partial<PlayerPageProps> = {}, seed: Seed = {}) => page({ surface: 'public', ...over }, client({ core: GUEST_CORE, ...seed }))

const tabsIn = (out: string) => [...out.matchAll(/role="tab"[^>]*>([^<]+)</g)].map((m) => m[1])
const openIn = (out: string) => /role="tab"[^>]*aria-selected="true"[^>]*>([^<]+)</.exec(out)?.[1]
/** A row's text, cell by cell. */
const row = (out: string, key: string, table = 0) => {
  const found = [...out.matchAll(new RegExp(`<tr[^>]*data-row="${key}"[^>]*>(.*?)</tr>`, 'g'))][table]
  return found ? [...found[1]!.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, '')) : null
}
const count = (hay: string, needle: string) => hay.split(needle).length - 1

beforeEach(() => {
  flags.leagues = true
  flags.highlights = true
})

describe('the page at both addresses', () => {
  it.each(['app', 'public'] as const)('%s: his name is the one h1', (surface) => {
    const out = surface === 'app' ? page() : guest()
    expect(count(out, '<h1')).toBe(1)
    expect(out).toMatch(/<h1[^>]*>.*?Test Runner.*?<\/h1>/)
  })

  it('in the app: Back in the shell header, the scoring picker and his actions', () => {
    const out = page()
    expect(out).toContain('data-page-header="Players"')
    expect(out).toContain('data-page-back')
    expect(out).toContain('data-core-scoring')
    expect(out).toContain('data-card-actions="global"')
    expect(out).toContain('href="/app/nfl/DAL"')
  })

  it('signed out: Sign up comes back here, and nothing leads into the app', () => {
    for (const tab of ['overview', 'stats', 'log', 'ranks', 'highlights']) {
      const out = guest({ initialTab: tab })
      expect(out).toMatch(/href="\/signup\?redirect=%2Fplayers%2Fp1"[^>]*>Sign up to add to lists</)
      expect(out).not.toContain('href="/app')
      expect(out).not.toContain('data-player-link')
      expect(out).not.toContain('data-card-actions')
      expect(out).not.toContain('data-page-header')
      expect(out).toContain('Dallas Cowboys')
    }
  })

  it('signed out: no request the server would refuse', () => {
    for (const tab of ['overview', 'stats', 'log', 'ranks', 'highlights', 'news']) {
      const qc = client({ core: GUEST_CORE })
      page({ surface: 'public', initialTab: tab, leagueId: 'L1' }, qc)
      const asked = qc
        .getQueryCache()
        .getAll()
        .filter((q) => (q.options as { enabled?: boolean }).enabled !== false)
        .map((q) => String(q.queryKey[0]))
      const open = ['auth', 'players', 'player-core-stats', 'mobile-pprofile-stat-lines', 'player-season-ranks', 'nfl-team-schedule', 'defense-splits', 'highlights']
      expect(asked.filter((k) => !open.includes(k))).toEqual([])
      expect(qc.getQueryCache().getAll().some((q) => q.queryKey[0] === 'player-core-stats' && String(q.queryKey[2]).startsWith('league'))).toBe(false)
    }
  })
})

describe('which tabs, and which is open', () => {
  it('News needs signing in', () => {
    expect(tabsIn(page())).toEqual(['Overview', 'Stats', 'Game log', 'Ranks', 'Highlights', 'News'])
    expect(tabsIn(guest())).toEqual(['Overview', 'Stats', 'Game log', 'Ranks', 'Highlights'])
  })

  it('an unknown tab, one he has nothing in, or one this visitor lacks opens Overview', () => {
    expect(openIn(page({ initialTab: 'stats' }))).toBe('Stats')
    expect(openIn(page({ initialTab: 'nope' }))).toBe('Overview')
    expect(openIn(page({ initialTab: 'highlights' }, client({ clips: 'none' })))).toBe('Overview')
    expect(openIn(guest({ initialTab: 'news' }))).toBe('Overview')
    flags.highlights = false
    expect(openIn(page({ initialTab: 'highlights' }))).toBe('Overview')
    expect(tabsIn(page())).not.toContain('Highlights')
  })

  it('clips still loading: the tab waits, unless the address asked for it', () => {
    const wants = (wanted: string | null) => openTab(wanted, playerTabs({ guest: false, clips: 'loading', wanted }))
    expect(playerTabs({ guest: false, clips: 'loading', wanted: null }).map((t) => t.key)).not.toContain('highlights')
    expect(wants('highlights')).toBe('highlights')
  })

  it('the address keeps the league and drops ?tab= on Overview', () => {
    expect(tabHref('/app/players/p1', '?league=L1', 'stats')).toBe('/app/players/p1?league=L1&tab=stats')
    expect(tabHref('/app/players/p1', '?league=L1&tab=stats', 'overview')).toBe('/app/players/p1?league=L1')
    expect(tabHref('/players/p1', '?tab=log', 'overview')).toBe('/players/p1')
  })

  it('a tab replaces the history entry, so Back leaves the page', () => {
    const history = { replaceState: vi.fn(), pushState: vi.fn() }
    keepTabInAddress(history, { pathname: '/players/p1', search: '' }, 'log')
    expect(history.replaceState).toHaveBeenCalledExactlyOnceWith(null, '', '/players/p1?tab=log')
    expect(history.pushState).not.toHaveBeenCalled()
  })

  it('the scoring picker is there where it changes something', () => {
    for (const tab of ['overview', 'stats', 'log', 'ranks']) expect(page({ initialTab: tab })).toContain('data-core-scoring')
    for (const tab of ['highlights', 'news']) expect(page({ initialTab: tab })).not.toContain('data-core-scoring')
  })
})

describe('Overview', () => {
  it('tiles, this week, key stats, the next four weeks and his profile', () => {
    const out = page()
    expect(out).toContain('data-core-tile="proj"')
    expect([...out.matchAll(/data-core-tile="([^"]+)"/g)].map((m) => m[1])).toEqual(['pos-rank', 'overall-rank', 'avg', 'total', 'proj'])
    expect(out).toContain('>RB3<')
    expect(out).toContain('data-this-week="game"')
    expect(out).toContain('data-key-stats="primary"')
    // Week 3 is "This week", so the list starts after it. Week 7 is his bye.
    expect([...out.matchAll(/data-upcoming-week="(\d+)"/g)].map((m) => m[1])).toEqual(['4', '5', '6', '7'])
    expect(out).toMatch(/data-upcoming-week="7".*?Bye/)
    expect(out).toMatch(/data-upcoming-week="4".*?@ LAR.*?2nd vs RB/)
    for (const fact of ["5'11\"", '215 lb', '26', 'Texas', '2023 · Rd 1, Pick 8', '3 yr', '#20', 'Week 7']) expect(out).toContain(`>${fact}<`)
  })

  it('signed out: the same tiles without the projection', () => {
    expect([...guest().matchAll(/data-core-tile="([^"]+)"/g)].map((m) => m[1])).toEqual(['pos-rank', 'overall-rank', 'avg', 'total'])
  })

  it('his status is in the header, never a second time in his profile', () => {
    const status = (s: string) => page({}, client({ who: player({ status: s }) }))
    for (const s of ['Practice Squad', 'Active', 'Questionable']) expect(status(s)).toMatch(/data-health=/)
    for (const s of ['Practice Squad', 'Active', 'Questionable']) expect(status(s)).not.toMatch(/>Status</)
  })

  it('numbers that failed to load say so, with Retry', () => {
    const qc = client()
    qc.removeQueries({ queryKey: ['player-core-stats'] })
    fail(qc, playerCoreStatsKey('p1', { kind: 'system', system: 'espn_standard' }))
    const out = page({}, qc)
    expect(out).toContain('Couldn’t load his numbers.')
    expect(out).toContain('Retry')
    expect(out).not.toContain('data-stats-strip')
  })
})

describe('Stats', () => {
  it('one row a season, newest first, with his rank and box stats', () => {
    const out = page({ initialTab: 'stats' })
    expect(row(out, '2026')!.slice(0, 7)).toEqual(['2026', '2', '30.4', '15.2', 'RB3', '40', '210'])
    expect(row(out, '2025')!.slice(0, 7)).toEqual(['2025', '2', '21.0', '10.5', 'RB17', '25', '150'])
    expect(out.indexOf('data-row="2026"')).toBeLessThan(out.indexOf('data-row="2025"'))
    expect(out).not.toContain('Stats go back')
  })

  it('says so when the week being played is in the total, and only then', () => {
    const live = { ...CORE, total_points: 35.4 }
    const said = '2026 points include Week 3. Games and average count finished weeks.'
    expect(liveWeekNote(live, [{ week: 3 }])).toBe(said)
    expect(liveWeekNote(CORE, [{ week: 3 }])).toBeNull()
    // A game in what is now his bye week: not the week being played.
    expect(liveWeekNote(live, [{ week: 2 }])).toBeNull()
    expect(liveWeekNote({ ...live, week: null }, [{ week: 3 }])).toBeNull()
    const qc = client({ core: live })
    qc.setQueryData(playerStatsKeys.detail('p1'), { ...stats(player()), gameLog: [{ week: 3 }] })
    expect(page({ initialTab: 'stats' }, qc)).toContain(said)
    expect(page({ initialTab: 'ranks' }, qc)).toContain(said)
    expect(page({ initialTab: 'overview' }, qc)).toContain('2026 points include Week 3. Average and key stats count finished weeks.')
    expect(page({ initialTab: 'ranks' })).not.toContain('points include')
    expect(page({ initialTab: 'overview' })).not.toContain('points include')
  })

  it('season cards with nothing in them are left out, the whole section too', () => {
    const out = page({ initialTab: 'stats' })
    expect(out).toContain('2026 projected')
    expect(out).not.toContain('2025 season')
    const qc = client({ who: player({ team: null }) })
    const empty = stats(player())
    empty.seasons.current.gamesPlayed = 0
    qc.setQueryData(playerStatsKeys.detail('p1'), empty)
    expect(page({ initialTab: 'stats' }, qc)).not.toContain('Season totals')
  })

  it('says how far back we go only for someone who started earlier', () => {
    expect(page({ initialTab: 'stats' }, client({ who: player({ draft_year: 2019 }) }))).toContain('Stats go back to 2022.')
    expect(startedBeforeStats({ draft_year: null, experience_years: 5 })).toBe(true)
    expect(startedBeforeStats({ draft_year: null, experience_years: 4 })).toBe(false)
    expect(startedBeforeStats({ draft_year: null, experience_years: 0 })).toBe(false)
  })

  it('the public HTML holds the career table and this season with another tab open', () => {
    const out = guest()
    expect(openIn(out)).toBe('Overview')
    expect(row(out, '2026')!.slice(0, 5)).toEqual(['2026', '2', '30.4', '15.2', 'RB3'])
    expect(row(out, '2025')!.slice(0, 4)).toEqual(['2025', '2', '21.0', '10.5'])
  })

  it('unseen, it does not ask for the past ranks', () => {
    const qc = client({ core: GUEST_CORE, ranks: null })
    page({ surface: 'public' }, qc)
    expect(qc.getQueryCache().find({ queryKey: playerSeasonRanksKey('p1', 'espn_standard') })?.options).toMatchObject({ enabled: false })
  })
})

describe('Game log', () => {
  it('this season: opponent and rank, projection, points, box line, kickoff and bye', () => {
    const out = page({ initialTab: 'log' })
    expect(row(out, '1')!.slice(0, 6)).toEqual(['1', 'vs PHI', '14.0', '18.2', '22', '122'])
    expect(row(out, '3')!.slice(0, 4)).toEqual(['3 (this week)', 'vs SEA3rd', '13.7', 'Sun 1:00 PM'])
    expect(row(out, '7')![1]).toBe('Bye')
    expect(count(out, 'data-current="true"')).toBe(1)
    expect(out).toMatch(/aria-pressed="true"[^>]*>2026</)
    expect(out).toMatch(/aria-pressed="false"[^>]*>2025</)
  })

  it('signed out: no projection column', () => {
    const out = guest({ initialTab: 'log' })
    const log = out.slice(out.indexOf('aria-label="2026 game log"'))
    expect(log).not.toContain('>Proj<')
    expect(row(log, '1')!.slice(0, 3)).toEqual(['1', 'vs PHI', '18.2'])
  })
})

describe('Ranks', () => {
  it('this season by scoring, past seasons, then draft value', () => {
    const out = page({ initialTab: 'ranks' })
    expect(row(out, 'espn_standard')).toEqual(['ESPN Standard', 'RB3', '#11', '30.4', '15.2'])
    expect(row(out, 'ppr')![1]).toBe('RB5')
    expect(row(out, '2025')).toEqual(['2025', 'RB17', '#88', '21.0', '10.5'])
    expect(out).toContain('data-draft-cell="adp"')
    // The points and overall rank are in the table: not a second time below.
    expect(out).not.toContain('data-draft-cell="total"')
  })

  it('no games: dashes, and one line that says why', () => {
    const out = page({ initialTab: 'ranks' }, client({ core: NO_CORE, lines: [], ranks: NO_RANKS }))
    expect(row(out, 'espn_standard')!.slice(1)).toEqual(['–', '–', '–', '–'])
    expect(count(out, 'No games in 2026 yet, so he isn’t ranked.')).toBe(1)
  })

  it('a failed read says so', () => {
    const qc = client({ ranks: null })
    fail(qc, playerSeasonRanksKey('p1', 'espn_standard'))
    const out = page({ initialTab: 'ranks' }, qc)
    expect(out).toContain('Couldn’t load his ranks.')
    expect(out).toContain('Retry')
  })
})

describe('Highlights and News', () => {
  it('every clip, without his name or a second Back', () => {
    const out = page({ initialTab: 'highlights' })
    expect(out).toMatch(/data-highlights-group="videos"/)
    expect(count(out, 'data-page-back')).toBe(1)
    expect(count(out, '<h1')).toBe(1)
    expect(out).toMatch(/<h2[^>]*>Highlights<\/h2>/)
  })

  it('a failed read keeps the tab, with the error and Retry', () => {
    const out = page({ initialTab: 'highlights' }, client({ clips: 'failed' }))
    expect(openIn(out)).toBe('Highlights')
    expect(out).toContain('role="alert"')
    expect(out).toContain('Retry')
  })

  it('News is the app’s own panel', () => {
    expect(page({ initialTab: 'news' })).toContain('data-news="loading"')
  })
})

describe('players who are missing something', () => {
  const all = ['overview', 'stats', 'log', 'ranks']
  const odd: Record<string, Seed> = {
    'a defense': { who: player({ full_name: 'Dallas Cowboys', position: 'DEF', height: null, weight: null, birth_date: null, college: null, experience_years: 0, jersey_number: null, draft_year: null, draft_round: null, draft_pick: null }), lines: [] },
    'a kicker': { who: player({ position: 'K' }), lines: [line(2026, 1, { fg_made: 2, fg_attempted: 2, xp_made: 3, fg_made_40_plus: 1, fg_made_50_plus: 0, xp_attempted: 3 } as Partial<ProfileStatLine>)] },
    'a rookie': { who: player({ experience_years: 0, draft_year: 2026 }), lines: LINES.slice(0, 2), ranks: { ...RANKS, seasons: RANKS.seasons.slice(0, 1) } },
    'a free agent': { who: player({ team: null, bye_week: null }) },
    'a retired player': { who: player({ team: null, bye_week: null, status: 'Inactive' }), core: NO_CORE, lines: LINES.slice(2), ranks: { ...NO_RANKS, seasons: RANKS.seasons.slice(1) } },
    'nobody’s stats': { who: player({ team: null, bye_week: null, adp: null, sos: null, auction_value: null }), core: NO_CORE, lines: [], ranks: NO_RANKS },
  }
  it.each(Object.entries(odd))('%s: every tab draws, with no stray words', (_, seed) => {
    for (const initialTab of all) {
      for (const surface of ['app', 'public'] as const) {
        const out = page({ initialTab, surface }, client(seed)).replace(/<[^>]+>/g, ' ')
        expect(out).not.toMatch(/\b(null|undefined|NaN)\b/)
      }
    }
  })

  it('a defense is not a rookie and is not named twice', () => {
    const out = page({}, client(odd['a defense']))
    expect(out).not.toContain('Rookie')
    expect(count(out.replace(/<[^>]+>/g, '|'), '|Dallas Cowboys|')).toBe(1)
  })

  it('no team: Free agent, and no schedule', () => {
    const out = page({}, client(odd['a free agent']))
    expect(out).toContain('Free agent')
    expect(out).not.toContain('data-this-week')
    expect(out).not.toContain('data-upcoming')
  })

  it('retired: only the seasons he played, and the log opens on his last', () => {
    const career = page({ initialTab: 'stats' }, client(odd['a retired player']))
    expect(row(career, '2026')).toBeNull()
    expect(row(career, '2025')).not.toBeNull()
    expect(page({ initialTab: 'log' }, client(odd['a retired player']))).toContain('aria-label="2025 game log"')
  })

  it('no stats at all: each table says so', () => {
    expect(page({ initialTab: 'stats' }, client(odd['nobody’s stats']))).toContain('No games on file yet.')
    expect(page({ initialTab: 'log' }, client(odd['nobody’s stats']))).toContain('No games on file for 2026.')
    expect(page({ initialTab: 'ranks' }, client(odd['nobody’s stats']))).toContain('Nothing on file yet.')
  })
})

describe('before his row is in', () => {
  it('loading holds the place', () => {
    expect(page({}, new QueryClient())).toContain('aria-label="Loading player"')
  })

  it('not found and could not load are different, and only one has Retry', () => {
    const missing = newClient()
    fail(missing, playerStatsKeys.detail('p1'), 'Player not found')
    const gone = page({}, missing)
    expect(gone).toContain('Player not found')
    expect(gone).not.toContain('Retry')
    const broken = newClient()
    fail(broken, playerStatsKeys.detail('p1'), 'Stats failed (500)')
    const failed = page({}, broken)
    expect(failed).toContain('Couldn’t load this player')
    expect(failed).toContain('Retry')
  })
})
