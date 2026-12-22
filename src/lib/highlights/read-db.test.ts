/**
 * The Highlights reads over the local stack, as a signed-out visitor.
 *
 * Pinned: a hidden, removed, 28-days-unchecked or switched-off clip reaches
 * neither route; paging has no gap or repeat, with clips sharing an instant;
 * the week falls back until the newest finished one has a clip; points are the
 * clip's own week's.
 *
 * Season 2096, ids 'hl3b…'; exactly those rows are deleted before and after.
 */
import { createClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { GET as getClips } from '@/app/api/highlights/clips/route'
import { GET as getHub } from '@/app/api/highlights/route'
import type { Database } from '@/types/database'

import { loadHub } from './read'
import type { HighlightsHub, HighlightsList } from './types'

const LOCAL_URL = process.env.SUPABASE_LOCAL_URL ?? 'http://127.0.0.1:54321'
const LOCAL_ANON_KEY =
  process.env.SUPABASE_LOCAL_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
const LOCAL_SERVICE_ROLE_KEY =
  process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'

const service = createClient<Database>(LOCAL_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const anon = createClient<Database>(LOCAL_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } })
const SEASON = 2096

type VideoInsert = Database['public']['Tables']['videos']['Insert']

/** 'hl3b' + 7 = a YouTube id's 11 characters. */
const vid = (name: string) => `hl3b${name.padEnd(7, '_')}`
const FRESH = new Date().toISOString()
const STALE = new Date(Date.now() - 29 * 86_400_000).toISOString()

const video = (name: string, week: number, over: Partial<VideoInsert> = {}): VideoInsert => ({
  youtube_id: vid(name),
  source_key: 'hl3b-on',
  title: name,
  type: 'player_highlights',
  thumbnail_url: 'https://i.ytimg.com/x.jpg',
  published_at: '2096-10-20T12:00:00Z',
  season: SEASON,
  week,
  last_checked_at: FRESH,
  ...over,
})

const UNSEEN = ['hidden', 'removed', 'stale', 'off'].map(vid)
/** 30 featured clips, 10 to an instant, then 25 he only appears in, all newer. */
const FEATURED = Array.from({ length: 30 }, (_, i) => `f${String(i).padStart(2, '0')}`)
const APPEARS = Array.from({ length: 25 }, (_, i) => `a${String(i).padStart(2, '0')}`)

async function must(work: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await work
  if (error) throw new Error(error.message)
}

async function cleanup() {
  await must(service.from('videos').delete().like('youtube_id', 'hl3b%'))
  await must(service.from('video_sources').delete().like('key', 'hl3b-%'))
  await must(service.from('player_stats').delete().like('player_id', 'hl3b-%'))
  await must(service.from('nfl_games').delete().like('id', 'hl3b-%'))
  await must(service.from('players').delete().like('id', 'hl3b-%'))
}

beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', LOCAL_URL)
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', LOCAL_ANON_KEY)
  await cleanup()
  await must(
    service.from('players').insert([
      { id: 'hl3b-wr', full_name: 'HL3B Wr', position: 'WR', team: 'DEN' },
      { id: 'hl3b-rb', full_name: 'HL3B Rb', position: 'RB', team: 'DEN' },
      { id: 'hl3b-none', full_name: 'HL3B Noclips', position: 'TE', team: 'DEN' },
    ]),
  )
  await must(
    service.from('nfl_games').insert(
      [
        [1, 'final'],
        [2, 'final'],
        [3, 'final'],
        [4, 'scheduled'],
      ].map(([week, status]) => ({
        id: `hl3b-g${week}`,
        season: SEASON,
        week: Number(week),
        home_team: 'DEN',
        away_team: 'KC',
        kickoff_at: `2096-09-${10 + Number(week)}T17:00:00Z`,
        status: String(status),
      })),
    ),
  )
  await must(
    service.from('player_stats').insert([
      { player_id: 'hl3b-wr', season: SEASON, week: 1, receiving_yards: 100 }, // 10
      { player_id: 'hl3b-wr', season: SEASON, week: 2, receiving_yards: 50, receiving_tds: 1 }, // 11
      { player_id: 'hl3b-rb', season: SEASON, week: 2, rush_yards: 200 }, // 20
    ]),
  )
  await must(
    service.from('video_sources').insert(
      (['on', 'off'] as const).map((k, i) => ({
        key: `hl3b-${k}`,
        youtube_channel_id: `UChl3b${String(i).padEnd(18, '0')}`,
        uploads_playlist_id: `UUhl3b${String(i).padEnd(18, '0')}`,
        kind: 'team',
        nfl_team: 'DEN',
        label: `HL3B ${k}`,
        is_active: k === 'on',
      })),
    ),
  )
  await must(
    service.from('videos').insert([
      video('rb', 2, { game_id: 'hl3b-g2' }),
      // Newer than everything and tied to the best week, so a leak would show first.
      video('hidden', 2, { hidden_at: FRESH, published_at: '2096-12-01T00:00:00Z' }),
      video('removed', 2, { removed_at: FRESH, published_at: '2096-12-01T00:00:00Z' }),
      video('stale', 2, { last_checked_at: STALE, published_at: '2096-12-01T00:00:00Z' }),
      video('off', 2, { source_key: 'hl3b-off', published_at: '2096-12-01T00:00:00Z' }),
      video('thu', 4, { published_at: '2096-11-01T00:00:00Z' }), // a week still being played
      ...FEATURED.map((n, i) => video(n, i === 0 ? 1 : 2, { published_at: `2096-10-0${1 + Math.floor(i / 10)}T12:00:00Z` })),
      ...APPEARS.map((n) => video(n, 2, { published_at: '2096-10-09T12:00:00Z' })),
    ], { defaultToNull: false }),
  )
  const tie = (video_id: string, player_id: string, focus: string) => ({ video_id, player_id, focus, confidence: 1, rule: 'test' })
  await must(
    service.from('video_players').insert([
      tie(vid('rb'), 'hl3b-rb', 'featured'),
      ...UNSEEN.map((id) => tie(id, 'hl3b-wr', 'featured')),
      ...FEATURED.map((n) => tie(vid(n), 'hl3b-wr', 'featured')),
      ...APPEARS.map((n) => tie(vid(n), 'hl3b-wr', 'appears')),
    ]),
  )
  await must(
    service.from('video_teams').insert([...UNSEEN, ...[...FEATURED, ...APPEARS].map(vid)].map((video_id) => ({ video_id, nfl_team: 'DEN' }))),
  )
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await cleanup()
})

