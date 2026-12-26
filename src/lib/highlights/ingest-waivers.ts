import { z } from 'zod'

import { type HighlightsDb, readPositions, replaceWaiverAdds } from './ingest-store'

/**
 * The week's most-added players, for the "Waiver wire pickups" row: Sleeper's
 * public trending list, read once by the Tuesday run. Its player ids are ours.
 */

const TRENDING_URL = 'https://api.sleeper.app/v1/players/nfl/trending/add?lookback_hours=168&limit=50'
const POSITIONS = ['QB', 'RB', 'WR', 'TE']

const trendingSchema = z.array(z.object({ player_id: z.string().min(1), count: z.number().int().positive() })).min(1)
export type TrendingAdds = z.infer<typeof trendingSchema>

/** Most added first. */
export async function fetchTrendingAdds(fetchImpl: typeof fetch = fetch): Promise<TrendingAdds> {
  const res = await fetchImpl(TRENDING_URL, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`Sleeper's trending list answered ${res.status}`)
  const parsed = trendingSchema.safeParse(await res.json())
  if (!parsed.success) throw new Error(`Sleeper's trending list is not what it was: ${parsed.error.issues[0].message}`)
  return parsed.data
}

export interface WaiverReport {
  season: number
  /** The latest finished week; null = none yet, so nothing was read. */
  week: number | null
  listed: number
  stored: number
  /** Ids we hold no player for. */
  unknown: number
  /** Kickers and defenses, which the row does not show. */
  otherPositions: number
  error: string | null
}

export async function ingestWaiverAdds(
  db: HighlightsDb,
  at: { season: number; week: number | null },
  now: string,
  read: () => Promise<TrendingAdds>,
  dryRun: boolean,
): Promise<WaiverReport> {
  const report: WaiverReport = { ...at, listed: 0, stored: 0, unknown: 0, otherPositions: 0, error: null }
  const { season, week } = at
  if (week === null) return report
  try {
    const listed = await read()
    report.listed = listed.length
    const positions = await readPositions(db, listed.map((l) => l.player_id))
    report.unknown = listed.filter((l) => !positions.has(l.player_id)).length
    const rows = listed
      .map((l, i) => ({ player_id: l.player_id, adds: l.count, rank: i + 1 }))
      .filter((r) => POSITIONS.includes(positions.get(r.player_id) ?? ''))
    report.otherPositions = listed.length - report.unknown - rows.length
    if (rows.length === 0) throw new Error(`none of Sleeper's ${listed.length} most-added players is one we can show; last list kept`)
    if (!dryRun) await replaceWaiverAdds(db, { season, week }, rows, now)
    report.stored = rows.length
  } catch (err) {
    report.error = err instanceof Error ? err.message : String(err)
  }
  return report
}
