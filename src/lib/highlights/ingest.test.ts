import { beforeEach, describe, expect, it, vi } from 'vitest'

import { VirtualClock } from '@/lib/leagues/time/virtual-clock'

import { ingestHighlights, type IngestHighlightsDeps, type VideoDecision } from './ingest'
import { FakeReader, testChannel, testVideo } from './ingest-fake'
import type { HighlightsDb, NewClip, StoredClip } from './ingest-store'
import { YouTubeError, type YouTubeVideo } from './youtube'

/** The rules of the weekly run over an in-memory store; the real statements
 *  are tested in ingest-db.test.ts. */

interface Row extends StoredClip {
  source_key: string
  is_short: boolean
  last_checked_at: string
  hidden: boolean
  college?: boolean
}
const store = vi.hoisted(() => ({
  rows: new Map<string, Row>(),
  watermarks: new Map<string, string>(),
  inactive: new Set<string>(),
  failStoreOf: null as string | null,
  writes: 0,
  waivers: [] as object[],
}))

vi.mock('@/lib/news/ingest', () => ({
  loadMatchPlayers: async () => [
    { id: 'p-allen', full_name: 'Josh Allen', team: 'BUF' },
    { id: 'p-nabers', full_name: 'Malik Nabers', team: 'NYG' },
  ],
}))
vi.mock('./ingest-store', () => ({
  syncSources: async (_db: unknown, channels: IngestHighlightsDeps['channels']) =>
    channels!.map((channel) => ({
      channel,
      isActive: !store.inactive.has(channel.key),
      lastPublishedAt: store.watermarks.get(channel.key) ?? null,
    })),
  loadStatLines: async () => [{ playerId: 'p-nabers', season: 2026, week: 15, team: 'NYG' }],
  readPositions: async () => new Map([['p-allen', 'QB'], ['p-kick', 'K']]),
  replaceWaiverAdds: async (_db: unknown, at: object, rows: object[]) => void store.waivers.push({ at, rows }),
  loadSeasonGames: async () => ({
    season: 2026,
    games: [
      { id: 'g1', season: 2026, week: 1, home_team: 'BUF', away_team: 'NYG', kickoff_at: '2026-09-10T00:20:00.000Z', status: 'final', operator_hold: null },
      { id: 'g15', season: 2026, week: 15, home_team: 'BUF', away_team: 'CHI', kickoff_at: '2026-12-20T18:00:00.000Z', status: 'final', operator_hold: null },
    ],
  }),
  readKnownClips: async (_db: unknown, ids: string[]) =>
    new Map(ids.flatMap((id) => {
      const r = store.rows.get(id)
      return r ? [[id, { durationSeconds: r.duration_s, isShort: r.is_short, college: r.college ?? false }] as const] : []
    })),
  storeClips: async (_db: unknown, key: string, clips: NewClip[], now: string) => {
    if (store.failStoreOf && clips.some((c) => c.video.youtubeId === store.failStoreOf)) throw new Error('videos write failed: boom')
    store.writes += 1
    for (const c of clips) {
      store.rows.set(c.video.youtubeId, {
        youtube_id: c.video.youtubeId,
        source_key: key,
        title: c.video.title,
        thumbnail_url: c.video.thumbnailUrl,
        duration_s: c.durationSeconds,
        is_short: c.isShort,
        last_checked_at: now,
        hidden: store.rows.get(c.video.youtubeId)?.hidden ?? false,
      })
    }
  },
  moveWatermark: async (_db: unknown, key: string, at: string) => void store.watermarks.set(key, at),
  readDueClips: async (_db: unknown, before: string) =>
    [...store.rows.values()]
      .filter((r) => r.last_checked_at < before)
      .sort((a, b) => a.last_checked_at.localeCompare(b.last_checked_at)),
  refreshClips: async (_db: unknown, stored: StoredClip[], videos: YouTubeVideo[], now: string) => {
    let changed = 0
    for (const v of videos) {
      const row = store.rows.get(v.youtubeId)!
      if (row.title !== v.title) changed += 1
      Object.assign(row, { title: v.title, last_checked_at: now })
    }
    return changed
  },
  deleteClips: async (_db: unknown, ids: string[]) => ids.filter((id) => store.rows.delete(id)).length,
  deleteUncheckedSince: async (_db: unknown, cutoff: string) =>
    [...store.rows.values()].filter((r) => r.last_checked_at < cutoff && store.rows.delete(r.youtube_id)).length,
}))

