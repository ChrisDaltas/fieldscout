/** What the three Highlights routes answer when there is no list to give: every
 *  refusal and failure has a status, words to show, and is never cached. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GET as getClips } from './clips/route'
import { GET as getMine } from './mine/route'
import { GET as getPage } from './route'

type Answer = { data: unknown[] | null; error: { code?: string; message: string } | null; count?: number }
const db = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, user: null as { id: string } | null }))

/** A query that ignores its filters and answers per table. */
const client = vi.hoisted(() => () => ({
  auth: { getUser: async () => ({ data: { user: db.user } }) },
  from(table: string) {
    const answer = (db.tables[table] ?? { data: [], error: null, count: 0 }) as Answer
    const query: object = new Proxy({}, {
      get: (_t, key) => (key === 'then' ? (done: (a: Answer) => unknown) => Promise.resolve(answer).then(done) : () => query),
    })
    return query
  },
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: client }))
vi.mock('@/lib/supabase/server', () => ({ createServerClient: async () => client() }))

const clips = (query: string) => getClips(new Request(`http://test/api/highlights/clips${query}`))
const player = { data: [{ id: 'p1', full_name: 'P One', position: 'WR', team: 'DEN', headshot_url: null, experience_years: 0 }], error: null }

async function expectRefusal(response: Response, status: number) {
  expect(response.status).toBe(status)
  expect(response.headers.get('cache-control')).toBe('no-store')
  const body = (await response.json()) as { error: unknown }
  expect(Object.keys(body)).toEqual(['error'])
  expect(typeof body.error).toBe('string')
  return body.error as string
}

beforeEach(() => {
  db.tables = {}
  db.user = null
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('GET /api/highlights/clips', () => {
  it('400 without a side and exactly one target, with an unknown parameter, or a bad cursor', async () => {
    for (const q of [
      '', '?player=p1', '?side=both&player=p1', '?side=videos', '?side=videos&player=', '?side=videos&player=p1&team=DEN',
      '?side=videos&player=p1&page=2', '?side=videos&team=DEN&cursor=junk',
    ]) await expectRefusal(await clips(q), 400)
  })

  it('404 for an unknown player or team', async () => {
    expect(await expectRefusal(await clips('?side=videos&player=nobody'), 404)).toBe('Player not found.')
    expect(await expectRefusal(await clips('?side=videos&team=XYZ'), 404)).toBe('Team not found.')
  })

  it('a player with no clips is still returned, and the answer is shared for an hour', async () => {
    db.tables = { players: player }
    const response = await clips('?side=videos&player=p1')
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('s-maxage=3600')
    expect(await response.json()).toEqual({
      player: { id: 'p1', name: 'P One', position: 'WR', team: 'DEN', headshotUrl: null, points: null },
      team: null,
      clips: [],
      college: [],
      nextCursor: null,
    })
  })

  it('a rookie’s college videos come with the first page of his Videos side only', async () => {
    const row = (id: string, over: object) => ({
      youtube_id: id, title: 'Best plays', type: 'player_highlights', thumbnail_url: 'https://x', duration_s: 1, is_short: false,
      published_at: '2026-01-21T12:00:00+00:00', season: null, week: null, game_id: null, college: true,
      source: { key: 'acc', label: 'ACC', kind: 'college' }, players: [{ focus: 'featured', player: player.data[0] }], ...over,
    })
    db.tables = { players: player, videos: { data: [row('ccccccccccc', {}), row('nnnnnnnnnnn', { college: false })], error: null } }
    const cursor = Buffer.from(JSON.stringify({ side: 'videos', at: '2026-12-21T12:00:00+00:00', id: 'zzzzzzzzzzz' })).toString('base64url')
    const read = async (q: string) => {
      const body = (await (await clips(q)).json()) as { clips: { youtubeId: string }[]; college: { youtubeId: string }[] }
      return [body.clips.map((c) => c.youtubeId), body.college.map((c) => c.youtubeId)]
    }
    expect(await read('?side=videos&player=p1')).toEqual([['nnnnnnnnnnn'], ['ccccccccccc']])
    expect(await read(`?side=videos&player=p1&cursor=${cursor}`)).toEqual([['nnnnnnnnnnn'], []])
    expect((await read('?side=reels&player=p1'))[1]).toEqual([])
    expect(await read('?side=videos&team=DEN')).toEqual([['nnnnnnnnnnn'], []])
  })

  it('accepts a team code in any case', async () => {
    expect(await (await clips('?side=videos&team=den')).json()).toMatchObject({ team: 'DEN', clips: [] })
  })
})

describe('failed reads', () => {
  it('the tables are not there yet: 503 from every route', async () => {
    const missing = { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.videos' in the schema cache" } }
    db.tables = { players: player, videos: missing }
    db.user = { id: 'u1' }
    for (const response of [await getPage(), await getMine(), await clips('?side=videos&player=p1'), await clips('?side=videos&team=DEN')]) {
      expect(await expectRefusal(response, 503)).toBe('Highlights aren’t set up yet. Check back soon.')
    }
  })

  it('any other failure is a 500 that keeps the database’s words to itself', async () => {
    const secret = { data: null, error: { code: '57014', message: 'canceling statement due to timeout' } }
    db.tables = { videos: secret }
    for (const response of [await getPage(), await clips('?side=videos&team=DEN')]) expect(await expectRefusal(response, 500)).not.toContain('statement')
    db.tables = { players: secret }
    await expectRefusal(await clips('?side=videos&player=p1'), 500)
    db.tables = { nfl_games: secret }
    await expectRefusal(await getPage(), 500)
  })

  it('a failed stat read is a 500, never clips without points', async () => {
    const row = {
      youtube_id: 'aaaaaaaaaaa', title: 'Best plays', type: 'player_highlights', thumbnail_url: 'https://x', duration_s: 1, is_short: false,
      published_at: '2026-12-21T12:00:00+00:00', season: 2026, week: 15, game_id: null, college: false,
      source: { key: 'nfl', label: 'NFL', kind: 'nfl' }, players: [{ focus: 'featured', player: player.data[0] }],
    }
    db.tables = { videos: { data: [row], error: null }, player_stats: { data: null, error: { message: 'boom' } } }
    await expectRefusal(await clips('?side=videos&team=DEN'), 500)
  })

  it('missing settings are a 500', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '')
    await expectRefusal(await getPage(), 500)
  })

  it('nothing indexed is a 200 with a null week', async () => {
    db.tables = { nfl_games: { data: [{ season: 2026 }], error: null } }
    const response = await getPage()
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ season: 2026, week: null, videos: { bestPlays: [], newest: [] }, reels: { quickClips: [], newest: [] } })
  })
})

