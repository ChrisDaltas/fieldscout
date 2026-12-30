import type { TimeProvider } from '@/lib/leagues/time/time-provider'
import { pageAll } from '@/lib/supabase/page-all'

import { HIGHLIGHT_CHANNELS, type HighlightChannel, longVideosPlaylistId } from './channels'
import { seasonOf } from './classify'
import { buildCollegeBook, type CollegeBook, type CollegeRefusal, type NamedRookie, readCollegeTitle, type Rookie, type TitleChannel } from './college'
import { COLLEGE_CHANNELS } from './college-channels'
import { chunks, type DropReason, errorText, forEachPooled, haltReason, type HighlightsReader, unusable } from './ingest'
import { type HighlightsDb, type NewCollegeClip, readKnownClips, storeCollegeClips, syncSources } from './ingest-store'
import type { UploadItem, YouTubeClient } from './youtube'

/**
 * Loads a draft class's college highlight videos (tasks-highlights §3b), by
 * hand, once a year. The college channels are read over the last college
 * season, the NFL teams' around the draft. It only adds and refreshes its own
 * rows; the weekly run re-checks them after that.
 */

/** `listUploads` gives longer videos only. */
export type CollegeReader = Pick<HighlightsReader, 'unitsUsed' | 'listUploads' | 'readVideos'>

export function collegeReader(client: YouTubeClient): CollegeReader {
  return {
    get unitsUsed() {
      return client.unitsUsed
    },
    listUploads: (channel, options) => client.listUploads(longVideosPlaylistId(channel.channelId), options),
    readVideos: (ids) => client.listVideos(ids),
  }
}

export type CollegeDropReason =
  | CollegeRefusal
  | DropReason
  | 'too_long'
  /** Already stored as an NFL clip, which is left alone. */
  | 'nfl_clip'

export interface CollegeDecision {
  source: string
  title: string
  /** Empty = not stored, for `dropped`. */
  rookies: NamedRookie[]
  dropped: CollegeDropReason | null
}

export interface CollegeSourceReport {
  key: string
  status: 'read' | 'failed' | 'not_read'
  /** Uploads in the window. */
  listed: number
  new: number
  /** Already stored, written again. */
  known: number
  dropped: number
  error: string | null
}

export interface CollegeReport {
  outcome: 'ok' | 'failed'
  dryRun: boolean
  season: number
  rookies: number
  /** Rookies with at least one video. */
  rookiesFound: number
  sources: CollegeSourceReport[]
  /** Channels switched off in video_sources. */
  skipped: string[]
  totals: { listed: number; new: number; known: number; dropped: number }
  quotaUnits: number
  /** Why the outcome is 'failed', besides a channel's own error. */
  error: string | null
}

export interface IngestCollegeDeps {
  db: HighlightsDb
  time: TimeProvider
  reader: CollegeReader
  /** College channels and NFL teams' channels. */
  channels?: ReadonlyArray<HighlightChannel & TitleChannel>
  /** Pages of 50 per channel, counted back from today. */
  maxPages?: number
  /** Reads and decides, writes nothing. */
  dryRun?: boolean
  /** Told of every upload in the window. */
  onVideo?: (decision: CollegeDecision) => void
}

/** 20,000 uploads, the most a YouTube playlist gives. A busy conference needs
 *  about 200 pages a year. */
const MAX_PAGES = 400
const BATCH = 50
const MAX_SECONDS = 60 * 60
const POSITIONS: ReadonlySet<string> = new Set(['QB', 'RB', 'FB', 'WR', 'TE'])

const CHANNELS = [...COLLEGE_CHANNELS, ...HIGHLIGHT_CHANNELS.filter((c) => c.kind === 'team')]

/** When a channel's videos count for the class that is a rookie in `season`. */
export function collegeWindow(kind: HighlightChannel['kind'], season: number): { from: string; to: string } {
  return kind === 'college'
    ? { from: `${season - 1}-08-15T00:00:00Z`, to: `${season}-08-01T00:00:00Z` }
    : { from: `${season}-04-20T00:00:00Z`, to: `${season}-05-21T00:00:00Z` }
}

interface PlayerRow {
  id: string
  full_name: string
  position: string
  team: string | null
  college: string | null
  experience_years: number | null
}

/** This season's skill rookies, on a team or not, and every college name. */
async function loadBook(db: HighlightsDb): Promise<{ rookies: Rookie[]; book: CollegeBook }> {
  const players = await pageAll<PlayerRow>((from, to) =>
    db.from('players').select('id, full_name, position, team, college, experience_years', { count: 'exact' }).order('id').range(from, to),
  )
  const rookies = players
    .filter((p) => p.experience_years === 0 && POSITIONS.has(p.position))
    .map(({ id, full_name, college, team }) => ({ id, name: full_name, college, team }))
  if (rookies.length === 0) throw new Error('no rookies in the database — there is nobody to look for')
  return { rookies, book: buildCollegeBook(rookies, [...new Set(players.flatMap((p) => p.college ?? []))]) }
}

