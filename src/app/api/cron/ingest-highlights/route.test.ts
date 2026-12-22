import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ingestHighlights } from '@/lib/highlights/ingest'
import { HighlightsNotReadyError } from '@/lib/highlights/ingest-store'

import { GET } from './route'

const revalidateTag = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidateTag }))
vi.mock('@/lib/supabase/admin', () => ({ createTypedAdminClient: () => ({}) }))
vi.mock('@/lib/highlights/ingest', () => ({ ingestHighlights: vi.fn(), youtubeReader: () => ({}) }))

const ingest = vi.mocked(ingestHighlights)
const call = (secret = 's3cret') => GET(new Request('http://x/api', { headers: { authorization: `Bearer ${secret}` } }))
const report = (outcome: string, wrote: boolean) =>
  ({ outcome, wrote, sources: [], recheck: { error: null }, totals: {}, quotaUnits: 0, nothingNew: null }) as never

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', 's3cret')
  vi.stubEnv('YOUTUBE_DATA_API_KEY', 'k')
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('GET /api/cron/ingest-highlights', () => {
  it('refuses a wrong secret', async () => {
    expect((await call('nope')).status).toBe(401)
    expect(ingest).not.toHaveBeenCalled()
  })

  it('no YouTube key: a named 503 and no run', async () => {
    vi.stubEnv('YOUTUBE_DATA_API_KEY', ' ')
    const res = await call()
    expect([res.status, (await res.json()).reason]).toEqual([503, 'youtube_key_missing'])
    expect(ingest).not.toHaveBeenCalled()
  })

  it('no tables: a named 503', async () => {
    ingest.mockRejectedValueOnce(new HighlightsNotReadyError())
    const res = await call()
    expect([res.status, (await res.json()).reason]).toEqual([503, 'migration_229_missing'])
    expect(revalidateTag).not.toHaveBeenCalled()
  })

  it.each([['ok', 200], ['partial', 207], ['failed', 500]])('%s answers %i', async (outcome, status) => {
    ingest.mockResolvedValueOnce(report(outcome, true))
    expect((await call()).status).toBe(status)
    expect(revalidateTag).toHaveBeenCalledWith('highlights')
  })

  it('a run that wrote nothing leaves the cache alone; a throw is a 500', async () => {
    ingest.mockResolvedValueOnce(report('ok', false))
    await call()
    expect(revalidateTag).not.toHaveBeenCalled()
    ingest.mockRejectedValueOnce(new Error('no players'))
    const res = await call()
    expect([res.status, (await res.json()).error]).toEqual([500, 'no players'])
  })
})
