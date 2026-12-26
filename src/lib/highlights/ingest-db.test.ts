import { createClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { VirtualClock } from '@/lib/leagues/time/virtual-clock'
import type { Database } from '@/types/database'

import { ingestHighlights } from './ingest'
import { FakeReader, testChannel, testVideo } from './ingest-fake'

/**
 * The weekly ingest's writes against the local stack. Season 2097, ids
 * starting 'hl3a'. Every run is limited to its own two channels, so clips
 * other people put in this database are never re-checked or deleted.
 */
const LOCAL_URL = process.env.SUPABASE_LOCAL_URL ?? 'http://127.0.0.1:54321'
const SERVICE_KEY =
  process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(LOCAL_URL)) throw new Error('local stack only')
const db = createClient<Database>(LOCAL_URL, SERVICE_KEY, { auth: { persistSession: false } })

const LEAGUE = testChannel('hl3a-nfl', null, 'HL3A League')
const BILLS = testChannel('hl3a-buf', 'BUF', 'HL3A Bills')
const channels = [LEAGUE, BILLS]
const keys = channels.map((c) => c.key)
const NOW = '2097-12-24T15:00:00.000Z'
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const clock = new VirtualClock(new Date(NOW))
const reader = new FakeReader()
const run = (since?: string) => ingestHighlights({ db, time: clock, reader, channels, since })
const id = (s: string) => `hl3a-${s}`.padEnd(11, '_')

const PLAYERS = [
  { id: 'hl3a-qb', full_name: 'Zebulon Quartermain', position: 'QB', team: 'BUF' },
  { id: 'hl3a-wr', full_name: 'Thaddeus Winterbourne', position: 'WR', team: 'BUF' },
]
const GAME = { id: 'hl3a-g15', season: 2097, week: 15, home_team: 'BUF', away_team: 'CHI', kickoff_at: '2097-12-22T18:00:00Z' }

/** The rows; [] for a write that asked for none back. */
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

async function snapshot() {
  const videos = await must(db.from('videos').select('*').in('source_key', keys).order('youtube_id'))
  const ids = videos.map((v) => v.youtube_id)
  return {
    // Everything but the time of the last check.
    videos: videos.map((v) => ({ ...v, last_checked_at: null })),
    players: await must(db.from('video_players').select('*').in('video_id', ids).order('video_id').order('player_id')),
    teams: await must(db.from('video_teams').select('*').in('video_id', ids).order('video_id').order('nfl_team')),
    sources: await must(db.from('video_sources').select('*').in('key', keys).order('key')),
  }
}
const watermark = async (key: string) =>
  (await must(db.from('video_sources').select('last_published_at').eq('key', key).single())).last_published_at

beforeAll(async () => {
  await cleanup()
  await must(db.from('players').insert(PLAYERS))
  await must(db.from('nfl_games').insert(GAME))
  reader.videos = [
    testVideo(LEAGUE, 'hl3a-n1', "Zebulon Quartermain's best plays vs. Bears | Week 15", '2097-12-23T05:00:00Z'),
    testVideo(LEAGUE, 'hl3a-n2', 'Zebulon Quartermain press conference', '2097-12-23T06:00:00Z'),
    testVideo(BILLS, 'hl3a-b1', 'Bills vs. Bears Game Highlights | Week 15', '2097-12-23T07:00:00Z'),
  ]
  reader.shorts.add(id('n1'))
})
afterAll(cleanup)

