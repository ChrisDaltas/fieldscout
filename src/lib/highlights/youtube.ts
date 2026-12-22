import { z } from 'zod'

import { type FetchLike, readCapped } from '@/lib/news/ingest'

/**
 * A small YouTube Data API v3 client: playlistItems.list and videos.list,
 * one quota unit per request. search.list (100 units) is never used.
 * The API key travels in a header, so no URL holds it, and every error
 * message is scrubbed of it as well.
 */

const API = 'https://www.googleapis.com/youtube/v3'
const PAGE_SIZE = 50
const DEFAULT_TIMEOUT_MS = 15_000

export type YouTubeErrorKind =
  /** Missing, invalid, or not allowed to use the API. */
  | 'key'
  /** The daily quota or the rate limit is used up. */
  | 'quota'
  | 'playlist_not_found'
  /** No answer, a timeout, or a 5xx. */
  | 'network'
  /** An answer this client does not understand. */
  | 'unexpected'

export class YouTubeError extends Error {
  constructor(
    readonly kind: YouTubeErrorKind,
    message: string,
  ) {
    super(message)
    this.name = 'YouTubeError'
  }
}

export interface YouTubeClientOptions {
  apiKey: string | undefined
  fetch?: FetchLike
  /** Per request, body included. */
  timeoutMs?: number
  /** Ends every request when it fires — a run-wide budget. */
  signal?: AbortSignal
}

export interface UploadItem {
  youtubeId: string
  title: string
  /** When the video went public (not when it joined the playlist). */
  publishedAt: string
}

export interface UploadsResult {
  /** Newest first, only items published after `since`. */
  items: UploadItem[]
  /** True when the page cap stopped the read before `since` was reached:
   *  older videos were left unread. */
  truncated: boolean
  /** Private or deleted entries, which carry no publish date. */
  unavailable: number
}

export interface YouTubeVideo {
  youtubeId: string
  channelId: string
  title: string
  publishedAt: string
  /** null = YouTube gives no length (a stream that has not ended). */
  durationSeconds: number | null
  thumbnailUrl: string
  /** 'none' for an ordinary video, else 'live' or 'upcoming'. */
  liveState: 'none' | 'live' | 'upcoming'
  privacyStatus: string
  uploadStatus: string
}

export interface VideosResult {
  videos: YouTubeVideo[]
  /** Asked for but not returned: deleted, private or taken down. */
  goneIds: string[]
}

export interface YouTubeClient {
  /** Quota units spent so far, failed requests included. */
  readonly unitsUsed: number
  listUploads(playlistId: string, options: { since?: string | null; maxPages: number }): Promise<UploadsResult>
  listVideos(ids: readonly string[]): Promise<VideosResult>
}

const instant = z.iso.datetime({ offset: true })

const playlistPageSchema = z.object({
  nextPageToken: z.string().min(1).optional(),
  items: z.array(
    z.object({
      snippet: z.object({ title: z.string() }),
      contentDetails: z.object({ videoId: z.string().min(1), videoPublishedAt: instant.optional() }),
    }),
  ),
})

const thumbnail = z.object({ url: z.url() }).optional()

const videosPageSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      snippet: z.object({
        title: z.string(),
        channelId: z.string().min(1),
        publishedAt: instant,
        liveBroadcastContent: z.enum(['none', 'live', 'upcoming']).default('none'),
        thumbnails: z.object({
          default: thumbnail,
          medium: thumbnail,
          high: thumbnail,
          standard: thumbnail,
          maxres: thumbnail,
        }),
      }),
      contentDetails: z.object({ duration: z.string().optional() }),
      status: z.object({ privacyStatus: z.string(), uploadStatus: z.string() }),
    }),
  ),
})

const errorBodySchema = z.object({
  error: z.object({
    errors: z.array(z.object({ reason: z.string().optional() })).default([]),
    details: z.array(z.object({ reason: z.string().optional() })).default([]),
  }),
})

/** ISO-8601 duration ("PT1H2M3S") to seconds; null when it is not one. */
export function parseDuration(iso: string): number | null {
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso)
  if (!m || !/\d/.test(iso)) return null
  const [w, d, h, min, s] = m.slice(1).map((v) => Number(v ?? 0))
  return (((w * 7 + d) * 24 + h) * 60 + min) * 60 + s
}

const QUOTA_REASONS = new Set([
  'quotaExceeded',
  'dailyLimitExceeded',
  'rateLimitExceeded',
  'userRateLimitExceeded',
  'RATE_LIMIT_EXCEEDED',
])

function classifyHttpError(status: number, body: string): { kind: YouTubeErrorKind; reasons: string[] } {
  let reasons: string[] = []
  try {
    const parsed = errorBodySchema.safeParse(JSON.parse(body))
    if (parsed.success) {
      const { errors, details } = parsed.data.error
      reasons = [...errors, ...details].flatMap((e) => (e.reason ? [e.reason] : []))
    }
  } catch {
    // Not JSON: the status alone decides.
  }
  if (status === 429 || reasons.some((r) => QUOTA_REASONS.has(r))) return { kind: 'quota', reasons }
  if (reasons.includes('playlistNotFound')) return { kind: 'playlist_not_found', reasons }
  if (reasons.includes('API_KEY_INVALID') || reasons.includes('keyInvalid') || status === 401 || status === 403) {
    return { kind: 'key', reasons }
  }
  return { kind: status >= 500 ? 'network' : 'unexpected', reasons }
}

