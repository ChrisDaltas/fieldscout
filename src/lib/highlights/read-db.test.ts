/**
 * The Highlights reads over the local stack: as a signed-out visitor, and as
 * two people in one league.
 *
 * Pinned: a hidden, removed, 28-days-unchecked or switched-off clip reaches
 * neither route; paging has no gap or repeat, with clips sharing an instant;
 * videos come before reels; the week falls back until the newest
 * finished one has a clip; points are the clip's own week's; "your players"
 * never shows anybody else's roster; a college video reaches a rookie's own
 * list and cards and nothing else.
 *
 * Season 2096, ids 'hl7b…'; exactly those rows are deleted before and after.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { GET as getClips } from '@/app/api/highlights/clips/route'
import { GET as getPage } from '@/app/api/highlights/route'
import type { Database } from '@/types/database'

import { loadPage } from './read'
import { loadMine } from './read-mine'
import type { HighlightsList, HighlightsPage } from './types'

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

const PEOPLE = ['a', 'b', 'out'] as const
type Person = (typeof PEOPLE)[number]
const login = (who: Person) => ({ email: `hl7b-${who}@fieldscout.test`, password: 'hl7b-local-pass-1' })
const ids = {} as Record<Person, string>
const clients = {} as Record<Person, SupabaseClient<Database>>
/** Channels the ingest had not added yet; ours to delete. */
let addedSources: string[] = []

/** 'hl7b' + 7 = a YouTube id's 11 characters. */
const vid = (name: string) => `hl7b${name.padEnd(7, '_')}`
const FRESH = new Date().toISOString()
const STALE = new Date(Date.now() - 29 * 86_400_000).toISOString()

const video = (name: string, week: number, over: Partial<VideoInsert> = {}): VideoInsert => ({
  youtube_id: vid(name),
  source_key: 'den',
  is_short: true,
  title: `Best plays ${name}`,
  type: 'player_highlights',
  thumbnail_url: 'https://i.ytimg.com/x.jpg',
  published_at: '2096-10-20T12:00:00Z',
  season: SEASON,
  week,
  last_checked_at: FRESH,
  ...over,
})

const COLLEGE = { college: true, is_short: false, season: null, week: null, title: 'HL7B 2096 NFL Draft Tape' }
const UNSEEN = ['hidden', 'removed', 'stale', 'off'].map(vid)
/** 30 featured clips, 10 to an instant, then 25 he only appears in, all newer.
 *  Of every four, the second is a longer video and the fourth an NFL Short,
 *  which opens YouTube. */
const FEATURED = Array.from({ length: 30 }, (_, i) => `f${String(i).padStart(2, '0')}`)
const APPEARS = Array.from({ length: 25 }, (_, i) => `a${String(i).padStart(2, '0')}`)

const opensYouTube = (i: number) => (i % 4 === 1 ? { is_short: false } : i % 4 === 3 ? { source_key: 'nfl' } : {})

async function must(work: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await work
  if (error) throw new Error(error.message)
}

async function cleanup() {
  const { data: leagues, error } = await service.from('leagues').select('id').like('name', 'hl7b%')
  if (error) throw new Error(error.message)
  const leagueIds = leagues.map((l) => l.id)
  await must(service.from('leagues').update({ deleted_at: null }).in('id', leagueIds))
  for (const table of ['league_rosters', 'league_members', 'teams'] as const) await must(service.from(table).delete().in('league_id', leagueIds))
  await must(service.from('leagues').delete().in('id', leagueIds))
  const { data: people } = await service.from('profiles').select('id').in('username', PEOPLE.map((p) => `hl7b_${p}`))
  for (const { id } of people ?? []) await must(service.auth.admin.deleteUser(id))
  await must(service.from('videos').delete().like('youtube_id', 'hl7b%'))
  await must(service.from('video_sources').delete().like('key', 'hl7b-%'))
  await must(service.from('video_sources').delete().in('key', addedSources))
  await must(service.from('player_stats').delete().like('player_id', 'hl7b-%'))
  await must(service.from('nfl_games').delete().like('id', 'hl7b-%'))
  await must(service.from('players').delete().like('id', 'hl7b-%'))
}

