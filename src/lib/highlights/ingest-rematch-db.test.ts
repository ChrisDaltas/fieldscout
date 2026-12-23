import { createClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { VirtualClock } from '@/lib/leagues/time/virtual-clock'
import type { Database } from '@/types/database'

import { testChannel } from './ingest-fake'
import { rematchHighlights } from './ingest-rematch'
import { replaceWaiverAdds } from './ingest-store'

/** --rematch and the waiver rows against the local stack. Season 2096, ids
 *  starting 'hl7a'; only this file's channel is re-read. */
const LOCAL_URL = process.env.SUPABASE_LOCAL_URL ?? 'http://127.0.0.1:54321'
const SERVICE_KEY =
  process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(LOCAL_URL)) throw new Error('local stack only')
const db = createClient<Database>(LOCAL_URL, SERVICE_KEY, { auth: { persistSession: false } })

const channel = testChannel('hl7a-buf', 'BUF', 'HL7A Bills')
const PLAYERS = [
  { id: 'hl7a-qb', full_name: 'Zebulon Quartermain', position: 'QB', team: 'BUF' },
  { id: 'hl7a-wr', full_name: 'Thaddeus Winterbourne', position: 'WR', team: 'BUF' },
]
const GAME = { id: 'hl7a-g15', season: 2096, week: 15, home_team: 'BUF', away_team: 'CHI', kickoff_at: '2096-12-16T18:00:00Z' }
const NEXT_GAME = 'hl7a-g15-next'
const CHECKED = '2096-12-18T15:00:00+00:00'
const HIDDEN = '2096-12-19T00:00:00+00:00'

async function must<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data ?? []) as NonNullable<T>
}
async function cleanup() {
  await must(db.from('highlight_waiver_adds').delete().eq('season', 2096))
  await must(db.from('videos').delete().eq('source_key', channel.key))
  await must(db.from('video_sources').delete().eq('key', channel.key))
  await must(db.from('nfl_games').delete().in('id', [GAME.id, NEXT_GAME]))
  await must(db.from('players').delete().in('id', PLAYERS.map((p) => p.id)))
}
const clip = (youtube_id: string, title: string, hidden_at: string | null = null) => ({
  youtube_id, title, hidden_at, source_key: channel.key, type: 'player_highlights', thumbnail_url: 'https://x/y.jpg', duration_s: 15,
  is_short: true, published_at: '2096-12-16T19:00:00Z', last_checked_at: CHECKED,
})
const videos = () => must(db.from('videos').select('youtube_id, week, season, game_id, hidden_at, last_checked_at').eq('source_key', channel.key).order('youtube_id'))

beforeAll(async () => {
  await cleanup()
  await must(db.from('players').insert(PLAYERS))
  await must(db.from('nfl_games').insert(GAME))
  await must(db.from('video_sources').insert({ key: channel.key, youtube_channel_id: channel.channelId, uploads_playlist_id: channel.uploadsPlaylistId, kind: 'team', nfl_team: 'BUF', label: channel.label }))
  await must(db.from('videos').insert([
    clip('hl7a-play__', 'Quartermain to Winterbourne for the touchdown'),
    clip('hl7a-hat___', 'Hats & T-Shirts kind of night'),
    clip('hl7a-hidhat', 'Hats & T-Shirts kind of night', HIDDEN),
    clip('hl7a-hidpla', 'Winterbourne with the touchdown', HIDDEN),
  ]))
  await must(db.from('video_players').insert({ video_id: 'hl7a-play__', player_id: 'hl7a-qb', focus: 'featured', confidence: 0.9, rule: 'only_name' }))
})
afterAll(cleanup)

const run = (dryRun = false, now = '2096-12-20T00:00:00Z') => rematchHighlights({ db, time: new VirtualClock(new Date(now)), channels: [channel], dryRun })

describe('rematchHighlights', () => {
  it('a dry run counts and writes nothing', async () => {
    expect(await run(true)).toEqual({ season: 2096, clips: 4, kept: 2, dropped: 1, hiddenLeft: 1, otherSeasons: 0, featured: 2 })
    expect(await videos()).toHaveLength(4)
  })

  it('re-links clips, drops what is no highlight, and leaves hidden and last-checked alone', async () => {
    expect(await run()).toMatchObject({ kept: 2, dropped: 1, hiddenLeft: 1 })
    const read = { week: 15, season: 2096, game_id: GAME.id, last_checked_at: CHECKED }
    expect(await videos()).toEqual([
      { youtube_id: 'hl7a-hidhat', week: null, season: null, game_id: null, hidden_at: HIDDEN, last_checked_at: CHECKED },
      { youtube_id: 'hl7a-hidpla', ...read, hidden_at: HIDDEN },
      { youtube_id: 'hl7a-play__', ...read, hidden_at: null },
    ])
    expect(await must(db.from('video_players').select('player_id, focus, rule').eq('video_id', 'hl7a-play__').order('player_id'))).toEqual([
      { player_id: 'hl7a-qb', focus: 'appears', rule: 'team_surname' },
      { player_id: 'hl7a-wr', focus: 'featured', rule: 'receiver:team_surname' },
    ])
    // Again: the same answer.
    expect(await run()).toMatchObject({ clips: 3, kept: 2, dropped: 0, hiddenLeft: 1 })
  })
  it('leaves clips of an earlier season as they are', async () => {
    // Season 2097's schedule is out; nothing of 2096 is loaded with it.
    await must(db.from('nfl_games').insert({ ...GAME, id: NEXT_GAME, season: 2097, kickoff_at: '2097-12-15T18:00:00Z' }))
    const before = await videos()
    const links = () => must(db.from('video_players').select('*').eq('video_id', 'hl7a-play__').order('player_id'))
    const linksBefore = await links()
    expect(await run(false, '2097-06-01T00:00:00Z')).toEqual({ season: 2097, clips: 0, kept: 0, dropped: 0, hiddenLeft: 0, otherSeasons: 3, featured: 0 })
    expect(await videos()).toEqual(before)
    expect(await links()).toEqual(linksBefore)
  })
})

describe('replaceWaiverAdds', () => {
  it('replaces one week whole and no other', async () => {
    const rows = (week: number) => must(db.from('highlight_waiver_adds').select('player_id, adds, rank').eq('season', 2096).eq('week', week).order('rank'))
    const [qb, wr] = PLAYERS.map((p) => p.id)
    await replaceWaiverAdds(db, { season: 2096, week: 14 }, [{ player_id: qb, adds: 9, rank: 1 }], '2096-12-11T15:00:00Z')
    await replaceWaiverAdds(db, { season: 2096, week: 15 }, [{ player_id: qb, adds: 5, rank: 1 }, { player_id: wr, adds: 4, rank: 2 }], '2096-12-18T15:00:00Z')
    await replaceWaiverAdds(db, { season: 2096, week: 15 }, [{ player_id: wr, adds: 8, rank: 1 }], '2096-12-18T16:00:00.123Z')
    expect(await rows(15)).toEqual([{ player_id: wr, adds: 8, rank: 1 }])
    expect(await rows(14)).toEqual([{ player_id: qb, adds: 9, rank: 1 }])
  })
})
