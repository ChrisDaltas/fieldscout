import { describe, expect, it } from 'vitest'

import type { FeedItem } from '@/lib/personas/feeds'

import { createFeedReader } from './ingest-feeds'
import { testChannel } from './ingest-fake'

const NFL = testChannel('nfl', null, 'NFL')
const entry = (id: string, published_at: string): FeedItem => ({ id: `yt:video:${id}`, title: `t ${id}`, url: '', summary: '', published_at })
const A = entry('aaaaaaaaaaa', '2026-12-20T00:00:00.000Z')
const B = entry('bbbbbbbbbbb', '2026-12-21T00:00:00.000Z')
const reader = (feeds: Record<string, FeedItem[] | Error>) =>
  createFeedReader({
    retryDelayMs: 0,
    fetchFeed: async (url) => {
      const hit = Object.entries(feeds).find(([k]) => url.includes(k))![1]
      if (hit instanceof Error) throw hit
      return hit
    },
  })

describe('the keyless feed reader', () => {
  it('joins the feeds, newest first, with no invented length', async () => {
    const r = reader({ channel_id: [B, A], UULF: [A], UUSH: [B] })
    const up = await r.listUploads(NFL, { since: '2026-12-20T12:00:00Z', maxPages: 1 })
    expect(up.items.map((i) => i.youtubeId)).toEqual(['bbbbbbbbbbb'])
    // The Shorts feed ends after `since`, so it may have left some out.
    expect(up.truncated).toBe(true)
    expect(await r.listShortIds(NFL, { since: '2026-12-20T12:00:00Z', maxPages: 1 })).toMatchObject({ ids: ['bbbbbbbbbbb'] })
    const { videos, goneIds } = await r.readVideos(['aaaaaaaaaaa', 'zzzzzzzzzzz'])
    expect(videos).toHaveLength(1)
    expect(videos[0]).toMatchObject({ durationSeconds: null, channelId: NFL.channelId })
    expect(goneIds).toEqual([])
  })

  it('an empty or failing feed is an error, and a failing Shorts feed only fails the Shorts', async () => {
    await expect(reader({ channel_id: [], UULF: [A], UUSH: [A] }).listUploads(NFL, { since: '2026-01-01', maxPages: 1 })).rejects.toThrow('no entries')
    const r = reader({ channel_id: [A], UULF: [A], UUSH: new Error('404') })
    expect((await r.listUploads(NFL, { since: '2026-01-01', maxPages: 1 })).items).toHaveLength(1)
    await expect(r.listShortIds(NFL, { since: '2026-01-01', maxPages: 1 })).rejects.toThrow('404')
  })
})