/** A league with one team per person; each team holds the players named. */
async function league(name: string, season: number, rosters: Partial<Record<Person, string[]>>): Promise<string> {
  const { data, error } = await service.from('leagues').insert({ name: `hl7b ${name}`, owner_id: ids.a, season }).select('id').single()
  if (error) throw new Error(error.message)
  for (const [who, players] of Object.entries(rosters) as [Person, string[]][]) {
    const team = await service.from('teams').insert({ name: `hl7b ${who}`, owner_id: ids[who], league_id: data.id }).select('id').single()
    if (team.error) throw new Error(team.error.message)
    await must(service.from('league_members').insert({ league_id: data.id, user_id: ids[who], team_id: team.data.id, role: who === 'a' ? 'commissioner' : 'manager' }))
    if (players.length > 0) await must(service.from('league_rosters').insert(players.map((player_id) => ({ league_id: data.id, team_id: team.data.id, player_id }))))
  }
  return data.id
}

beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', LOCAL_URL)
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', LOCAL_ANON_KEY)
  await cleanup()
  await must(
    service.from('players').insert([
      { id: 'hl7b-wr', full_name: 'HL7B Wr', position: 'WR', team: 'DEN' },
      { id: 'hl7b-rb', full_name: 'HL7B Rb', position: 'RB', team: 'DEN' },
      { id: 'hl7b-te', full_name: 'HL7B Te', position: 'TE', team: 'KC' },
      { id: 'hl7b-none', full_name: 'HL7B Noclips', position: 'TE', team: 'DEN' },
      { id: 'hl7b-rook', full_name: 'HL7B Rookie', position: 'TE', team: 'DEN', experience_years: 0 },
      { id: 'hl7b-vet', full_name: 'HL7B Veteran', position: 'TE', team: 'DEN', experience_years: 1 },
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
        id: `hl7b-g${week}`,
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
      { player_id: 'hl7b-wr', season: SEASON, week: 1, receiving_yards: 100 }, // 10
      { player_id: 'hl7b-wr', season: SEASON, week: 2, receiving_yards: 50, receiving_tds: 1 }, // 11
      { player_id: 'hl7b-rb', season: SEASON, week: 2, rush_yards: 200 }, // 20
    ]),
  )
  const source = (key: string, n: number, over: object = {}) => ({
    key,
    youtube_channel_id: `UChl7b${String(n).padEnd(18, '0')}`,
    uploads_playlist_id: `UUhl7b${String(n).padEnd(18, '0')}`,
    kind: 'team',
    nfl_team: 'DEN' as string | null,
    label: `HL7B ${key}`,
    ...over,
  })
  const { data: added, error } = await service
    .from('video_sources')
    .upsert([source('den', 1), source('nfl', 2, { kind: 'nfl', nfl_team: null })], { onConflict: 'key', ignoreDuplicates: true })
    .select('key')
  if (error) throw new Error(error.message)
  addedSources = added.map((s) => s.key)
  await must(service.from('video_sources').insert(source('hl7b-off', 3, { is_active: false })))
  await must(
    service.from('videos').insert([
      video('rb', 2, { game_id: 'hl7b-g2' }),
      // Newer than everything and tied to the best week, so a leak would show first.
      video('hidden', 2, { hidden_at: FRESH, published_at: '2096-12-01T00:00:00Z' }),
      video('removed', 2, { removed_at: FRESH, published_at: '2096-12-01T00:00:00Z' }),
      video('stale', 2, { last_checked_at: STALE, published_at: '2096-12-01T00:00:00Z' }),
      video('off', 2, { source_key: 'hl7b-off', published_at: '2096-12-01T00:00:00Z' }),
      video('thu', 4, { published_at: '2096-11-01T00:00:00Z' }), // a week still being played
      ...FEATURED.map((n, i) => video(n, i === 0 ? 1 : 2, { published_at: `2096-10-0${1 + Math.floor(i / 10)}T12:00:00Z`, ...opensYouTube(i) })),
      ...APPEARS.map((n, i) => video(n, 2, { published_at: '2096-10-09T12:00:00Z', ...opensYouTube(i) })),
      video('te', 1),
      // Newer than everything, so a leak would show first.
      video('col1', 0, { ...COLLEGE, published_at: '2096-12-02T00:00:00Z' }),
      video('col2', 0, { ...COLLEGE, published_at: '2096-12-03T00:00:00Z' }),
    ], { defaultToNull: false }),
  )
  const tie = (video_id: string, player_id: string, focus: string) => ({ video_id, player_id, focus, confidence: 1, rule: 'test' })
  await must(
    service.from('video_players').insert([
      tie(vid('rb'), 'hl7b-rb', 'featured'),
      tie(vid('te'), 'hl7b-te', 'featured'),
      tie(vid('col1'), 'hl7b-rook', 'featured'),
      ...['hl7b-rook', 'hl7b-vet'].map((who) => tie(vid('col2'), who, 'appears')),
      ...UNSEEN.map((id) => tie(id, 'hl7b-wr', 'featured')),
      ...FEATURED.map((n) => tie(vid(n), 'hl7b-wr', 'featured')),
      ...APPEARS.map((n) => tie(vid(n), 'hl7b-wr', 'appears')),
    ]),
  )
  await must(
    service.from('video_teams').insert([...UNSEEN, ...[...FEATURED, ...APPEARS].map(vid)].map((video_id) => ({ video_id, nfl_team: 'DEN' }))),
  )
  for (const who of PEOPLE) {
    const { data, error: failed } = await service.auth.admin.createUser({ ...login(who), email_confirm: true, user_metadata: { username: `hl7b_${who}` } })
    if (failed) throw new Error(failed.message)
    ids[who] = data.user.id
    clients[who] = createClient<Database>(LOCAL_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } })
    await must(clients[who].auth.signInWithPassword(login(who)))
  }
  await league('shared', SEASON, { a: ['hl7b-wr', 'hl7b-none'], b: ['hl7b-rb'] })
  await league('second', SEASON, { a: ['hl7b-te', 'hl7b-wr'] })
  // Neither may add to anyone's players: last season's, and an archived one.
  await league('last season', SEASON - 1, { b: ['hl7b-wr'] })
  const archived = await league('archived', SEASON, { b: ['hl7b-te'] })
  await must(service.from('leagues').update({ deleted_at: FRESH }).eq('id', archived))
}, 60_000)

