/** What the two Highlights routes answer when there is no list to give: every
 *  refusal and failure has a status, words to show, and is never cached. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GET as getClips } from './clips/route'
import { GET as getHub } from './route'

type Answer = { data: unknown[] | null; error: { code?: string; message: string } | null; count?: number }
const db = vi.hoisted(() => ({ tables: {} as Record<string, unknown> }))

/** A query that ignores its filters and answers per table. */
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from(table: string) {
      const answer = (db.tables[table] ?? { data: [], error: null, count: 0 }) as Answer
      const query: object = new Proxy({}, {
        get: (_t, key) => (key === 'then' ? (done: (a: Answer) => unknown) => Promise.resolve(answer).then(done) : () => query),
      })
      return query
    },
  }),
}))

const clips = (query: string) => getClips(new Request(`http://test/api/highlights/clips${query}`))
const player = { data: [{ id: 'p1', full_name: 'P One', position: 'WR', team: 'DEN', headshot_url: null }], error: null }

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
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('GET /api/highlights/clips', () => {
  it('400 without exactly one target, with an unknown parameter, or a bad cursor', async () => {
    for (const q of ['', '?player=', '?player=p1&team=DEN', '?player=p1&page=2', '?team=DEN&cursor=junk']) await expectRefusal(await clips(q), 400)
  })

  it('404 for an unknown player or team', async () => {
    expect(await expectRefusal(await clips('?player=nobody'), 404)).toBe('Player not found.')
    expect(await expectRefusal(await clips('?team=XYZ'), 404)).toBe('Team not found.')
  })

  it('a player with no clips is still returned, and the answer is shared for an hour', async () => {
    db.tables = { players: player }
    const response = await clips('?player=p1')
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('s-maxage=3600')
    expect(await response.json()).toEqual({
      player: { id: 'p1', name: 'P One', position: 'WR', team: 'DEN', headshotUrl: null, points: null },
      team: null,
      clips: [],
      nextCursor: null,
    })
  })

  it('accepts a team code in any case', async () => {
    expect(await (await clips('?team=den')).json()).toMatchObject({ team: 'DEN', clips: [] })
  })
})

describe('failed reads', () => {
  it('the tables are not there yet: 503 from both routes', async () => {
    const missing = { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.videos' in the schema cache" } }
    db.tables = { players: player, videos: missing }
    for (const response of [await getHub(), await clips('?player=p1'), await clips('?team=DEN')]) {
      expect(await expectRefusal(response, 503)).toBe('Highlights aren’t set up yet. Check back soon.')
    }
  })

  it('any other failure is a 500 that keeps the database’s words to itself', async () => {
    const secret = { data: null, error: { code: '57014', message: 'canceling statement due to timeout' } }
    db.tables = { videos: secret }
    for (const response of [await getHub(), await clips('?team=DEN')]) expect(await expectRefusal(response, 500)).not.toContain('statement')
    db.tables = { players: secret }
    await expectRefusal(await clips('?player=p1'), 500)
    db.tables = { nfl_games: secret }
    await expectRefusal(await getHub(), 500)
  })

  it('a failed stat read is a 500, never clips without points', async () => {
    const row = {
      youtube_id: 'aaaaaaaaaaa', title: 't', type: 'player_highlights', thumbnail_url: 'https://x', duration_s: 1, is_short: false,
      published_at: '2026-12-21T12:00:00+00:00', season: 2026, week: 15, game_id: null,
      source: { label: 'NFL', kind: 'nfl' }, players: [{ focus: 'featured', player: player.data[0] }],
    }
    db.tables = { videos: { data: [row], error: null }, player_stats: { data: null, error: { message: 'boom' } } }
    await expectRefusal(await clips('?team=DEN'), 500)
  })

  it('missing settings are a 500', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '')
    await expectRefusal(await getHub(), 500)
  })

  it('nothing indexed is a 200 with a null week', async () => {
    db.tables = { nfl_games: { data: [{ season: 2026 }], error: null } }
    const response = await getHub()
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ season: 2026, week: null, hero: null, newest: [] })
  })
})
