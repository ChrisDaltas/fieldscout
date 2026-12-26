import { describe, expect, it, vi } from 'vitest'

import { fetchTrendingAdds } from './ingest-waivers'

const answer = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }))

describe('fetchTrendingAdds', () => {
  it('asks once, for a week of adds', async () => {
    const f = answer([{ player_id: '9226', count: 120, extra: 1 }])
    expect(await fetchTrendingAdds(f)).toEqual([{ player_id: '9226', count: 120 }])
    expect(f.mock.calls.map((c) => c[0])).toEqual(['https://api.sleeper.app/v1/players/nfl/trending/add?lookback_hours=168&limit=50'])
  })

  it.each([
    ['an error', [], 503, '503'],
    ['an empty list', [], 200, 'not what it was'],
    ['another shape', [{ id: 1 }], 200, 'not what it was'],
  ])('throws on %s', async (_, body, status, message) => {
    await expect(fetchTrendingAdds(answer(body, status))).rejects.toThrow(message)
  })
})