afterAll(async () => {
  vi.unstubAllEnvs()
  await cleanup()
})

async function walk(side: 'videos' | 'reels', query: string): Promise<{ pages: HighlightsList[]; ids: string[] }> {
  const pages: HighlightsList[] = []
  let cursor: string | null = null
  do {
    const url = `http://test/api/highlights/clips?side=${side}&${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    const response = await getClips(new Request(url))
    expect(response.status).toBe(200)
    const page = (await response.json()) as HighlightsList
    pages.push(page)
    cursor = page.nextCursor
  } while (cursor && pages.length < 20)
  return { pages, ids: pages.flatMap((p) => p.clips.map((c) => c.youtubeId)) }
}

const down = (names: readonly string[]) => [...names].reverse().map(vid)
const isVideo = (_: string, i: number) => i % 4 === 1
const isReel = (_: string, i: number) => i % 4 !== 1

describe('a player’s list', () => {
  it('each side on its own, newest first; every clip once; nothing hidden, stale or switched off', async () => {
    // The ones he only appears in are the newer ones.
    const videos = await walk('videos', 'player=hl7b-wr')
    expect(videos.ids).toEqual([...down(APPEARS.filter(isVideo)), ...down(FEATURED.filter(isVideo))])
    expect(videos.pages[0]?.player).toMatchObject({ id: 'hl7b-wr', name: 'HL7B Wr', points: null })
    const reels = await walk('reels', 'player=hl7b-wr')
    expect(reels.ids).toEqual([...down(APPEARS.filter(isReel)), ...down(FEATURED.filter(isReel))])
    expect(reels.pages.map((p) => p.clips.length)).toEqual([24, reels.ids.length - 24])
    expect([videos, reels].map(({ pages }) => [...new Set(pages.flatMap((p) => p.clips.map((c) => c.isShort)))])).toEqual([[false], [true]])
  })

  it('each clip carries its own week’s points', async () => {
    const lists = await Promise.all([walk('videos', 'player=hl7b-wr'), walk('reels', 'player=hl7b-wr')])
    const points = new Map(lists.flatMap((l) => l.pages).flatMap((p) => p.clips.map((c) => [c.youtubeId, c.featured?.points])))
    expect([points.get(vid('f00')), points.get(vid('f01'))]).toEqual([10, 11])
  })

  it('a player with no clips is still returned; an unknown one is a 404', async () => {
    const { pages, ids } = await walk('videos', 'player=hl7b-none')
    expect([pages[0]?.player?.id, ids]).toEqual(['hl7b-none', []])
    expect((await getClips(new Request('http://test/api/highlights/clips?side=videos&player=hl7b-nobody'))).status).toBe(404)
  })
})

describe('college videos', () => {
  const list = async (side: string, player: string) =>
    (await (await getClips(new Request(`http://test/api/highlights/clips?side=${side}&player=${player}`))).json()) as HighlightsList

  it('come with a rookie’s Videos side, newest first, and with nobody else’s', async () => {
    const rookie = await list('videos', 'hl7b-rook')
    expect([rookie.clips, rookie.college.map((c) => [c.youtubeId, c.college, c.week])]).toEqual([[], [[vid('col2'), true, null], [vid('col1'), true, null]]])
    const others = await Promise.all([list('reels', 'hl7b-rook'), list('videos', 'hl7b-vet'), list('videos', 'hl7b-wr')])
    expect(others.map((l) => [l.college.length, l.clips.some((c) => c.college)])).toEqual([[0, false], [0, false], [0, false]])
  })

  it('are on a rookie’s card in the waiver row, and nowhere else on the page', async () => {
    await must(service.from('highlight_waiver_adds').insert(['hl7b-rook', 'hl7b-vet'].map((player_id, i) => ({ season: SEASON, week: 2, player_id, adds: 9 - i, rank: i + 1, fetched_at: FRESH }))))
    try {
      const { videos, reels } = await loadPage(anon, { season: SEASON })
      // The one about him alone, though the shared one is newer. Denver's college
      // videos open YouTube, so the card has none to roll through.
      expect(videos.waiver.map((w) => [w.player.id, w.clip?.youtubeId, w.more.map((c) => c.youtubeId)])).toEqual([['hl7b-rook', vid('col1'), []]])
      expect(JSON.stringify([reels, { ...videos, waiver: [] }])).not.toContain('hl7bcol')
    } finally {
      await must(service.from('highlight_waiver_adds').delete().eq('season', SEASON))
    }
    expect(await (await getPage()).text()).not.toContain('hl7bcol')
  })
})

