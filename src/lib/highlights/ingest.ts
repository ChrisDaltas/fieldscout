import type { TimeProvider } from '@/lib/leagues/time/time-provider'
import { loadMatchPlayers } from '@/lib/news/ingest'

import { HIGHLIGHT_CHANNELS, type HighlightChannel, shortsPlaylistId } from './channels'
import { seasonOf } from './classify'
import {
  deleteClips,
  deleteUncheckedSince,
  type HighlightsDb,
  loadSeasonGames,
  loadStatLines,
  moveWatermark,
  type NewClip,
  readDueClips,
  readKnownClips,
  refreshClips,
  type SourceState,
  storeClips,
  syncSources,
} from './ingest-store'
import { ingestWaiverAdds, type TrendingAdds, type WaiverReport } from './ingest-waivers'
import { type ClipReading, type MatchGame, readVideo } from './match'
import { buildNameBook, type NameBook, type NameRefusal } from './match-names'
import { finishedWeeks } from './read-ops'
import { type UploadsResult, type VideosResult, type YouTubeClient, YouTubeError, type YouTubeVideo } from './youtube'

/**
 * The once-a-week highlights ingest (docs/specs/tasks-highlights.md, HL.3):
 * read each channel's new uploads, keep the highlights, then re-check every
 * stored clip. It also saves the week's most-added players. One pass. A channel that fails is named and the rest go on;
 * its `last_published_at` stays put, so the next run reads the same uploads.
 */

export interface HighlightsReader {
  /** YouTube quota units spent so far. */
  readonly unitsUsed: number
  /** For NFL Network, its Shorts only. */
  listUploads(channel: HighlightChannel, options: { since: string; maxPages: number }): Promise<UploadsResult>
  listShortIds(channel: HighlightChannel, options: { since: string; maxPages: number }): Promise<{ ids: string[]; truncated: boolean }>
  /** `goneIds` holds only ids YouTube itself says are gone. An id in neither
   *  list is one the reader cannot answer for. */
  readVideos(ids: readonly string[]): Promise<VideosResult>
}

export function youtubeReader(client: YouTubeClient): HighlightsReader {
  return {
    get unitsUsed() {
      return client.unitsUsed
    },
    listUploads: (channel, options) =>
      client.listUploads(channel.kind === 'network' ? shortsPlaylistId(channel.channelId) : channel.uploadsPlaylistId, options),
    async listShortIds(channel, options) {
      const { items, truncated } = await client.listUploads(shortsPlaylistId(channel.channelId), options)
      return { ids: items.map((i) => i.youtubeId), truncated }
    },
    readVideos: (ids) => client.listVideos(ids),
  }
}

export type DropReason =
  | 'not_a_highlight'
  /** Live now, or announced. */
  | 'not_finished'
  | 'not_public'
  | 'other_channel'
  /** In the upload list, but YouTube no longer returns it. */
  | 'gone'
  /** Stored as a rookie's college video, which this run never reads again. */
  | 'college_video'

export interface VideoDecision {
  source: string
  youtubeId: string
  title: string
  /** null = not stored, for `dropped`. */
  reading: ClipReading | null
  dropped: DropReason | null
}

export interface IngestHighlightsDeps {
  db: HighlightsDb
  time: TimeProvider
  reader: HighlightsReader
  /** Limits the whole run, the re-check and deletes included, to these. */
  channels?: readonly HighlightChannel[]
  /** Read uploads from this instant. It can reach further back than a
   *  channel's last_published_at, never skip past it. */
  since?: string
  /** Default 50 s, inside the route's 60. Infinity for a run by hand. */
  budgetMs?: number
  /** Pages of 50 per channel. */
  maxPages?: number
  /** Sleeper's most-added list; left out = the waiver adds are not read. */
  trending?: () => Promise<TrendingAdds>
  /** Reads and decides, writes nothing. */
  dryRun?: boolean
  /** Told of every upload looked at. */
  onVideo?: (decision: VideoDecision) => void
}