export async function ingestCollege(deps: IngestCollegeDeps): Promise<CollegeReport> {
  const { db, time, reader, channels = CHANNELS, maxPages = MAX_PAGES, dryRun = false, onVideo } = deps
  const now = time.now().toISOString()
  const season = seasonOf(now)
  const { rookies, book } = await loadBook(db)
  const states = await syncSources(db, channels, now, dryRun)
  const off = new Set(states.filter((s) => !s.isActive).map((s) => s.channel.key))

  const found = new Set<string>()
  let halted: string | null = null

  async function readChannel(channel: HighlightChannel & TitleChannel, out: CollegeSourceReport): Promise<void> {
    const drop = (title: string, dropped: CollegeDropReason) => {
      out.dropped += 1
      onVideo?.({ source: channel.key, title, rookies: [], dropped })
    }
    const { from, to } = collegeWindow(channel.kind, season)
    const uploads = await reader.listUploads(channel, { since: from, maxPages })
    const inWindow = new Map(uploads.items.filter((i) => Date.parse(i.publishedAt) < Date.parse(to)).map((i) => [i.youtubeId, i]))
    out.listed = inWindow.size

    const wanted: Array<{ item: UploadItem; rookies: NamedRookie[] }> = []
    for (const item of inWindow.values()) {
      const reading = readCollegeTitle(item.title, channel, book)
      if (reading.rookies) wanted.push({ item, rookies: reading.rookies })
      else drop(item.title, reading.refused)
    }

    for (const batch of chunks(wanted, BATCH)) {
      const ids = batch.map((w) => w.item.youtubeId)
      const { videos, goneIds } = await reader.readVideos(ids)
      if (videos.length + goneIds.length < ids.length) throw new Error(`no answer for ${ids.length - videos.length - goneIds.length} of ${ids.length} videos`)
      const known = await readKnownClips(db, ids)
      const byId = new Map(videos.map((v) => [v.youtubeId, v]))
      const clips: NewCollegeClip[] = []
      const kept: typeof batch = []
      for (const want of batch) {
        const video = byId.get(want.item.youtubeId)
        const old = known.get(want.item.youtubeId)
        const bad: CollegeDropReason | null = !video
          ? 'gone'
          : (unusable(video, channel) ??
            ((video.durationSeconds ?? 0) > MAX_SECONDS ? 'too_long' : null) ??
            (old && !old.college ? 'nfl_clip' : null))
        if (!video || bad) {
          drop(want.item.title, bad ?? 'gone')
          continue
        }
        kept.push(want)
        const role = want.rookies.length === 1 ? 'featured' : 'appears'
        clips.push({ video, players: want.rookies.map((r) => ({ playerId: r.id, role, confidence: 1, rule: r.rule })) })
      }
      if (!dryRun) await storeCollegeClips(db, channel.key, clips, now)
      for (const { item, rookies: named } of kept) {
        if (known.has(item.youtubeId)) out.known += 1
        else out.new += 1
        named.forEach((r) => found.add(r.id))
        onVideo?.({ source: channel.key, title: item.title, rookies: named, dropped: null })
      }
    }
    // Every one of these channels posts in its window, so none is a bad answer.
    if (inWindow.size === 0) throw new Error(`no videos between ${from.slice(0, 10)} and ${to.slice(0, 10)}`)
    if (uploads.truncated) throw new Error(`the video list was cut short before ${from.slice(0, 10)}: older videos were not read`)
  }

  const work = channels
    .filter((c) => !off.has(c.key))
    .map((channel) => ({ channel, out: { key: channel.key, status: 'not_read', listed: 0, new: 0, known: 0, dropped: 0, error: null } as CollegeSourceReport }))
  await forEachPooled(work, async ({ channel, out }) => {
    if (halted) {
      out.error = `stopped: ${halted}`
      return
    }
    try {
      await readChannel(channel, out)
      out.status = 'read'
    } catch (err) {
      halted ??= haltReason(err)
      out.status = 'failed'
      out.error = errorText(err)
    }
  })

  const sources = work.map((w) => w.out)
  const sum = (key: 'listed' | 'new' | 'known' | 'dropped') => sources.reduce((n, s) => n + s[key], 0)
  const totals = { listed: sum('listed'), new: sum('new'), known: sum('known'), dropped: sum('dropped') }
  const error = totals.new + totals.known === 0 ? 'no college video was found' : null
  return {
    outcome: error || sources.some((s) => s.status !== 'read') ? 'failed' : 'ok',
    dryRun,
    season,
    rookies: rookies.length,
    rookiesFound: found.size,
    sources,
    skipped: states.filter((s) => !s.isActive).map((s) => s.channel.label),
    totals,
    quotaUnits: reader.unitsUsed,
    error,
  }
}
