import { type FeedItem, fetchFeed } from '@/lib/personas/feeds'

import type { HighlightChannel } from './channels'
import type { HighlightsReader } from './ingest'
import type { UploadItem, YouTubeVideo } from './youtube'

/**
 * A keyless reader for the LOCAL preview (scripts/dev-seed-highlights.ts):
 * YouTube's public feeds hold a playlist's latest 15 videos. A feed gives no
 * length (null, never guessed) and cannot say a video is gone, so `goneIds`
 * is always empty. Production uses the Data API.
 */

const FEED = 'https://www.youtube.com/feeds/videos.xml'
const TRIES = 3

export interface FeedReaderOptions {
  fetchFeed?: (url: string) => Promise<FeedItem[]>
  /** Between tries: these feeds fail now and then. */
  retryDelayMs?: number
}

export function createFeedReader(options: FeedReaderOptions = {}): HighlightsReader {
  const read = options.fetchFeed ?? fetchFeed
  const videos = new Map<string, YouTubeVideo>()
  const feeds = new Map<string, Promise<UploadItem[]>>()

  async function load(channel: HighlightChannel, query: string): Promise<UploadItem[]> {
    for (let attempt = 1; ; attempt++) {
      try {
        const entries = await read(`${FEED}?${query}`)
        // The parser answers [] for a page it cannot read.
        if (entries.length === 0) throw new Error(`the feed ${query} has no entries`)
        return entries.map((entry) => {
          const youtubeId = /^yt:video:([A-Za-z0-9_-]{11})$/.exec(entry.id)?.[1]
          if (!youtubeId || !entry.published_at) throw new Error(`the feed ${query} has an entry that is not a dated video`)
          videos.set(youtubeId, {
            youtubeId,
            channelId: channel.channelId,
            title: entry.title,
            publishedAt: entry.published_at,
            durationSeconds: null,
            thumbnailUrl: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
            liveState: 'none',
            privacyStatus: 'public',
            uploadStatus: 'processed',
          })
          return { youtubeId, title: entry.title, publishedAt: entry.published_at }
        })
      } catch (err) {
        if (attempt >= TRIES) throw err
        await new Promise((resolve) => setTimeout(resolve, options.retryDelayMs ?? 1000))
      }
    }
  }

  const feed = (channel: HighlightChannel, query: string) => {
    const cached = feeds.get(query) ?? load(channel, query)
    feeds.set(query, cached)
    return cached
  }
  const playlist = (channel: HighlightChannel, prefix: 'UULF' | 'UUSH') =>
    feed(channel, `playlist_id=${prefix}${channel.channelId.slice(2)}`)
  const newer = (items: readonly UploadItem[], since: string) =>
    items.filter((i) => Date.parse(i.publishedAt) > Date.parse(since))

  return {
    unitsUsed: 0,

    async listUploads(channel, { since }) {
      const lists =
        channel.kind === 'network'
          ? [await playlist(channel, 'UUSH')]
          : [
              await feed(channel, `channel_id=${channel.channelId}`),
              await playlist(channel, 'UULF'),
              // A failed Shorts feed is reported by listShortIds.
              await playlist(channel, 'UUSH').catch(() => []),
            ]
      const items = new Map(lists.flatMap((list) => newer(list, since)).map((i) => [i.youtubeId, i]))
      return {
        items: [...items.values()].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
        // A feed that does not reach back to `since` left something out.
        truncated: lists.some((list) => list.length > 0 && newer(list, since).length === list.length),
        unavailable: 0,
      }
    },

    async listShortIds(channel, { since }) {
      const shorts = await playlist(channel, 'UUSH')
      return { ids: newer(shorts, since).map((i) => i.youtubeId), truncated: false }
    },

    async readVideos(ids) {
      return { videos: ids.flatMap((id) => videos.get(id) ?? []), goneIds: [] }
    },
  }
}