describe('waiver adds', () => {
  const week = {
    videos: { data: [{ youtube_id: 'aaaaaaaaaaa', title: 'Best plays', type: 'player_highlights', thumbnail_url: 'https://x', duration_s: 1, is_short: true, published_at: '2026-12-21T12:00:00+00:00', season: 2026, week: 15, game_id: null, college: false, source: { key: 'den', label: 'D', kind: 'team' }, players: [] }], error: null },
    nfl_games: { data: [{ id: 'g', season: 2026, week: 15, home_team: 'DEN', away_team: 'KC', home_score: 0, away_score: 0, kickoff_at: '2026-12-20T18:00:00Z', status: 'final', operator_hold: null }], error: null },
  }

  it('the table is not there yet: an empty row, and the page still answers', async () => {
    for (const error of [
      { code: 'PGRST205', message: "Could not find the table 'public.highlight_waiver_adds' in the schema cache" },
      { code: '42P01', message: 'relation "public.highlight_waiver_adds" does not exist' },
    ]) {
      db.tables = { ...week, highlight_waiver_adds: { data: null, error } }
      const response = await getPage()
      expect(response.status).toBe(200)
      expect(await response.json()).toMatchObject({ week: 15, videos: { waiver: [] }, reels: { waiver: [], quickClips: [{ youtubeId: 'aaaaaaaaaaa' }] } })
    }
  })

  it('any other failure is a 500', async () => {
    db.tables = { ...week, highlight_waiver_adds: { data: null, error: { code: '42501', message: 'permission denied' } } }
    await expectRefusal(await getPage(), 500)
  })
})

describe('GET /api/highlights/mine', () => {
  it('401 signed out', async () => {
    expect(await expectRefusal(await getMine(), 401)).toBe('Sign in to see your players.')
  })

  it('no team: says so, and no cache keeps the answer', async () => {
    db.user = { id: 'u1' }
    const response = await getMine()
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(await response.json()).toEqual({ week: null, hasTeam: false, videos: [], reels: [] })
  })

  it('a failed seat or roster read is a 500, never "no team"', async () => {
    db.user = { id: 'u1' }
    const boom = { data: null, error: { message: 'boom' } }
    db.tables = { league_members: boom }
    await expectRefusal(await getMine(), 500)
    db.tables = { league_members: { data: [{ id: 'm', team_id: 't' }], error: null }, league_rosters: boom }
    await expectRefusal(await getMine(), 500)
  })
})
