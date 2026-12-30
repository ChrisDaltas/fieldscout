import { createClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { VirtualClock } from '@/lib/leagues/time/virtual-clock'
import type { Database } from '@/types/database'

import type { CollegeChannel } from './college-channels'
import { ingestHighlights } from './ingest'
import { ingestCollege } from './ingest-college'
import { FakeReader, testChannel, testVideo } from './ingest-fake'
import { rematchHighlights } from './ingest-rematch'

/**
 * College videos against the local stack: what the yearly run writes, and that
 * the weekly run and --rematch leave it as it is. Season 2098, ids starting
 * 'hl9a'; every run is limited to this file's own two channels.
 */
const LOCAL_URL = process.env.SUPABASE_LOCAL_URL ?? 'http://127.0.0.1:54321'
const SERVICE_KEY =
  process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(LOCAL_URL)) throw new Error('local stack only')
const db = createClient<Database>(LOCAL_URL, SERVICE_KEY, { auth: { persistSession: false } })

const BIG = { ...testChannel('hl9a-big', null, 'HL9A Big'), kind: 'college', footballOnly: true, school: null } as CollegeChannel
const BILLS = testChannel('hl9a-buf', 'BUF', 'HL9A Bills')
const channels = [BIG, BILLS]
const keys = channels.map((c) => c.key)
const PLAYERS = [
  { id: 'hl9a-qb', full_name: 'Zebulon Quartermain', position: 'QB', team: 'BUF', college: 'Utah', experience_years: 0 },
  { id: 'hl9a-wr', full_name: 'Thaddeus Winterbourne', position: 'WR', team: 'BUF', college: 'Iowa', experience_years: 0 },
]
const GAME = { id: 'hl9a-g15', season: 2098, week: 15, home_team: 'BUF', away_team: 'CHI', kickoff_at: '2098-12-15T18:00:00Z' }
const id = (s: string) => `hl9a-${s}`.padEnd(11, '_')

const clock = new VirtualClock(new Date('2098-12-16T15:00:00Z'))
const reader = new FakeReader()
const load = () => ingestCollege({ db, time: clock, reader, channels })
const weekly = (since?: string) => ingestHighlights({ db, time: clock, reader, channels: [BILLS, BIG], since })

async function must<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data ?? []) as NonNullable<T>
}
async function cleanup() {
  await must(db.from('videos').delete().in('source_key', keys))
  await must(db.from('video_sources').delete().in('key', keys))
  await must(db.from('nfl_games').delete().eq('id', GAME.id))
  await must(db.from('players').delete().in('id', PLAYERS.map((p) => p.id)))
}
/** Everything but the time of the last check. */
async function snapshot() {
  const videos = await must(db.from('videos').select('*').in('source_key', keys).order('youtube_id'))
  const ids = videos.map((v) => v.youtube_id)
  return {
    videos: videos.map((v) => ({ ...v, last_checked_at: null })),
    players: await must(db.from('video_players').select('video_id, player_id, focus, rule').in('video_id', ids).order('video_id').order('player_id')),
    teams: await must(db.from('video_teams').select('video_id').in('video_id', ids)),
  }
}

beforeAll(async () => {
  await cleanup()
  await must(db.from('players').insert(PLAYERS))
  await must(db.from('nfl_games').insert(GAME))
  reader.videos = [
    testVideo(BIG, 'hl9a-c1', 'Zebulon Quartermain Highlights | Utah Football', '2097-11-01T00:00:00Z'),
    testVideo(BIG, 'hl9a-c2', 'Zebulon Quartermain & Thaddeus Winterbourne | 2097 Top Plays', '2097-12-01T00:00:00Z'),
    // Says "highlights", so the weekly rules would store it as an NFL clip.
    testVideo(BILLS, 'hl9a-t1', 'Zebulon Quartermain College Highlights', '2098-04-25T00:00:00Z'),
  ]
})
afterAll(cleanup)