async function walk(query: string): Promise<{ pages: HighlightsList[]; ids: string[] }> {
  const pages: HighlightsList[] = []
  let cursor: string | null = null
  do {
    const url = `http://test/api/highlights/clips?${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    const response = await getClips(new Request(url))
    expect(response.status).toBe(200)
    const page = (await response.json()) as HighlightsList
    pages.push(page)
    cursor = page.nextCursor
  } while (cursor && pages.length < 20)
  return { pages, ids: pages.flatMap((p) => p.clips.map((c) => c.youtubeId)) }
}

const down = (names: readonly string[]) => [...names].reverse().map(vid)

describe('a player’s list', () => {
  it('featured first, then newest; every clip once; nothing hidden, stale or switched off', async () => {
    const { pages, ids } = await walk('player=hl3b-wr')
    expect(ids).toEqual([...down(FEATURED), ...down(APPEARS)])
    expect(pages.map((p) => p.clips.length)).toEqual([24, 24, 7])
    expect(pages[0]?.player).toMatchObject({ id: 'hl3b-wr', name: 'HL3B Wr', points: null })
  })

  it('each clip carries its own week’s points', async () => {
    const { pages } = await walk('player=hl3b-wr')
    const points = new Map(pages.flatMap((p) => p.clips.map((c) => [c.youtubeId, c.featured?.points])))
    expect([points.get(vid('f00')), points.get(vid('f01'))]).toEqual([10, 11])
  })

  it('a player with no clips is still returned; an unknown one is a 404', async () => {
    const { pages, ids } = await walk('player=hl3b-none')
    expect([pages[0]?.player?.id, ids]).toEqual(['hl3b-none', []])
    expect((await getClips(new Request('http://test/api/highlights/clips?player=hl3b-nobody'))).status).toBe(404)
  })
})

describe('a team’s list', () => {
  it('newest first, no gap or repeat', async () => {
    const { ids } = await walk('team=DEN')
    // Other rows of the shared database may be here too.
    expect(ids.filter((id) => id.startsWith('hl3b'))).toEqual([...down(APPEARS), ...down(FEATURED)])
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('the hub', () => {
  it('uses the latest finished week that has clips: week 3 has none, week 4 is not over', async () => {
    const hub = await loadHub(anon, { season: SEASON })
    expect([hub.season, hub.week]).toEqual([SEASON, 2])
    expect(hub.hero?.youtubeId).toBe(vid('rb'))
    expect(hub.bestPlays.map((c) => c.youtubeId)).toEqual([vid('f29')])
    expect(hub.bestPlayers.map((p) => [p.id, p.points, p.clipCount])).toEqual([
      ['hl3b-rb', 20, 1],
      ['hl3b-wr', 11, 54],
    ])
    expect(hub.games.map((g) => [g.gameId, g.clips.map((c) => c.youtubeId)])).toEqual([['hl3b-g2', [vid('rb')]]])
    expect(hub.newest[0]?.youtubeId).toBe(vid('thu'))
  })

  it('a clip that is only hidden or switched off does not make its week', async () => {
    await must(service.from('videos').update({ week: 3 }).in('youtube_id', UNSEEN))
    try {
      expect((await loadHub(anon, { season: SEASON })).week).toBe(2)
    } finally {
      await must(service.from('videos').update({ week: 2 }).in('youtube_id', UNSEEN))
    }
  })

  it('moves on once week 3 has a clip', async () => {
    await must(service.from('videos').insert(video('wk3', 3)))
    try {
      const hub = await loadHub(anon, { season: SEASON })
      expect([hub.week, hub.hero, hub.newest.some((c) => c.youtubeId === vid('wk3'))]).toEqual([3, null, true])
    } finally {
      await must(service.from('videos').delete().eq('youtube_id', vid('wk3')))
    }
  })

  it('the route shows none of the four, though they would be its newest', async () => {
    const response = await getHub()
    expect(response.status).toBe(200)
    const text = await response.text()
    for (const id of UNSEEN) expect(text).not.toContain(id)
    expect((JSON.parse(text) as HighlightsHub).newest.map((c) => c.youtubeId)).toContain(vid('thu'))
  })
})