const NOW = '2026-12-22T15:00:00.000Z'
const DAY = 24 * 60 * 60 * 1000
const daysAgo = (n: number) => new Date(Date.parse(NOW) - n * DAY).toISOString()
const NFL = testChannel('nfl', null, 'NFL')
const BUF = testChannel('buf', 'BUF', 'Buffalo Bills')
const NYG = testChannel('nyg', 'NYG', 'New York Giants')
const id = (s: string) => s.padEnd(11, '_')

let reader: FakeReader
let clock: VirtualClock
const run = (over: Partial<IngestHighlightsDeps> = {}) =>
  ingestHighlights({ db: {} as HighlightsDb, time: clock, reader, channels: [NFL, BUF, NYG], ...over })
const source = (r: Awaited<ReturnType<typeof run>>, key: string) => r.sources.find((s) => s.key === key)!
const stored = (key: string, checkedDaysAgo: number, over: Partial<Row> = {}) =>
  store.rows.set(id(key), {
    youtube_id: id(key), source_key: 'buf', title: 'old title', thumbnail_url: 'https://x/y.jpg', duration_s: 10,
    is_short: false, last_checked_at: daysAgo(checkedDaysAgo), hidden: false, ...over,
  })

beforeEach(() => {
  store.rows.clear()
  store.watermarks.clear()
  store.inactive.clear()
  store.failStoreOf = null
  store.writes = 0
  store.waivers = []
  clock = new VirtualClock(new Date(NOW))
  reader = new FakeReader()
  reader.videos = [
    testVideo(NFL, 'nfl-1', "Josh Allen's best plays vs. Bears | Week 15", '2026-12-21T05:00:00Z'),
    testVideo(NFL, 'nfl-2', 'NFL Daily podcast', '2026-12-21T06:00:00Z'),
    testVideo(BUF, 'buf-1', 'Bills vs. Bears Game Highlights | Week 15', '2026-12-21T07:00:00Z'),
    testVideo(NYG, 'nyg-1', 'Malik Nabers touchdown', '2026-09-11T07:00:00Z'),
  ]
})

