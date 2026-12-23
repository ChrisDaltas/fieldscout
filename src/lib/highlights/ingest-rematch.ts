import type { TimeProvider } from '@/lib/leagues/time/time-provider'
import { loadMatchPlayers } from '@/lib/news/ingest'

import { HIGHLIGHT_CHANNELS, type HighlightChannel } from './channels'
import { seasonOf } from './classify'
import { deleteClips, type HighlightsDb, loadSeasonGames, loadStatLines, readAllClips, storeReadings } from './ingest-store'
import { readVideo } from './match'
import { buildNameBook } from './match-names'

/**
 * Reads every stored clip's title again with today's rules (HL.7a). A clip
 * keeps its first reading otherwise, so a better rule would only help new
 * ones. No YouTube calls. Clips that no longer read as highlights are deleted;
 * a hidden one is left as it is, so it stays hidden. Only the newest season's
 * games and stat lines are loaded, so clips published in another season are
 * left as they are: without those they would lose their week or be dropped.
 */
export interface RematchReport {
  /** The season whose clips were read again. */
  season: number
  clips: number
  kept: number
  dropped: number
  hiddenLeft: number
  /** Clips from other seasons, not read and not in `clips`. */
  otherSeasons: number
  featured: number
}

export interface RematchDeps {
  db: HighlightsDb
  time: TimeProvider
  channels?: readonly HighlightChannel[]
  dryRun?: boolean
  onDropped?: (source: string, title: string) => void
}

const BATCH = 100

export async function rematchHighlights({ db, time, channels = HIGHLIGHT_CHANNELS, dryRun = false, onDropped }: RematchDeps): Promise<RematchReport> {
  const byKey = new Map(channels.map((c) => [c.key, c]))
  const stored = (await readAllClips(db)).filter((c) => byKey.has(c.source_key))
  const players = await loadMatchPlayers(db)
  if (players.length === 0) throw new Error('no players in the database — clips cannot be matched')
  const { season, games } = await loadSeasonGames(db, seasonOf(time.now().toISOString()))
  const clips = stored.filter((c) => seasonOf(c.published_at) === season)
  const book = buildNameBook(players, await loadStatLines(db, season))

  const report: RematchReport = {
    season,
    clips: clips.length,
    kept: 0,
    dropped: 0,
    hiddenLeft: 0,
    otherSeasons: stored.length - clips.length,
    featured: 0,
  }
  for (let from = 0; from < clips.length; from += BATCH) {
    const gone: string[] = []
    const readings: Parameters<typeof storeReadings>[1][number][] = []
    for (const old of clips.slice(from, from + BATCH)) {
      const channel = byKey.get(old.source_key)!
      const reading = readVideo(
        {
          title: old.title,
          sourceTeam: channel.team,
          network: channel.kind === 'network',
          durationSeconds: old.duration_s,
          publishedAt: old.published_at,
        },
        book,
        games,
      )
      if (reading) {
        report.kept += 1
        if (reading.players.some((p) => p.role === 'featured')) report.featured += 1
        readings.push({ youtubeId: old.youtube_id, reading, old })
      } else if (old.hidden_at) {
        report.hiddenLeft += 1
      } else {
        report.dropped += 1
        onDropped?.(old.source_key, old.title)
        gone.push(old.youtube_id)
      }
    }
    if (dryRun) continue
    await storeReadings(db, readings)
    await deleteClips(db, gone)
  }
  return report
}