export interface SourceReport {
  key: string
  label: string
  /** 'incomplete' and 'failed' leave last_published_at where it was. */
  status: 'read' | 'incomplete' | 'failed' | 'not_read'
  listed: number
  new: number
  /** Already stored, read again. */
  known: number
  dropped: number
  droppedBy: Partial<Record<DropReason, number>>
  /** Why the status is not 'read'. */
  error: string | null
  /** Something worth knowing that did not stop the channel. */
  note: string | null
}

export interface IngestHighlightsReport {
  /** 'failed' = no channel was read and no clip re-checked. */
  outcome: 'ok' | 'partial' | 'failed'
  dryRun: boolean
  season: number
  players: number
  games: number
  sources: SourceReport[]
  /** Channels switched off in video_sources. */
  skipped: string[]
  totals: { listed: number; new: number; known: number; dropped: number }
  refusedNames: Array<{ name: string; reason: NameRefusal; count: number }>
  recheck: {
    due: number
    checked: number
    updated: number
    /** Deleted: YouTube says they are gone. */
    gone: number
    /** Deleted: unchecked for too long. */
    expired: number
    /** Still to check when the run ended. */
    left: number
    error: string | null
  }
  /** null = not asked for. */
  waivers: WaiverReport | null
  quotaUnits: number
  /** The quota or key error that ended the YouTube requests. */
  halted: string | null
  outOfTime: boolean
  /** Why no clip was added; null when one was. */
  nothingNew: string | null
  /** Clips in the database were changed. */
  wrote: boolean
}

const BUDGET_MS = 50_000
/** Uploads may use this much of the budget; the re-check gets the rest, so a
 *  slow week cannot let stored clips go stale. */
const UPLOADS_SHARE = 0.7
/** 1,000 uploads. The NFL channel posts a few hundred a week. */
const MAX_PAGES = 20
const BATCH = 50
const AT_ONCE = 4
const DAY_MS = 24 * 60 * 60 * 1000
/** YouTube's terms: stored data is refreshed or deleted within 30 days. The
 *  next run is 7 days away, so a clip that would pass 30 before it goes now. */
export const EXPIRE_AFTER_MS = (30 - 7) * DAY_MS
/** An answer that says a whole batch bigger than this is gone is more likely
 *  a bad answer. Nothing is deleted on it; the 30-day rule still applies. */
const ALL_GONE_LIMIT = 5

const OUT_OF_TIME = 'out of time'

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/** Runs `work` over the items in order, a few at a time. `work` must not throw. */
export async function forEachPooled<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const lane = async () => {
    while (next < items.length) await work(items[next++])
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, lane))
}

/** Why a video cannot be a clip whatever its title says. */
export function unusable(video: YouTubeVideo, channel: HighlightChannel): DropReason | null {
  if (video.channelId !== channel.channelId) return 'other_channel'
  if (video.liveState !== 'none') return 'not_finished'
  if (video.privacyStatus !== 'public' || !['processed', 'uploaded'].includes(video.uploadStatus)) return 'not_public'
  return null
}

interface Run {
  deps: IngestHighlightsDeps
  book: NameBook
  games: MatchGame[]
  report: IngestHighlightsReport
  uploadsDeadline: number
  deadline: number
  refused: Map<string, { name: string; reason: NameRefusal; count: number }>
}

const nowIso = (run: Run) => run.deps.time.now().toISOString()
const past = (run: Run, deadline: number) => run.deps.time.now().getTime() >= deadline

/** Why no further request may be made, if so. */
function stopReason(run: Run, deadline: number): string | null {
  if (run.report.halted) return `stopped: ${run.report.halted}`
  if (!past(run, deadline)) return null
  run.report.outOfTime = true
  return OUT_OF_TIME
}