export function createYouTubeClient(options: YouTubeClientOptions): YouTubeClient {
  const apiKey = options.apiKey?.trim() ?? ''
  if (!apiKey) throw new YouTubeError('key', 'YouTube API key is missing')
  const doFetch: FetchLike = options.fetch ?? ((u, i) => fetch(u, i))
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  let unitsUsed = 0

  const scrub = (text: string) =>
    text
      .replaceAll(apiKey, '[key]')
      .replaceAll(encodeURIComponent(apiKey), '[key]')
      .replace(/([?&]key=)[^&\s"']+/gi, '$1[key]')

  async function request<T>(
    resource: 'playlistItems' | 'videos',
    params: Record<string, string>,
    schema: z.ZodType<T>,
  ): Promise<T> {
    const signals = [AbortSignal.timeout(timeoutMs), ...(options.signal ? [options.signal] : [])]
    unitsUsed += 1
    let status: number
    let ok: boolean
    let body: string
    try {
      const res = await doFetch(`${API}/${resource}?${new URLSearchParams(params)}`, {
        headers: { accept: 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.any(signals),
      })
      status = res.status
      ok = res.ok
      body = await readCapped(res)
    } catch (err) {
      const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
      const why = timedOut ? 'timed out' : err instanceof Error ? err.message : String(err)
      throw new YouTubeError('network', scrub(`YouTube ${resource}: ${why}`))
    }
    if (!ok) {
      const { kind, reasons } = classifyHttpError(status, body)
      const why = reasons.length > 0 ? ` (${reasons.join(', ')})` : ''
      throw new YouTubeError(kind, scrub(`YouTube ${resource}: HTTP ${status}${why}`))
    }
    let json: unknown
    try {
      json = JSON.parse(body)
    } catch {
      throw new YouTubeError('unexpected', `YouTube ${resource}: the answer is not JSON`)
    }
    const parsed = schema.safeParse(json)
    if (!parsed.success) {
      const where = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`)
      throw new YouTubeError('unexpected', scrub(`YouTube ${resource}: unexpected answer (${where.join('; ')})`))
    }
    return parsed.data
  }

  return {
    get unitsUsed() {
      return unitsUsed
    },

    async listUploads(playlistId, { since, maxPages }) {
      const sinceMs = since ? Date.parse(since) : null
      if (Number.isNaN(sinceMs)) throw new Error(`listUploads: "${since}" is not a date`)
      if (!Number.isInteger(maxPages) || maxPages < 1) throw new Error('listUploads: maxPages must be at least 1')
      const items: UploadItem[] = []
      let unavailable = 0
      let pageToken: string | undefined
      for (let page = 1; ; page++) {
        const data = await request(
          'playlistItems',
          {
            part: 'snippet,contentDetails',
            playlistId,
            maxResults: String(PAGE_SIZE),
            ...(pageToken ? { pageToken } : {}),
          },
          playlistPageSchema,
        )
        let reached = false
        for (const { snippet, contentDetails } of data.items) {
          const publishedAt = contentDetails.videoPublishedAt
          if (!publishedAt) unavailable += 1
          else if (sinceMs !== null && Date.parse(publishedAt) <= sinceMs) reached = true
          else items.push({ youtubeId: contentDetails.videoId, title: snippet.title, publishedAt })
        }
        pageToken = data.nextPageToken
        // The page that reaches the watermark is read to its end: a video
        // made public late can sit just below an older one.
        const done = reached || !pageToken
        if (done || page >= maxPages) return { items, unavailable, truncated: !done }
      }
    },

    async listVideos(ids) {
      const unique = [...new Set(ids)]
      const videos: YouTubeVideo[] = []
      for (let i = 0; i < unique.length; i += PAGE_SIZE) {
        const data = await request(
          'videos',
          { part: 'snippet,contentDetails,status', id: unique.slice(i, i + PAGE_SIZE).join(',') },
          videosPageSchema,
        )
        for (const { id, snippet, contentDetails, status } of data.items) {
          const t = snippet.thumbnails
          const live = snippet.liveBroadcastContent
          videos.push({
            youtubeId: id,
            channelId: snippet.channelId,
            title: snippet.title,
            publishedAt: snippet.publishedAt,
            durationSeconds: live === 'none' && contentDetails.duration ? parseDuration(contentDetails.duration) : null,
            thumbnailUrl:
              (t.maxres ?? t.standard ?? t.high ?? t.medium ?? t.default)?.url ??
              `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            liveState: live,
            ...status,
          })
        }
      }
      const returned = new Set(videos.map((v) => v.youtubeId))
      return { videos, goneIds: unique.filter((id) => !returned.has(id)) }
    },
  }
}
