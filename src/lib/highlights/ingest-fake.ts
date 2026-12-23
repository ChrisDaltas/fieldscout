import type { HighlightChannel } from './channels'
import type { HighlightsReader } from './ingest'
import type { YouTubeVideo } from './youtube'

/** A YouTube made of arrays, for the ingest tests. */

export function testChannel(key: string, team: string | null, label: string): HighlightChannel {
  const tail = key.replace(/[^a-z0-9]/g, '').padEnd(22, '0')
  return { key, kind: team ? 'team' : key.includes('network') ? 'network' : 'nfl', channelId: `UC${tail}`, uploadsPlaylistId: `UU${tail}`, team, label }
}

export function testVideo(channel: HighlightChannel, id: string, title: string, publishedAt: string, over: Partial<YouTubeVideo> = {}): YouTubeVideo {
  return {
    youtubeId: id.padEnd(11, '_'),
    channelId: channel.channelId,
    title,
    publishedAt,
    durationSeconds: 60,
    thumbnailUrl: `https://i.ytimg.com/vi/${id}/hq.jpg`,
    liveState: 'none',
    privacyStatus: 'public',
    uploadStatus: 'processed',
    ...over,
  }
}

export class FakeReader implements HighlightsReader {
  unitsUsed = 0
  videos: YouTubeVideo[] = []
  shorts = new Set<string>()
  /** Throw from here to fail a call. */
  onUploads: (channel: HighlightChannel) => void = () => {}
  onShorts: (channel: HighlightChannel) => void = () => {}
  onDetails: (ids: readonly string[]) => void = () => {}
  truncated = new Set<string>()
  uploadCalls: Array<{ key: string; since: string }> = []
  detailCalls: string[][] = []

  async listUploads(channel: HighlightChannel, { since }: { since: string; maxPages: number }) {
    this.unitsUsed += 1
    this.uploadCalls.push({ key: channel.key, since })
    this.onUploads(channel)
    const items = this.videos
      .filter((v) => v.channelId === channel.channelId && Date.parse(v.publishedAt) > Date.parse(since))
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .map(({ youtubeId, title, publishedAt }) => ({ youtubeId, title, publishedAt }))
    return { items, truncated: this.truncated.has(channel.key), unavailable: 0 }
  }

  async listShortIds(channel: HighlightChannel) {
    this.unitsUsed += 1
    this.onShorts(channel)
    return { ids: [...this.shorts], truncated: false }
  }

  async readVideos(ids: readonly string[]) {
    this.unitsUsed += 1
    this.detailCalls.push([...ids])
    this.onDetails(ids)
    const videos = this.videos.filter((v) => ids.includes(v.youtubeId))
    return { videos, goneIds: ids.filter((id) => !videos.some((v) => v.youtubeId === id)) }
  }
}