describe('college videos against the local stack', () => {
  it('writes the channels, the videos and their players, with no season, week, game or team', async () => {
    expect(await load()).toMatchObject({ outcome: 'ok', season: 2098, totals: { new: 3, known: 0 } })
    const s = await snapshot()
    expect(s.videos.map((v) => [v.youtube_id, v.source_key])).toEqual([[id('c1'), 'hl9a-big'], [id('c2'), 'hl9a-big'], [id('t1'), 'hl9a-buf']])
    for (const v of s.videos) expect(v).toMatchObject({ college: true, season: null, week: null, game_id: null, is_short: false, type: 'player_highlights', hidden_at: null })
    expect(s.players.map((p) => [p.video_id, p.player_id, p.focus, p.rule])).toEqual([
      [id('c1'), 'hl9a-qb', 'featured', 'college_name'], [id('c2'), 'hl9a-qb', 'appears', 'football'],
      [id('c2'), 'hl9a-wr', 'appears', 'football'], [id('t1'), 'hl9a-qb', 'featured', 'nfl'],
    ])
    expect(s.teams).toEqual([])
    expect(await must(db.from('video_sources').select('key, kind, nfl_team, last_published_at').in('key', keys).order('key'))).toEqual([
      { key: 'hl9a-big', kind: 'college', nfl_team: null, last_published_at: null },
      { key: 'hl9a-buf', kind: 'team', nfl_team: 'BUF', last_published_at: null },
    ])
  })

  it('running again changes nothing, and a hidden video stays hidden', async () => {
    await must(db.from('videos').update({ hidden_at: '2098-12-16T00:00:00Z' }).eq('youtube_id', id('c2')))
    const before = await snapshot()
    expect((await load()).totals).toMatchObject({ new: 0, known: 3 })
    expect(await snapshot()).toEqual(before)
  })

  it('does not take over a video already stored as an NFL clip, or drop another run’s rows', async () => {
    const nfl = { youtube_id: id('nfl'), source_key: BIG.key, title: 'Zebulon Quartermain Highlights', type: 'player_highlights', thumbnail_url: 'https://x/y.jpg', published_at: '2097-11-02T00:00:00Z', season: 2098, week: 15, last_checked_at: '2098-12-16T15:00:00Z' }
    const lastYear = { ...nfl, youtube_id: id('old'), season: null, week: null, college: true }
    await must(db.from('videos').insert(nfl))
    await must(db.from('videos').insert(lastYear))
    reader.videos.push(testVideo(BIG, 'hl9a-nfl', 'Zebulon Quartermain Highlights', nfl.published_at))
    const before = await snapshot()
    expect((await load()).totals).toMatchObject({ new: 0, known: 3, dropped: 1 })
    expect(await snapshot()).toEqual(before)
    reader.videos.pop()
    await must(db.from('videos').delete().in('youtube_id', [nfl.youtube_id, lastYear.youtube_id]))
  })

  it('--rematch does not read them', async () => {
    const before = await snapshot()
    expect(await rematchHighlights({ db, time: clock, channels })).toMatchObject({ clips: 0, kept: 0, dropped: 0, otherSeasons: 0 })
    expect(await snapshot()).toEqual(before)
  })

  it('the weekly run meets one among a team’s uploads, stores the rest of the batch and leaves it alone', async () => {
    reader.videos.push(testVideo(BILLS, 'hl9a-w1', 'Zebulon Quartermain touchdown | Week 15', '2098-12-15T22:00:00Z'))
    const before = await snapshot()
    const r = await weekly('2098-04-01T00:00:00Z')
    expect(r.sources.find((s) => s.key === BILLS.key)).toMatchObject({ status: 'read', new: 1, dropped: 1, droppedBy: { college_video: 1 } })
    const after = await snapshot()
    expect(after.videos.filter((v) => v.college)).toEqual(before.videos)
    expect(after.players.filter((p) => p.video_id !== id('w1'))).toEqual(before.players)
  })

  it('the weekly re-check refreshes them, and deletes the one YouTube says is gone', async () => {
    clock.advanceBy(7 * 24 * 60 * 60 * 1000)
    reader.videos = reader.videos.filter((v) => v.youtubeId !== id('c1'))
    reader.videos.find((v) => v.youtubeId === id('t1'))!.title = 'Quartermain at Utah'
    expect((await weekly()).recheck).toMatchObject({ due: 4, checked: 4, updated: 1, gone: 1, error: null })
    const rows = await must(db.from('videos').select('youtube_id, title, last_checked_at').eq('college', true).in('source_key', keys).order('youtube_id'))
    expect(rows.map((v) => [v.youtube_id, Date.parse(v.last_checked_at)])).toEqual([[id('c2'), clock.now().getTime()], [id('t1'), clock.now().getTime()]])
    expect(rows[1]?.title).toBe('Quartermain at Utah')
  })
})