/** What a quota or key error says; it ends a run's requests. null = any other. */
export function haltReason(err: unknown): string | null {
  if (!(err instanceof YouTubeError) || (err.kind !== 'quota' && err.kind !== 'key')) return null
  return `${err.kind === 'quota' ? 'YouTube quota used up' : 'YouTube key refused'} — ${err.message}`
}

/** Notes a quota or key error, which ends the whole run's requests. */
function noteFailure(run: Run, err: unknown, deadline: number): string {
  run.report.halted ??= haltReason(err)
  // The route aborts the last request when the budget ends.
  if (err instanceof YouTubeError && err.kind === 'network' && past(run, deadline)) {
    run.report.outOfTime = true
    return `${OUT_OF_TIME} (${err.message})`
  }
  return errorText(err)
}

async function readSource(run: Run, state: SourceState, firstRunSince: string, out: SourceReport): Promise<void> {
  const { db, reader, dryRun = false, maxPages = MAX_PAGES, onVideo } = run.deps
  const { channel, lastPublishedAt } = state
  const asked = run.deps.since
  const since =
    asked && lastPublishedAt
      ? Date.parse(asked) < Date.parse(lastPublishedAt) ? asked : lastPublishedAt
      : (asked ?? lastPublishedAt ?? firstRunSince)

  const uploads = await reader.listUploads(channel, { since, maxPages })
  const byId = new Map(uploads.items.map((i) => [i.youtubeId, i]))
  // Oldest first: a run cut short leaves the newest for next time.
  const items = [...byId.values()].sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt))
  out.listed = items.length

  let shorts: Set<string> | null = channel.kind === 'network' ? new Set(byId.keys()) : null
  if (!shorts && items.length > 0 && !stopReason(run, run.uploadsDeadline)) {
    try {
      const list = await reader.listShortIds(channel, { since, maxPages })
      shorts = new Set(list.ids)
      if (list.truncated) out.note = 'the Shorts list was cut short: older Shorts are not marked'
    } catch (err) {
      out.note = `Shorts could not be read, so none are marked: ${noteFailure(run, err, run.deadline)}`
    }
  }

  for (const batch of chunks(items, BATCH)) {
    const stop = stopReason(run, run.uploadsDeadline)
    if (stop) {
      out.status = 'incomplete'
      out.error = `${stop}: ${items.length - out.new - out.known - out.dropped} of ${items.length} uploads not read`
      return
    }
    const ids = batch.map((i) => i.youtubeId)
    const { videos, goneIds } = await reader.readVideos(ids)
    if (videos.length + goneIds.length < ids.length) {
      throw new Error(`no answer for ${ids.length - videos.length - goneIds.length} of ${ids.length} uploads`)
    }
    const known = await readKnownClips(db, ids)
    const clips: NewClip[] = []
    const decisions: VideoDecision[] = goneIds.map((id) => ({
      source: channel.key,
      youtubeId: id,
      title: byId.get(id)?.title ?? '',
      reading: null,
      dropped: 'gone',
    }))
    for (const video of videos) {
      const old = known.get(video.youtubeId)
      const durationSeconds = video.durationSeconds ?? old?.durationSeconds ?? null
      const bad = unusable(video, channel) ?? (old?.college ? 'college_video' : null)
      const reading = bad
        ? null
        : readVideo(
            { title: video.title, sourceTeam: channel.team, network: channel.kind === 'network', durationSeconds, publishedAt: video.publishedAt },
            run.book,
            run.games,
          )
      decisions.push({
        source: channel.key,
        youtubeId: video.youtubeId,
        title: video.title,
        reading,
        dropped: reading ? null : (bad ?? 'not_a_highlight'),
      })
      if (reading) {
        clips.push({ video, reading, durationSeconds, isShort: shorts ? shorts.has(video.youtubeId) : (old?.isShort ?? false) })
      }
    }
    if (!dryRun && clips.length > 0) {
      run.report.wrote = true
      await storeClips(db, channel.key, clips, nowIso(run))
    }
    for (const clip of clips) {
      if (known.has(clip.video.youtubeId)) out.known += 1
      else out.new += 1
      for (const { name, reason } of clip.reading.refused) {
        const key = `${name}|${reason}`
        const entry = run.refused.get(key) ?? { name, reason, count: 0 }
        entry.count += 1
        run.refused.set(key, entry)
      }
    }
    for (const decision of decisions) {
      if (decision.dropped) {
        out.dropped += 1
        out.droppedBy[decision.dropped] = (out.droppedBy[decision.dropped] ?? 0) + 1
      }
      onVideo?.(decision)
    }
  }

  if (uploads.truncated) {
    out.status = 'incomplete'
    out.error = `the upload list was cut short before ${since}: older uploads were not read`
    return
  }
  const newest = items.at(-1)?.publishedAt
  if (!dryRun && newest && (!lastPublishedAt || Date.parse(newest) > Date.parse(lastPublishedAt))) {
    await moveWatermark(db, channel.key, newest, nowIso(run))
  }
  out.status = 'read'
}

