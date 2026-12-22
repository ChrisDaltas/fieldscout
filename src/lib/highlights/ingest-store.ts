import type { SupabaseClient } from '@supabase/supabase-js'

import { pageAll } from '@/lib/supabase/page-all'
import { isMissingSchemaObject, type PostgrestErrorLike } from '@/lib/supabase/postgrest-errors'
import type { Database } from '@/types/database'

import type { HighlightChannel } from './channels'
import type { ClipReading, MatchGame } from './match'
import type { YouTubeVideo } from './youtube'

/** The database side of the weekly ingest (ingest.ts): every read and write
 *  of the four highlights tables. A failed statement throws. */

export type HighlightsDb = SupabaseClient<Database>

const TABLES = ['video_sources', 'videos', 'video_players', 'video_teams']

/** Migration 229 is not on this database yet. */
export class HighlightsNotReadyError extends Error {
  constructor() {
    super('the highlights tables are not in this database yet (migration 229)')
    this.name = 'HighlightsNotReadyError'
  }
}

function check(error: PostgrestErrorLike | null, what: string): void {
  if (!error) return
  if (isMissingSchemaObject(error, TABLES)) throw new HighlightsNotReadyError()
  throw new Error(`${what} failed: ${error.message}`)
}

export interface SourceState {
  channel: HighlightChannel
  isActive: boolean
  lastPublishedAt: string | null
}

/** Compares video_sources with channels.ts and, unless `dryRun`, writes the
 *  rows that are missing or differ. is_active is never written. */
export async function syncSources(
  db: HighlightsDb,
  channels: readonly HighlightChannel[],
  now: string,
  dryRun: boolean,
): Promise<SourceState[]> {
  const { data, error } = await db.from('video_sources').select('*')
  check(error, 'video_sources read')
  const stored = new Map((data ?? []).map((row) => [row.key, row]))
  const states: SourceState[] = []
  for (const channel of channels) {
    const row = {
      key: channel.key,
      youtube_channel_id: channel.channelId,
      uploads_playlist_id: channel.uploadsPlaylistId,
      kind: channel.team ? 'team' : 'nfl',
      nfl_team: channel.team,
      label: channel.label,
    }
    const old = stored.get(channel.key)
    // The watermark belongs to the channel: a corrected id starts over.
    const moved = old !== undefined && old.youtube_channel_id !== channel.channelId
    const same = old && (Object.keys(row) as Array<keyof typeof row>).every((k) => old[k] === row[k])
    if (!same && !dryRun) {
      const write = await db
        .from('video_sources')
        .upsert({ ...row, updated_at: now, ...(moved ? { last_published_at: null } : {}) }, { onConflict: 'key' })
      check(write.error, `video_sources write (${channel.key})`)
    }
    states.push({ channel, isActive: old?.is_active ?? true, lastPublishedAt: moved ? null : (old?.last_published_at ?? null) })
  }
  return states
}

export async function moveWatermark(db: HighlightsDb, key: string, publishedAt: string, now: string): Promise<void> {
  const { data, error } = await db
    .from('video_sources')
    .update({ last_published_at: publishedAt, updated_at: now })
    .eq('key', key)
    .select('key')
  check(error, 'watermark write')
  if (data?.length !== 1) throw new Error(`watermark write matched ${data?.length ?? 0} rows for ${key}`)
}

/** The newest season with games, up to `maxSeason`: in spring the coming
 *  season has no schedule yet and stored clips still need their re-check. */
export async function loadSeasonGames(db: HighlightsDb, maxSeason: number): Promise<{ season: number; games: MatchGame[] }> {
  const latest = await db
    .from('nfl_games')
    .select('season')
    .lte('season', maxSeason)
    .order('season', { ascending: false })
    .limit(1)
  check(latest.error, 'nfl_games read')
  const season = latest.data?.[0]?.season
  if (season === undefined) throw new Error(`no NFL games up to season ${maxSeason} — load the schedule first`)
  const games = await pageAll<MatchGame>((from, to) =>
    db
      .from('nfl_games')
      .select('id, season, week, home_team, away_team, kickoff_at', { count: 'exact' })
      .eq('season', season)
      .order('id')
      .range(from, to),
  )
  return { season, games }
}

export interface KnownClip {
  durationSeconds: number | null
  isShort: boolean
}

export async function readKnownClips(db: HighlightsDb, ids: readonly string[]): Promise<Map<string, KnownClip>> {
  const { data, error } = await db.from('videos').select('youtube_id, duration_s, is_short').in('youtube_id', [...ids])
  check(error, 'videos read')
  return new Map((data ?? []).map((v) => [v.youtube_id, { durationSeconds: v.duration_s, isShort: v.is_short }]))
}

export interface NewClip {
  video: YouTubeVideo
  reading: ClipReading
  isShort: boolean
  durationSeconds: number | null
}

/** One batch of clips, then their links. hidden_at is never named, so a
 *  hidden clip stays hidden. */
export async function storeClips(db: HighlightsDb, sourceKey: string, clips: readonly NewClip[], now: string): Promise<void> {
  if (clips.length === 0) return
  const { error } = await db.from('videos').upsert(
    clips.map(({ video, reading, isShort, durationSeconds }) => ({
      youtube_id: video.youtubeId,
      source_key: sourceKey,
      title: video.title.slice(0, 200),
      type: reading.type,
      thumbnail_url: video.thumbnailUrl,
      duration_s: durationSeconds,
      is_short: isShort,
      published_at: video.publishedAt,
      season: reading.season,
      week: reading.week,
      game_id: reading.game.gameId,
      last_checked_at: now,
    })),
    { onConflict: 'youtube_id' },
  )
  check(error, 'videos write')
  await replacePlayers(db, clips)
  await replaceTeams(db, clips)
}