describe('channels (rules 1 and 2)', () => {
  it('stores the highlights, counts the rest, and moves each watermark to the newest upload', async () => {
    const seen: VideoDecision[] = []
    const r = await run({ onVideo: (d) => seen.push(d) })
    expect(r).toMatchObject({ outcome: 'ok', nothingNew: null, wrote: true, totals: { listed: 4, new: 3, known: 0, dropped: 1 } })
    expect(source(r, 'nfl')).toMatchObject({ status: 'read', new: 1, dropped: 1, droppedBy: { not_a_highlight: 1 } })
    // The dropped podcast is newer than the stored clip: it counts as read.
    expect(store.watermarks.get('nfl')).toBe('2026-12-21T06:00:00Z')
    expect(seen.find((d) => d.youtubeId === id('nfl-1'))!.reading).toMatchObject({ week: 15, game: { gameId: 'g15' }, players: [{ playerId: 'p-allen', role: 'featured' }] })
    expect(r.quotaUnits).toBe(reader.unitsUsed)
  })

  it('reads a new channel from the first kickoff, a known one from its watermark, and --since only backwards', async () => {
    store.watermarks.set('nfl', '2026-12-20T00:00:00Z')
    await run()
    const since = () => Object.fromEntries(reader.uploadCalls.map((c) => [c.key, c.since]))
    expect(since()).toEqual({ nfl: '2026-12-20T00:00:00Z', buf: '2026-09-10T00:20:00.000Z', nyg: '2026-09-10T00:20:00.000Z' })
    reader.uploadCalls = []
    store.watermarks.set('nfl', '2026-12-20T00:00:00Z')
    store.watermarks.set('buf', '2026-12-10T00:00:00Z')
    await run({ since: '2026-12-15T00:00:00Z' })
    expect(since()).toMatchObject({ nfl: '2026-12-15T00:00:00Z', buf: '2026-12-10T00:00:00Z' })
  })

  it('skips a switched-off channel by name', async () => {
    store.inactive.add('nyg')
    const r = await run()
    expect(r.skipped).toEqual(['New York Giants'])
    expect(reader.uploadCalls.map((c) => c.key)).not.toContain('nyg')
    expect(r.outcome).toBe('ok')
  })

  it('marks Shorts; when that list fails the channel is still read, unmarked, and it says so', async () => {
    reader.shorts.add(id('nfl-1'))
    reader.onShorts = (c) => { if (c.key === 'buf') throw new YouTubeError('network', 'YouTube playlistItems: HTTP 500') }
    const r = await run()
    expect(store.rows.get(id('nfl-1'))!.is_short).toBe(true)
    expect(store.rows.get(id('buf-1'))!.is_short).toBe(false)
    expect(source(r, 'buf')).toMatchObject({ status: 'read', new: 1 })
    expect(source(r, 'buf').note).toContain('Shorts could not be read')
    // A later failure does not unmark one already known to be a Short.
    reader.onShorts = () => { throw new YouTubeError('network', 'down') }
    await run({ since: '2026-12-01T00:00:00Z' })
    expect(store.rows.get(id('nfl-1'))!.is_short).toBe(true)
  })

  it('never stores a live, private, vanished or foreign video, and names each reason', async () => {
    const t = "Josh Allen's best plays vs. Bears | Week 15"
    const at = '2026-12-21T05:00:00Z'
    reader.videos = [
      testVideo(NFL, 'live', t, at, { liveState: 'live' }),
      testVideo(NFL, 'priv', t, at, { privacyStatus: 'unlisted' }),
      testVideo(NFL, 'other', t, at),
      testVideo(NFL, 'gone', t, at),
    ]
    reader.readVideos = async (ids) => ({
      videos: reader.videos.filter((v) => v.youtubeId !== id('gone')).map((v) => (v.youtubeId === id('other') ? { ...v, channelId: 'UCsomeoneelse' } : v)),
      goneIds: ids.filter((i) => i === id('gone')),
    })
    const r = await run({ channels: [NFL] })
    expect(source(r, 'nfl').droppedBy).toEqual({ not_finished: 1, not_public: 1, other_channel: 1, gone: 1 })
    expect(store.rows.size).toBe(0)
    expect(r.nothingNew).toBe('4 uploads, none stored: 4 not highlights')
  })

  it('leaves a stored college video out of the batch, so its row is not written over', async () => {
    stored('buf-1', 0, { college: true, last_checked_at: NOW })
    const r = await run()
    expect(source(r, 'buf')).toMatchObject({ status: 'read', new: 0, known: 0, dropped: 1, droppedBy: { college_video: 1 } })
    expect(store.rows.get(id('buf-1'))?.title).toBe('old title')
  })

  it('counts the names it refused', async () => {
    reader.videos = [testVideo(NFL, 'nfl-3', 'Jaguars LB Josh Allen sack | Week 15 Highlights', '2026-12-21T05:00:00Z')]
    expect((await run({ channels: [NFL] })).refusedNames).toEqual([{ name: 'josh allen', reason: 'other_team', count: 1 }])
  })
})

describe('the watermark (rule 3)', () => {
  it('stays put when the page cap cut the list short, and says so', async () => {
    reader.truncated.add('buf')
    const r = await run()
    expect(source(r, 'buf')).toMatchObject({ status: 'incomplete', new: 1 })
    expect(source(r, 'buf').error).toContain('cut short')
    expect(store.watermarks.has('buf')).toBe(false)
    expect(r.outcome).toBe('partial')
  })

  it('stays put when a later batch fails to store; the next run finishes and only then moves it', async () => {
    reader.videos = Array.from({ length: 60 }, (_, i) =>
      testVideo(BUF, `b${i}`, 'Bills vs. Bears Game Highlights | Week 15', new Date(Date.parse('2026-12-21T00:00:00Z') + i * 60_000).toISOString()))
    store.failStoreOf = id('b55')
    const r = await run({ channels: [BUF] })
    expect(source(r, 'buf')).toMatchObject({ status: 'failed', new: 50, error: 'videos write failed: boom' })
    expect(store.watermarks.has('buf')).toBe(false)
    store.failStoreOf = null
    const again = await run({ channels: [BUF] })
    expect(source(again, 'buf')).toMatchObject({ status: 'read', new: 10, known: 50 })
    expect(store.watermarks.get('buf')).toBe('2026-12-21T00:59:00.000Z')
  })

  it('a second run stores nothing and says why', async () => {
    await run()
    const before = structuredClone([...store.rows])
    const r = await run()
    expect([...store.rows]).toEqual(before)
    expect(r).toMatchObject({ outcome: 'ok', totals: { new: 0 }, nothingNew: 'no uploads since the last run' })
    expect((await run({ since: '2026-09-10T00:20:00Z' })).nothingNew).toBe('4 uploads: 3 already stored, 1 not highlights')
  })

  it('an upload the reader cannot answer for fails the channel instead of being skipped', async () => {
    reader.readVideos = async () => ({ videos: [], goneIds: [] })
    const r = await run({ channels: [BUF] })
    expect(source(r, 'buf').error).toBe('no answer for 1 of 1 uploads')
    expect(store.watermarks.has('buf')).toBe(false)
    expect(r.outcome).toBe('failed')
  })
})

