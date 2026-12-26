import { describe, expect, it } from 'vitest'

import { createYouTubeClient, parseDuration, YouTubeError } from './youtube'

const KEY = 'test-key-123'
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

function client(...answers: Array<Response | Error>) {
  const calls: Array<{ url: URL; init?: RequestInit }> = []
  const yt = createYouTubeClient({
    apiKey: KEY,
    fetch: async (url, init) => {
      calls.push({ url: new URL(url), init })
      const next = answers.shift()
      if (!next) throw new Error('unexpected request')
      if (next instanceof Error) throw next
      return next
    },
  })
  return { yt, calls }
}

const upload = (videoId: string, videoPublishedAt?: string) => ({
  snippet: { title: `title ${videoId}` },
  contentDetails: { videoId, videoPublishedAt },
})
const video = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  snippet: {
    title: 'T',
    channelId: 'UCx',
    publishedAt: '2026-12-22T04:44:00Z',
    liveBroadcastContent: 'none',
    thumbnails: { default: { url: 'https://i.ytimg.com/d.jpg' }, high: { url: 'https://i.ytimg.com/h.jpg' } },
    ...over,
  },
  contentDetails: { duration: 'PT1M33S' },
  status: { privacyStatus: 'public', uploadStatus: 'processed' },
})

async function failure(run: Promise<unknown>): Promise<YouTubeError> {
  const err = await run.then(
    () => null,
    (e: unknown) => e,
  )
  expect(err).toBeInstanceOf(YouTubeError)
  return err as YouTubeError
}

describe('parseDuration', () => {
  it.each([
    ['PT40S', 40],
    ['PT24M29S', 1469],
    ['PT2H32M1S', 9121],
    ['P1DT1S', 86401],
    ['P0D', 0],
  ])('%s', (iso, seconds) => expect(parseDuration(iso)).toBe(seconds))
  it.each(['', 'P', 'PT', '1:33'])('refuses "%s"', (iso) => expect(parseDuration(iso)).toBeNull())
})

describe('listUploads', () => {
  it('pages until the watermark and leaves older videos out', async () => {
    const { yt, calls } = client(
      json({ nextPageToken: 'p2', items: [upload('a', '2026-12-22T00:00:00Z'), upload('hidden')] }),
      json({ nextPageToken: 'p3', items: [upload('b', '2026-12-20T00:00:00Z'), upload('c', '2026-12-15T00:00:00Z')] }),
    )
    const got = await yt.listUploads('UUx', { since: '2026-12-15T00:00:00Z', maxPages: 5 })
    expect(got.items.map((i) => i.youtubeId)).toEqual(['a', 'b'])
    expect(got).toMatchObject({ truncated: false, unavailable: 1 })
    expect(calls.map((c) => c.url.searchParams.get('pageToken'))).toEqual([null, 'p2'])
    expect(calls[0].url.pathname).toBe('/youtube/v3/playlistItems')
    expect(calls[0].url.searchParams.get('maxResults')).toBe('50')
    expect(yt.unitsUsed).toBe(2)
  })

  it('says so when the page cap stops it short', async () => {
    const { yt } = client(json({ nextPageToken: 'p2', items: [upload('a', '2026-12-22T00:00:00Z')] }))
    expect(await yt.listUploads('UUx', { since: '2026-12-15T00:00:00Z', maxPages: 1 })).toMatchObject({ truncated: true })
  })

  it('refuses a bad watermark before spending anything', async () => {
    const { yt } = client()
    await expect(yt.listUploads('UUx', { since: 'soon', maxPages: 1 })).rejects.toThrow('not a date')
    expect(yt.unitsUsed).toBe(0)
  })
})

describe('listVideos', () => {
  it('asks 50 at a time and reports the ids that did not come back', async () => {
    const ids = Array.from({ length: 51 }, (_, i) => `v${i}`)
    const { yt, calls } = client(json({ items: ids.slice(0, 49).map((id) => video(id)) }), json({ items: [video('v50')] }))
    const got = await yt.listVideos([...ids, 'v0'])
    expect(got.goneIds).toEqual(['v49'])
    expect(got.videos).toHaveLength(50)
    expect(got.videos[0]).toEqual({
      youtubeId: 'v0',
      channelId: 'UCx',
      title: 'T',
      publishedAt: '2026-12-22T04:44:00Z',
      durationSeconds: 93,
      thumbnailUrl: 'https://i.ytimg.com/h.jpg',
      liveState: 'none',
      privacyStatus: 'public',
      uploadStatus: 'processed',
    })
    expect(calls.map((c) => c.url.searchParams.get('id')!.split(',').length)).toEqual([50, 1])
    expect(yt.unitsUsed).toBe(2)
  })

  it('gives a stream no length', async () => {
    const { yt } = client(json({ items: [video('a', { liveBroadcastContent: 'upcoming' })] }))
    expect((await yt.listVideos(['a'])).videos[0]).toMatchObject({ liveState: 'upcoming', durationSeconds: null })
  })

  it('makes no request for no ids', async () => {
    const { yt, calls } = client()
    expect(await yt.listVideos([])).toEqual({ videos: [], goneIds: [] })
    expect(calls).toHaveLength(0)
  })
})

describe('errors', () => {
  const apiError = (status: number, reason: string, detail?: string) =>
    json({ error: { code: status, errors: [{ reason }], details: detail ? [{ reason: detail }] : undefined } }, status)

  it.each([
    ['key', apiError(400, 'badRequest', 'API_KEY_INVALID')],
    ['key', apiError(403, 'forbidden', 'ACCESS_DENIED')],
    ['quota', apiError(403, 'quotaExceeded')],
    ['quota', apiError(429, 'rateLimitExceeded')],
    ['playlist_not_found', apiError(404, 'playlistNotFound')],
    ['network', new Response('<html>', { status: 503 })],
    ['network', new TypeError('fetch failed')],
    ['unexpected', new Response('<html>')],
    ['unexpected', json({ items: [{ nope: true }] })],
    ['unexpected', json({})],
    ['unexpected', apiError(400, 'invalidPageToken')],
  ] as const)('%s', async (kind, answer) => {
    const { yt } = client(answer)
    expect((await failure(yt.listUploads('UUx', { maxPages: 1 }))).kind).toBe(kind)
    expect(yt.unitsUsed).toBe(1)
  })

  it('refuses a missing key without a request', () => {
    for (const apiKey of [undefined, '', '  ']) {
      expect(() => createYouTubeClient({ apiKey })).toThrow(expect.objectContaining({ kind: 'key' }))
    }
  })

  it('calls a timeout a network error', async () => {
    const yt = createYouTubeClient({
      apiKey: KEY,
      timeoutMs: 5,
      fetch: (_url, init) =>
        new Promise((_, reject) => init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason))),
    })
    const err = await failure(yt.listVideos(['a']))
    expect(err).toMatchObject({ kind: 'network', message: 'YouTube videos: timed out' })
  })

  it('sends the key in a header only, and never repeats it', async () => {
    const { yt, calls } = client(new Error(`failed: https://x/?key=${KEY}&id=1 ${KEY}`))
    const err = await failure(yt.listVideos(['a']))
    expect(calls[0].url.href).not.toContain(KEY)
    expect(new Headers(calls[0].init?.headers).get('x-goog-api-key')).toBe(KEY)
    expect(`${err.message} ${err.stack} ${JSON.stringify(err)} ${String(err.cause)}`).not.toContain(KEY)
  })
})