describe('ingestHighlights against the local stack', () => {
  it('writes the channels, the clips and their players and teams', async () => {
    const r = await run()
    expect(r).toMatchObject({ outcome: 'ok', season: 2097, games: 1, totals: { new: 2, dropped: 1 } })
    const s = await snapshot()
    expect(s.sources.map((x) => [x.key, x.kind, x.nfl_team, x.is_active])).toEqual([
      ['hl3a-buf', 'team', 'BUF', true],
      ['hl3a-nfl', 'nfl', null, true],
    ])
    expect(s.videos).toHaveLength(2)
    expect(s.videos.find((v) => v.youtube_id === id('n1'))).toMatchObject({
      source_key: 'hl3a-nfl', type: 'player_highlights', is_short: true, duration_s: 60,
      season: 2097, week: 15, game_id: 'hl3a-g15', hidden_at: null, removed_at: null,
    })
    expect(s.players).toEqual([{ video_id: id('n1'), player_id: 'hl3a-qb', focus: 'featured', confidence: 0.98, rule: 'headline' }])
    expect(s.teams.map((t) => [t.video_id, t.nfl_team])).toEqual([[id('b1'), 'BUF'], [id('b1'), 'CHI'], [id('n1'), 'CHI']])
    expect(new Date((await watermark('hl3a-nfl'))!).toISOString()).toBe('2097-12-23T06:00:00.000Z')
  })

  it('a second run changes nothing, whether from the watermark or over the same week', async () => {
    const before = await snapshot()
    expect((await run()).nothingNew).toBe('no uploads since the last run')
    expect(await snapshot()).toEqual(before)
    expect((await run('2097-12-20T00:00:00Z')).totals).toMatchObject({ new: 0, known: 2 })
    expect(await snapshot()).toEqual(before)
  })

  it('replaces links when a title changes hands: one featured player, no stale rows', async () => {
    reader.videos[0].title = "Thaddeus Winterbourne's best plays from Zebulon Quartermain vs. Bears | Week 15"
    await run('2097-12-20T00:00:00Z')
    expect((await snapshot()).players.map((p) => [p.player_id, p.focus])).toEqual([['hl3a-qb', 'appears'], ['hl3a-wr', 'featured']])
    reader.videos[0].title = "Zebulon Quartermain's best plays vs. Bears | Week 15"
    await run('2097-12-20T00:00:00Z')
    expect((await snapshot()).players.map((p) => [p.player_id, p.focus])).toEqual([['hl3a-qb', 'featured']])
  })

  it('never switches a channel back on', async () => {
    await must(db.from('video_sources').update({ is_active: false, label: 'old name' }).eq('key', 'hl3a-buf'))
    expect((await run()).skipped).toEqual(['HL3A Bills'])
    const [buf] = (await snapshot()).sources
    expect(buf).toMatchObject({ is_active: false, label: 'HL3A Bills' })
    await must(db.from('video_sources').update({ is_active: true }).eq('key', 'hl3a-buf'))
  })

  it('a hidden clip is refreshed and read again, and stays hidden', async () => {
    await must(db.from('videos').update({ hidden_at: NOW }).eq('youtube_id', id('b1')))
    clock.advanceBy(WEEK_MS)
    reader.videos[2].title = 'Bills vs. Bears Game Highlights | NFL Week 15'
    const r = await run()
    expect(r.recheck).toEqual({ due: 2, checked: 2, updated: 1, gone: 0, expired: 0, left: 0, error: null })
    await run('2097-12-20T00:00:00Z')
    const row = await must(db.from('videos').select('*').eq('youtube_id', id('b1')).single())
    expect(row).toMatchObject({ title: 'Bills vs. Bears Game Highlights | NFL Week 15' })
    expect(row.hidden_at).not.toBeNull()
    expect(new Date(row.last_checked_at).getTime()).toBe(clock.now().getTime())
  })

  it('the watermark does not move after a partial failure, and the next run finishes', async () => {
    const before = await watermark('hl3a-nfl')
    const good = testVideo(LEAGUE, 'hl3a-n3', 'Zebulon Quartermain touchdown | Week 16', '2097-12-30T05:00:00Z')
    // The database refuses a thumbnail that is not https.
    const bad = testVideo(LEAGUE, 'hl3a-n4', 'Zebulon Quartermain touchdown again | Week 16', '2097-12-30T06:00:00Z', { thumbnailUrl: 'http://x/y.jpg' })
    reader.videos.push(good, bad)
    const r = await run()
    expect(r.outcome).toBe('partial')
    expect(r.sources.find((s) => s.key === 'hl3a-nfl')).toMatchObject({ status: 'failed', new: 0 })
    expect(await watermark('hl3a-nfl')).toBe(before)
    bad.thumbnailUrl = 'https://x/y.jpg'
    expect((await run()).totals.new).toBe(2)
    expect(new Date((await watermark('hl3a-nfl'))!).toISOString()).toBe('2097-12-30T06:00:00.000Z')
  })

  it('deletes a gone clip with its links, then clips left unchecked too long', async () => {
    clock.advanceBy(WEEK_MS)
    reader.videos = reader.videos.filter((v) => v.youtubeId !== id('n1'))
    expect((await run()).recheck).toMatchObject({ gone: 1, expired: 0, error: null })
    expect(await must(db.from('video_players').select('video_id').eq('video_id', id('n1')))).toEqual([])

    reader.onDetails = () => { throw new Error('YouTube is down') }
    clock.advanceBy(3 * WEEK_MS)
    expect((await run()).recheck).toMatchObject({ gone: 0, expired: 0, left: 3 })
    clock.advanceBy(WEEK_MS)
    expect((await run()).recheck).toMatchObject({ gone: 0, expired: 3, left: 0 })
    expect((await snapshot()).videos).toEqual([])
  })
})