describe('the re-check (rule 4)', () => {
  beforeEach(() => { reader.videos = [] })

  it('goes oldest first, 50 at a time, refreshes, and includes hidden clips', async () => {
    for (let i = 0; i < 60; i++) {
      stored(`c${i}`, 1 + (i % 20) + i / 100, { hidden: i === 0 })
      reader.videos.push(testVideo(BUF, `c${i}`, 'new title', '2026-09-01T00:00:00Z'))
    }
    const r = await run({ channels: [BUF] })
    expect(r.recheck).toEqual({ due: 60, checked: 60, updated: 60, gone: 0, expired: 0, left: 0, error: null })
    expect(reader.detailCalls.map((c) => c.length)).toEqual([50, 10])
    expect(reader.detailCalls[0][0]).toBe(id('c59'))
    expect(store.rows.get(id('c0'))).toMatchObject({ title: 'new title', hidden: true, last_checked_at: NOW })
  })

  it('deletes a clip YouTube says is gone, never one whose request failed', async () => {
    stored('keep', 7)
    stored('gone', 7)
    reader.onDetails = () => { throw new YouTubeError('network', 'YouTube videos: HTTP 503') }
    const failed = await run({ channels: [BUF] })
    expect(store.rows.size).toBe(2)
    expect(failed.recheck).toMatchObject({ checked: 0, gone: 0, left: 2, error: 'YouTube videos: HTTP 503' })
    reader.onDetails = () => {}
    reader.videos = [testVideo(BUF, 'keep', 'old title', '2026-09-01T00:00:00Z')]
    const r = await run({ channels: [BUF] })
    expect([...store.rows.keys()]).toEqual([id('keep')])
    expect(r.recheck).toMatchObject({ gone: 1, error: null })
  })

  it('does not delete a whole request’s clips on one all-gone answer', async () => {
    for (let i = 0; i < 6; i++) stored(`c${i}`, 7)
    const r = await run({ channels: [BUF] })
    expect(store.rows.size).toBe(6)
    expect(r.recheck.error).toContain('called all 6 clips')
    expect(r.outcome).toBe('partial')
  })

  it('deletes a clip that would pass 30 days before the next weekly run, and keeps a younger one', async () => {
    stored('d22', 22)
    stored('d24', 24)
    stored('d31', 31)
    reader.onDetails = () => { throw new YouTubeError('network', 'down') }
    const r = await run({ channels: [BUF] })
    expect([...store.rows.keys()]).toEqual([id('d22')])
    expect(r.recheck).toMatchObject({ expired: 2, left: 1 })
  })
})