describe('a team’s list', () => {
  it.each([['videos', isVideo], ['reels', isReel]] as const)('its %s, no gap or repeat', async (side, on) => {
    const { ids } = await walk(side, 'team=DEN')
    // Other rows of the shared database may be here too.
    expect(ids.filter((id) => id.startsWith('hl7b'))).toEqual([...down(APPEARS.filter(on)), ...down(FEATURED.filter(on))])
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('the page', () => {
  it('uses the latest finished week that has clips: week 3 has none, week 4 is not over', async () => {
    const page = await loadPage(anon, { season: SEASON })
    expect([page.season, page.week]).toEqual([SEASON, 2])
    const top = ({ playersOfTheWeek: { QB, RB, WR } }: HighlightsPage['videos' | 'reels']) =>
      [...QB, ...RB, ...WR].map((c) => [c.rank, c.player.id, c.player.points, c.clip?.youtubeId, c.more.length])
    expect(top(page.reels)).toEqual([
      [1, 'hl7b-rb', 20, vid('rb'), 1],
      [1, 'hl7b-wr', 11, vid('a24'), 12],
    ])
    expect(top(page.videos)).toEqual([
      [1, 'hl7b-rb', 20, undefined, 0],
      [1, 'hl7b-wr', 11, vid('a21'), 0],
    ])
    expect(page.reels.quickClips.slice(0, 3).map((c) => c.youtubeId)).toEqual([vid('rb'), vid('a24'), vid('a22')])
    expect(page.reels.quickClips.every((c) => c.playsHere)).toBe(true)
    expect(page.reels.games.map((g) => [g.gameId, g.clips.map((c) => c.youtubeId)])).toEqual([['hl7b-g2', [vid('rb')]]])
    expect(page.videos.games.map((g) => [g.gameId, g.clips])).toEqual([['hl7b-g2', []]])
    expect(page.videos.bestPlays.map((c) => c.youtubeId)).toEqual([vid('f29')])
    expect(page.reels.newest[0]?.youtubeId).toBe(vid('thu'))
    expect(page.videos.newest[0]?.youtubeId).toBe(vid('a21'))
  })

  it('a clip that is only hidden or switched off does not make its week', async () => {
    await must(service.from('videos').update({ week: 3 }).in('youtube_id', UNSEEN))
    try {
      expect((await loadPage(anon, { season: SEASON })).week).toBe(2)
    } finally {
      await must(service.from('videos').update({ week: 2 }).in('youtube_id', UNSEEN))
    }
  })

  it('moves on once week 3 has a clip', async () => {
    await must(service.from('videos').insert(video('wk3', 3)))
    try {
      const page = await loadPage(anon, { season: SEASON })
      expect([page.week, page.reels.playersOfTheWeek.WR, page.reels.quickClips.map((c) => c.youtubeId)]).toEqual([3, [], [vid('wk3')]])
    } finally {
      await must(service.from('videos').delete().eq('youtube_id', vid('wk3')))
    }
  })

  it('the route shows none of the four, though they would be its newest', async () => {
    const response = await getPage()
    expect(response.status).toBe(200)
    const text = await response.text()
    for (const id of UNSEEN) expect(text).not.toContain(id)
    expect((JSON.parse(text) as HighlightsPage).reels.newest.map((c) => c.youtubeId)).toContain(vid('thu'))
  })
})

describe('your players', () => {
  const mine = (client: SupabaseClient<Database>) => loadMine(client, { season: SEASON })

  it('two people in one league each see only their own, across their leagues', async () => {
    const a = await mine(clients.a)
    // One card for the WR in both leagues; the TE's only clip is from the week before.
    expect([a.week, a.hasTeam, a.reels.map((c) => [c.player.id, c.clip?.playsHere]), a.videos.map((c) => c.player.id)]).toEqual([
      2, true, [['hl7b-wr', true], ['hl7b-te', true]], ['hl7b-wr'],
    ])
    const b = await mine(clients.b)
    expect([b.hasTeam, b.reels.map((c) => [c.player.id, c.player.points]), b.videos]).toEqual([true, [['hl7b-rb', 20]], []])
    // The league itself does let him read the other roster: the filter is ours.
    const { data } = await clients.b.from('league_rosters').select('player_id').eq('player_id', 'hl7b-none')
    expect(data).toHaveLength(1)
  })

  it('a rostered rookie with only a college video is listed, on the Videos side', async () => {
    const { data: team } = await service.from('league_members').select('league_id, team_id').eq('user_id', ids.b).not('team_id', 'is', null).limit(20)
    const { data: seat } = await service.from('league_rosters').select('league_id, team_id').eq('player_id', 'hl7b-rb').in('team_id', (team ?? []).flatMap((t) => t.team_id ?? [])).single()
    await must(service.from('league_rosters').insert(['hl7b-rook', 'hl7b-vet'].map((player_id) => ({ ...seat!, player_id }))))
    try {
      const b = await mine(clients.b)
      expect([b.videos.map((c) => [c.player.id, c.clip?.youtubeId]), b.reels.map((c) => c.player.id)]).toEqual([[['hl7b-rook', vid('col1')]], ['hl7b-rb']])
    } finally {
      await must(service.from('league_rosters').delete().in('player_id', ['hl7b-rook', 'hl7b-vet']))
    }
  })

  it('names no league or team of his', async () => {
    expect(JSON.stringify(await mine(clients.a))).not.toMatch(/hl7b (shared|second|a)/)
  })

  it('someone in no league has no team; a signed-out caller is refused', async () => {
    expect(await mine(clients.out)).toEqual({ week: 2, hasTeam: false, videos: [], reels: [] })
    await expect(mine(anon)).rejects.toMatchObject({ status: 401 })
  })
})