async function recheckClips(run: Run, startedAt: string): Promise<void> {
  const { db, reader, channels } = run.deps
  const { recheck } = run.report
  const scope = channels?.map((c) => c.key) ?? null
  const problems = new Set<string>()
  try {
    const due = await readDueClips(db, startedAt, scope)
    recheck.due = due.length
    recheck.left = due.length
    let unanswered = 0
    await forEachPooled(chunks(due, BATCH), async (batch) => {
      const stop = stopReason(run, run.deadline)
      if (stop) {
        problems.add(stop)
        return
      }
      try {
        const { videos, goneIds } = await reader.readVideos(batch.map((c) => c.youtube_id))
        if (videos.length === 0 && goneIds.length > ALL_GONE_LIMIT) {
          problems.add(`YouTube called all ${goneIds.length} clips of one request gone; none were deleted`)
          return
        }
        if (videos.length + goneIds.length > 0) run.report.wrote = true
        // Awaited first: `+= await` would lose the other lanes' counts.
        const updated = await refreshClips(db, batch, videos, nowIso(run))
        recheck.updated += updated
        const gone = await deleteClips(db, goneIds)
        recheck.gone += gone
        recheck.checked += videos.length + goneIds.length
        recheck.left -= videos.length + goneIds.length
        unanswered += batch.length - videos.length - goneIds.length
      } catch (err) {
        problems.add(noteFailure(run, err, run.deadline))
      }
    })
    if (unanswered > 0) problems.add(`${unanswered} clips could not be checked by this reader`)
  } catch (err) {
    problems.add(errorText(err))
  }
  // Runs after a failed re-check too: that is when it matters.
  try {
    const cutoff = new Date(run.deps.time.now().getTime() - EXPIRE_AFTER_MS).toISOString()
    recheck.expired = await deleteUncheckedSince(db, cutoff, scope)
    recheck.left = Math.max(0, recheck.left - recheck.expired)
    if (recheck.expired > 0) run.report.wrote = true
  } catch (err) {
    problems.add(errorText(err))
  }
  recheck.error = problems.size > 0 ? [...problems].join('; ') : null
}

function whyNothingNew(report: IngestHighlightsReport): string | null {
  const { totals, sources } = report
  if (totals.new > 0) return null
  if (sources.length === 0) return 'every channel is switched off'
  const unread = sources.filter((s) => s.status !== 'read').length
  const tail = unread > 0 ? `; ${unread} of ${sources.length} channels were not fully read` : ''
  if (totals.listed === 0) return unread === sources.length ? 'no channel could be read' : `no uploads since the last run${tail}`
  if (totals.known > 0) return `${totals.listed} uploads: ${totals.known} already stored, ${totals.dropped} not highlights${tail}`
  return `${totals.listed} uploads, none stored: ${totals.dropped} not highlights${tail}`
}