describe('failures and the budget (rule 5)', () => {
  it('one failing channel never stops the others', async () => {
    reader.onUploads = (c) => { if (c.key === 'nfl') throw new YouTubeError('playlist_not_found', 'YouTube playlistItems: HTTP 404') }
    const r = await run()
    expect(r.outcome).toBe('partial')
    expect(source(r, 'nfl')).toMatchObject({ status: 'failed', error: 'YouTube playlistItems: HTTP 404' })
    expect(source(r, 'buf').new + source(r, 'nyg').new).toBe(2)
  })

  it.each([['quota', 'YouTube quota used up'], ['key', 'YouTube key refused']] as const)(
    'a %s error stops new requests and is named',
    async (kind, words) => {
      stored('old', 7)
      const channels = [NFL, BUF, NYG, testChannel('mia', 'MIA', 'Dolphins'), testChannel('kc', 'KC', 'Chiefs')]
      reader.onUploads = () => { throw new YouTubeError(kind, 'YouTube playlistItems: HTTP 403') }
      const r = await run({ channels })
      expect(r.halted).toContain(words)
      expect(reader.uploadCalls).toHaveLength(4)
      expect(source(r, 'kc')).toMatchObject({ status: 'not_read' })
      expect(source(r, 'kc').error).toContain(words)
      expect(reader.detailCalls).toEqual([])
      expect(store.rows.size).toBe(1)
      expect(r.outcome).toBe('failed')
    },
  )

  it('stops cleanly when time runs out: the re-check keeps its share, and what is left is named', async () => {
    const channels = [NFL, BUF, NYG, testChannel('mia', 'MIA', 'Dolphins'), testChannel('kc', 'KC', 'Chiefs')]
    store.watermarks.set('nfl', '2026-12-20T00:00:00Z')
    stored('old', 7)
    reader.videos.push(testVideo(BUF, 'old', 'old title', '2026-09-01T00:00:00Z'))
    reader.onUploads = () => clock.advanceBy(10_000)
    const r = await run({ channels })
    expect(r.outOfTime).toBe(true)
    // 40 s used by four channels: past the 35 s share, inside the 50 s.
    expect(source(r, 'nfl')).toMatchObject({ status: 'not_read', error: 'out of time' })
    expect(source(r, 'buf').status).toBe('incomplete')
    expect(source(r, 'buf').error).toContain('1 of 1 uploads not read')
    expect(store.watermarks.has('buf')).toBe(false)
    expect(r.recheck).toMatchObject({ checked: 1, left: 0 })
    expect(r.outcome).toBe('partial')
  })

  it('a dry run decides everything and writes nothing', async () => {
    stored('old', 40)
    const r = await run({ dryRun: true })
    expect(r).toMatchObject({ dryRun: true, wrote: false, totals: { new: 3, dropped: 1 } })
    expect(store.writes + store.watermarks.size).toBe(0)
    expect(store.rows.size).toBe(1)
  })

  it('refuses a since that is not a date', async () => {
    await expect(run({ since: 'tuesday' })).rejects.toThrow('not a date')
  })
})

describe('NFL Network', () => {
  it('stores its play clips as Shorts without asking for a Shorts list', async () => {
    const network = testChannel('nfl-network', null, 'NFL Network')
    reader.videos = [
      testVideo(network, 'play', 'Nabers is HIM 😤', '2026-12-20T19:00:00Z'),
      testVideo(network, 'talk', 'Will the Giants or Bills come out on top? 🤔', '2026-12-20T19:00:00Z'),
    ]
    reader.onShorts = () => { throw new Error('not needed') }
    const seen: VideoDecision[] = []
    const r = await run({ channels: [network], onVideo: (d) => seen.push(d) })
    expect(source(r, 'nfl-network')).toMatchObject({ status: 'read', new: 1, dropped: 1, note: null })
    expect(store.rows.get(id('play'))!.is_short).toBe(true)
    expect(seen.find((d) => d.youtubeId === id('play'))!.reading!.players).toEqual([
      { playerId: 'p-nabers', role: 'featured', rule: 'only_name:week_surname', confidence: 0.85 },
    ])
  })
})

describe('waiver adds', () => {
  const list = [{ player_id: 'p-kick', count: 90 }, { player_id: 'p-allen', count: 50 }, { player_id: 'p-nobody', count: 40 }]

  it('stores the players we can show for the latest finished week, with their place on the list', async () => {
    const r = await run({ trending: async () => list })
    expect(store.waivers).toEqual([{ at: { season: 2026, week: 15 }, rows: [{ player_id: 'p-allen', adds: 50, rank: 2 }] }])
    expect(r.waivers).toEqual({ season: 2026, week: 15, listed: 3, stored: 1, unknown: 1, otherPositions: 1, error: null })
    expect(r.outcome).toBe('ok')
  })

  it('a failure is named, writes nothing and does not stop the videos', async () => {
    const r = await run({ trending: async () => { throw new Error('Sleeper is down') } })
    expect(r).toMatchObject({ outcome: 'partial', totals: { new: 3 }, waivers: { stored: 0, error: 'Sleeper is down' } })
    // A list with nobody on it that we can show keeps last week's rows.
    expect((await run({ trending: async () => [list[2]] })).waivers!.error).toContain('last list kept')
    expect(store.waivers).toEqual([])
  })

  it('a dry run reads the list and writes nothing', async () => {
    expect((await run({ dryRun: true, trending: async () => list })).waivers).toMatchObject({ stored: 1 })
    expect(store.waivers).toEqual([])
  })
})