/** Removes the links that are gone or changed before adding, so a clip never
 *  has two featured players on the way. Unchanged links are not touched. */
async function replacePlayers(db: HighlightsDb, clips: readonly NewClip[]): Promise<void> {
  const ids = clips.map((c) => c.video.youtubeId)
  const { data, error } = await db.from('video_players').select('video_id, player_id, focus, confidence, rule').in('video_id', ids)
  check(error, 'video_players read')
  const adds: Database['public']['Tables']['video_players']['Insert'][] = []
  for (const { video, reading } of clips) {
    const old = (data ?? []).filter((r) => r.video_id === video.youtubeId)
    const want = reading.players.map((p) => ({
      video_id: video.youtubeId,
      player_id: p.playerId,
      focus: p.role,
      confidence: p.confidence,
      rule: p.rule,
    }))
    const kept = (a: (typeof want)[number], b: (typeof old)[number]) =>
      a.player_id === b.player_id && a.focus === b.focus && a.rule === b.rule && a.confidence === Number(b.confidence)
    const stale = old.filter((o) => !want.some((w) => kept(w, o))).map((o) => o.player_id)
    if (stale.length > 0) {
      const gone = await db.from('video_players').delete().eq('video_id', video.youtubeId).in('player_id', stale)
      check(gone.error, 'video_players delete')
    }
    adds.push(...want.filter((w) => !old.some((o) => kept(w, o))))
  }
  if (adds.length > 0) check((await db.from('video_players').insert(adds)).error, 'video_players write')
}

async function replaceTeams(db: HighlightsDb, clips: readonly NewClip[]): Promise<void> {
  const ids = clips.map((c) => c.video.youtubeId)
  const { data, error } = await db.from('video_teams').select('video_id, nfl_team').in('video_id', ids)
  check(error, 'video_teams read')
  const adds: Database['public']['Tables']['video_teams']['Insert'][] = []
  for (const { video, reading } of clips) {
    const old = (data ?? []).filter((r) => r.video_id === video.youtubeId).map((r) => r.nfl_team)
    const stale = old.filter((t) => !reading.teams.includes(t))
    if (stale.length > 0) {
      const gone = await db.from('video_teams').delete().eq('video_id', video.youtubeId).in('nfl_team', stale)
      check(gone.error, 'video_teams delete')
    }
    adds.push(...reading.teams.filter((t) => !old.includes(t)).map((t) => ({ video_id: video.youtubeId, nfl_team: t })))
  }
  if (adds.length > 0) check((await db.from('video_teams').insert(adds)).error, 'video_teams write')
}

export interface StoredClip {
  youtube_id: string
  title: string
  thumbnail_url: string
  duration_s: number | null
}

/** Clips last checked before `before`, longest-unchecked first, hidden ones
 *  included. `sourceKeys` null = every source. */
export async function readDueClips(db: HighlightsDb, before: string, sourceKeys: readonly string[] | null): Promise<StoredClip[]> {
  return pageAll<StoredClip>((from, to) => {
    let query = db
      .from('videos')
      .select('youtube_id, title, thumbnail_url, duration_s', { count: 'exact' })
      .lt('last_checked_at', before)
    if (sourceKeys) query = query.in('source_key', [...sourceKeys])
    return query.order('last_checked_at').order('youtube_id').range(from, to)
  })
}

/** Writes what YouTube says now; returns how many clips changed. */
export async function refreshClips(
  db: HighlightsDb,
  stored: readonly StoredClip[],
  videos: readonly YouTubeVideo[],
  now: string,
): Promise<number> {
  const byId = new Map(stored.map((c) => [c.youtube_id, c]))
  const unchanged: string[] = []
  let changed = 0
  for (const video of videos) {
    const old = byId.get(video.youtubeId)
    if (!old) continue
    const next = {
      title: video.title.slice(0, 200) || old.title,
      thumbnail_url: video.thumbnailUrl,
      duration_s: video.durationSeconds ?? old.duration_s,
    }
    if (next.title === old.title && next.thumbnail_url === old.thumbnail_url && next.duration_s === old.duration_s) {
      unchanged.push(old.youtube_id)
      continue
    }
    const { error } = await db.from('videos').update({ ...next, last_checked_at: now }).eq('youtube_id', old.youtube_id)
    check(error, 'videos refresh')
    changed += 1
  }
  if (unchanged.length > 0) {
    const { error } = await db.from('videos').update({ last_checked_at: now }).in('youtube_id', unchanged)
    check(error, 'videos refresh')
  }
  return changed
}

/** Their links go with them (ON DELETE CASCADE). */
export async function deleteClips(db: HighlightsDb, ids: readonly string[]): Promise<number> {
  if (ids.length === 0) return 0
  const { error, count } = await db.from('videos').delete({ count: 'exact' }).in('youtube_id', [...ids])
  check(error, 'videos delete')
  return count ?? 0
}

export async function deleteUncheckedSince(
  db: HighlightsDb,
  cutoff: string,
  sourceKeys: readonly string[] | null,
): Promise<number> {
  let query = db.from('videos').delete({ count: 'exact' }).lt('last_checked_at', cutoff)
  if (sourceKeys) query = query.in('source_key', [...sourceKeys])
  const { error, count } = await query
  check(error, 'expired videos delete')
  return count ?? 0
}