/** Throws only before the first clip is touched: no players, no schedule, no
 *  tables (`HighlightsNotReadyError`), or a read that failed. */
export async function ingestHighlights(deps: IngestHighlightsDeps): Promise<IngestHighlightsReport> {
  const { db, time, dryRun = false, budgetMs = BUDGET_MS } = deps
  if (deps.since !== undefined && Number.isNaN(Date.parse(deps.since))) throw new Error(`since: "${deps.since}" is not a date`)
  const started = time.now()
  const startedAt = started.toISOString()

  // First, so a database without the tables is named before anything else.
  const states = await syncSources(db, deps.channels ?? HIGHLIGHT_CHANNELS, startedAt, dryRun)
  const players = await loadMatchPlayers(db)
  if (players.length === 0) throw new Error('no players in the database — clips cannot be matched')
  const { season, games } = await loadSeasonGames(db, seasonOf(startedAt))
  const firstKickoff = new Date(Math.min(...games.map((g) => Date.parse(g.kickoff_at)))).toISOString()

  const report: IngestHighlightsReport = {
    outcome: 'ok',
    dryRun,
    season,
    players: players.length,
    games: games.length,
    sources: [],
    skipped: states.filter((s) => !s.isActive).map((s) => s.channel.label),
    totals: { listed: 0, new: 0, known: 0, dropped: 0 },
    refusedNames: [],
    recheck: { due: 0, checked: 0, updated: 0, gone: 0, expired: 0, left: 0, error: null },
    waivers: null,
    quotaUnits: 0,
    halted: null,
    outOfTime: false,
    nothingNew: null,
    wrote: false,
  }
  const run: Run = {
    deps,
    book: buildNameBook(players, await loadStatLines(db, season)),
    games,
    report,
    uploadsDeadline: started.getTime() + budgetMs * UPLOADS_SHARE,
    deadline: started.getTime() + budgetMs,
    refused: new Map(),
  }

  if (deps.trending) {
    const week = finishedWeeks(games)[0]?.week ?? null
    report.waivers = await ingestWaiverAdds(db, { season, week }, startedAt, deps.trending, dryRun)
  }

  // The channel read longest ago goes first, so one that was left out last
  // week is not left out again.
  const readAt = (s: SourceState) => (s.lastPublishedAt ? Date.parse(s.lastPublishedAt) : 0)
  const active = states.filter((s) => s.isActive).sort((a, b) => readAt(a) - readAt(b))
  const work = active.map((state) => {
    const out: SourceReport = {
      key: state.channel.key,
      label: state.channel.label,
      status: 'not_read',
      listed: 0,
      new: 0,
      known: 0,
      dropped: 0,
      droppedBy: {},
      error: null,
      note: null,
    }
    report.sources.push(out)
    return { state, out }
  })
  await forEachPooled(work, async ({ state, out }) => {
    out.error = stopReason(run, run.uploadsDeadline)
    if (out.error) return
    try {
      await readSource(run, state, firstKickoff, out)
    } catch (err) {
      out.status = 'failed'
      out.error = noteFailure(run, err, run.deadline)
    }
  })

  if (dryRun) report.recheck.error = 'not run: this is a dry run'
  else await recheckClips(run, startedAt)

  for (const s of report.sources) {
    report.totals.listed += s.listed
    report.totals.new += s.new
    report.totals.known += s.known
    report.totals.dropped += s.dropped
  }
  report.refusedNames = [...run.refused.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  report.quotaUnits = deps.reader.unitsUsed
  report.nothingNew = whyNothingNew(report)
  const clean = report.sources.every((s) => s.status === 'read') && (dryRun || report.recheck.error === null) && !report.waivers?.error
  const ran = report.sources.some((s) => s.status === 'read' || s.status === 'incomplete') || report.recheck.checked > 0
  report.outcome = clean ? 'ok' : ran ? 'partial' : 'failed'
  return report
}
