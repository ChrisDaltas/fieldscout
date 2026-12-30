/** The yearly college run over a store made of arrays (tasks-highlights §3b);
 *  the real statements are in ingest-college-db.test.ts. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { VirtualClock } from '@/lib/leagues/time/virtual-clock'

import type { CollegeChannel } from './college-channels'
import { type CollegeDecision, collegeReader, ingestCollege, type IngestCollegeDeps } from './ingest-college'
import { FakeReader, testChannel, testVideo } from './ingest-fake'
import { collegeDecisionLine, collegeReportLines } from './ingest-print'
import type { HighlightsDb, NewCollegeClip } from './ingest-store'
import { YouTubeError } from './youtube'

const store = vi.hoisted(() => ({ known: new Map<string, { college: boolean }>(), stored: [] as { key: string; clip: unknown }[], inactive: new Set<string>() }))
vi.mock('./ingest-store', () => ({
  syncSources: async (_db: unknown, channels: { key: string }[]) => channels.map((channel) => ({ channel, isActive: !store.inactive.has(channel.key), lastPublishedAt: null })),
  readKnownClips: async (_db: unknown, ids: string[]) => new Map(ids.flatMap((id) => (store.known.has(id) ? [[id, store.known.get(id)]] : []))),
  storeCollegeClips: async (_db: unknown, key: string, clips: NewCollegeClip[]) => void store.stored.push(...clips.map((clip) => ({ key, clip }))),
}))

const row = (id: string, full_name: string, over: object = {}) => ({ id, full_name, position: 'WR', team: 'BUF', college: 'Utah', experience_years: 0, ...over })
let players: object[]
const db = {
  from: () => ({ select: () => ({ order: () => ({ range: async () => ({ data: players, count: players.length, error: null }) }) }) }),
} as unknown as HighlightsDb

const BIG = { ...testChannel('x-big', null, 'Big'), kind: 'college', footballOnly: true, school: null } as CollegeChannel
const SCHOOL = { ...testChannel('x-school', null, 'School'), kind: 'college', footballOnly: false, school: 'Utah' } as CollegeChannel
const BUF = testChannel('buf', 'BUF', 'Buffalo Bills')

let reader: FakeReader
let decisions: CollegeDecision[]
const run = (over: Partial<IngestCollegeDeps> = {}) =>
  ingestCollege({ db, time: new VirtualClock(new Date('2026-12-30T15:00:00Z')), reader, channels: [BIG, SCHOOL, BUF], onVideo: (d) => decisions.push(d), ...over })
const id = (s: string) => s.padEnd(11, '_')
const why = (title: string) => decisions.find((d) => d.title === title)?.dropped

beforeEach(() => {
  store.known.clear()
  store.stored = []
  store.inactive.clear()
  decisions = []
  players = [row('p-one', 'Sam Example'), row('p-two', 'Bo Sample', { team: null }), row('p-vet', 'Old Veteran', { experience_years: 3 }), row('p-null', 'No Years', { experience_years: null }), row('p-k', 'Kick Er', { position: 'K' })]
  reader = new FakeReader()
  reader.videos = [
    testVideo(BIG, 'big-1', 'Sam Example Highlights | Utah Football', '2025-11-01T00:00:00Z'),
    testVideo(BIG, 'big-2', 'Sam Example & Bo Sample | 2025 Top Plays', '2025-12-01T00:00:00Z'),
    testVideo(SCHOOL, 'sch-1', 'Bo Sample Career Highlights', '2026-04-25T00:00:00Z'),
    testVideo(BUF, 'buf-1', 'Sam Example College Highlights', '2026-04-25T00:00:00Z'),
  ]
})

describe('the college run', () => {
  it('stores each rookie’s videos: one named is featured, two each appear', async () => {
    const r = await run()
    expect(r).toMatchObject({ outcome: 'ok', season: 2026, rookies: 2, rookiesFound: 2, totals: { listed: 4, new: 4, known: 0, dropped: 0 }, error: null })
    const links = store.stored.map(({ key, clip }) => [key, (clip as NewCollegeClip).video.youtubeId, (clip as NewCollegeClip).players.map((p) => [p.playerId, p.role, p.rule])])
    expect(links).toEqual(expect.arrayContaining([
      ['x-big', id('big-1'), [['p-one', 'featured', 'college_name']]],
      ['x-big', id('big-2'), [['p-one', 'appears', 'football'], ['p-two', 'appears', 'football']]],
      ['x-school', id('sch-1'), [['p-two', 'featured', 'own_channel']]],
      ['buf', id('buf-1'), [['p-one', 'featured', 'nfl']]],
    ]))
  })

  it('looks only for this year’s skill rookies: not a veteran, unknown years or a kicker', async () => {
    reader.videos.push(...['Old Veteran', 'No Years', 'Kick Er'].map((n, i) => testVideo(BIG, `v${i}`, `${n} Highlights | Utah Football`, '2025-11-01T00:00:00Z')))
    await run()
    expect(['Old Veteran', 'No Years', 'Kick Er'].map((n) => why(`${n} Highlights | Utah Football`))).toEqual(['no_rookie', 'no_rookie', 'no_rookie'])
  })

  it('keeps to each kind of channel’s dates', async () => {
    const at = (channel: CollegeChannel | typeof BUF, day: string) => testVideo(channel, `${channel.key.slice(0, 5)}${day.slice(5)}`, `Sam Example Highlights ${day}`, `${day}T12:00:00Z`)
    reader.videos = [
      at(BIG, '2025-08-14'), at(BIG, '2025-08-15'), at(BIG, '2026-07-31'), at(BIG, '2026-08-01'),
      at(BUF, '2026-04-19'), at(BUF, '2026-04-20'), at(BUF, '2026-05-20'), at(BUF, '2026-05-21'),
    ]
    await run({ channels: [BIG, BUF] })
    expect(decisions.map((d) => d.title.slice(-10)).sort()).toEqual(['2025-08-15', '2026-04-20', '2026-05-20', '2026-07-31'])
  })

  it('asks YouTube only about titles the rule took', async () => {
    reader.videos.push(testVideo(BIG, 'big-3', 'Sam Example Interview', '2025-11-02T00:00:00Z'))
    await run()
    expect(reader.detailCalls.flat()).not.toContain(id('big-3'))
    expect(why('Sam Example Interview')).toBe('not_a_highlight')
  })

  it('leaves out live, private, foreign, over-an-hour and vanished videos, and one already stored as an NFL clip', async () => {
    const add = (name: string, over: object) => {
      const video = testVideo(BIG, name, `Sam Example Highlights ${name}`, '2025-11-02T00:00:00Z', over)
      reader.videos.push(video)
      return video
    }
    add('soon', { liveState: 'upcoming' })
    add('private', { privacyStatus: 'private' })
    add('long', { durationSeconds: 3601 })
    add('hour', { durationSeconds: 3600 })
    add('nfl', {})
    store.known.set(id('nfl'), { college: false })
    store.known.set(id('big-1'), { college: true })
    const gone = add('gone', {})
    const readVideos = reader.readVideos.bind(reader)
    reader.readVideos = async (ids) => {
      const r = await readVideos(ids)
      return { videos: r.videos.filter((v) => v !== gone), goneIds: ids.filter((x) => x === gone.youtubeId) }
    }
    const r = await run()
    expect(['soon', 'private', 'long', 'hour', 'nfl', 'gone'].map((n) => why(`Sam Example Highlights ${n}`))).toEqual(['not_finished', 'not_public', 'too_long', null, 'nfl_clip', 'gone'])
    expect(r).toMatchObject({ outcome: 'ok', totals: { new: 4, known: 1, dropped: 5 } })
    expect(store.stored.map((s) => (s.clip as NewCollegeClip).video.youtubeId)).not.toContain(id('nfl'))
  })

  it('a dry run decides the same and writes nothing', async () => {
    const r = await run({ dryRun: true })
    expect([r.totals.new, store.stored, decisions.length]).toEqual([4, [], 4])
    expect(collegeReportLines(r).join('\n')).toContain(`quota units: ${reader.unitsUsed}`)
    expect(collegeReportLines(r).at(-1)).toBe('outcome: ok (dry run: nothing was written)')
    expect(decisions.map(collegeDecisionLine)).toContain('+ [x-school] Bo Sample Career Highlights  (Bo Sample: own_channel)')
  })
})

describe('failures', () => {
  it('a failed channel is named and the others go on', async () => {
    reader.onUploads = (c) => { if (c.key === 'x-big') throw new Error('boom') }
    const r = await run()
    expect(r).toMatchObject({ outcome: 'failed', totals: { new: 2 } })
    expect(r.sources.map((s) => [s.key, s.status, s.error])).toEqual([['x-big', 'failed', 'boom'], ['x-school', 'read', null], ['buf', 'read', null]])
  })

  it('a cut-short list is a failure, and so is a channel with nothing in its dates', async () => {
    reader.truncated.add('x-big')
    reader.videos = reader.videos.filter((v) => v.channelId !== BUF.channelId)
    const r = await run()
    expect(r.outcome).toBe('failed')
    expect(r.sources.map((s) => s.error)).toEqual([expect.stringContaining('cut short'), null, 'no videos between 2026-04-20 and 2026-05-21'])
  })

  it('finding no video is a failure, not a quiet success', async () => {
    reader.videos = [BIG, SCHOOL, BUF].map((c, i) => testVideo(c, `n${i}`, 'Sam Example Interview', '2026-04-25T00:00:00Z'))
    const r = await run()
    expect([r.sources.every((s) => s.status === 'read'), r.outcome, r.error]).toEqual([true, 'failed', 'no college video was found'])
  })

  it('no rookies at all is an error', async () => {
    players = [row('p-vet', 'Old Veteran', { experience_years: 3 })]
    await expect(run()).rejects.toThrow('no rookies')
  })

  it('a used-up quota stops the run', async () => {
    reader.onUploads = () => { throw new YouTubeError('quota', 'HTTP 403') }
    const r = await run({ channels: [BIG, SCHOOL, BUF, ...[1, 2, 3].map((n) => testChannel(`t${n}`, 'BUF', 'T'))] })
    expect(r.outcome).toBe('failed')
    expect(r.sources.at(-1)).toMatchObject({ status: 'not_read', error: expect.stringContaining('quota') })
  })

  it('a switched-off channel is skipped by name', async () => {
    store.inactive.add('x-big')
    expect(await run()).toMatchObject({ outcome: 'ok', skipped: ['Big'], totals: { new: 2 } })
  })
})

it('reads the longer-videos playlist, so a Short is never among them', async () => {
  const asked: string[] = []
  const client = { unitsUsed: 0, listUploads: async (playlist: string) => (asked.push(playlist), { items: [], truncated: false, unavailable: 0 }), listVideos: async () => ({ videos: [], goneIds: [] }) }
  await collegeReader(client).listUploads(BUF, { since: '2026-04-20T00:00:00Z', maxPages: 1 })
  expect(asked).toEqual([BUF.channelId.replace(/^UC/, 'UULF')])
})
