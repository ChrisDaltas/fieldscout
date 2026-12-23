import { afterEach, describe, expect, it, vi } from 'vitest'

import { EMPTY_HUB, EMPTY_PAGE, HUB, MINE, PAGE, PATRIOTS_LIST } from '@/components/highlights/highlights.fixtures'

import { highlightClipsUrl, readHighlightClips, readHighlightsHub, readHighlightsPage, readMyHighlights } from './use-highlights'

function answer(status: number, body: unknown) {
  const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
afterEach(() => vi.unstubAllGlobals())

describe('the page read', () => {
  it('returns the page, an empty one included', async () => {
    answer(200, PAGE)
    expect((await readHighlightsPage()).week).toBe(15)
    answer(200, EMPTY_PAGE)
    expect((await readHighlightsPage()).week).toBeNull()
  })
  it('the first version’s answer is a failure, not a page with rows missing', async () => {
    answer(200, HUB)
    await expect(readHighlightsPage()).rejects.toThrow('unexpected answer')
    answer(200, { ...PAGE, playersOfTheWeek: { QB: [], RB: [] } })
    await expect(readHighlightsPage()).rejects.toThrow('unexpected answer')
  })
  it('throws the server’s own message', async () => {
    answer(503, { error: 'Highlights are not set up yet' })
    await expect(readHighlightsPage()).rejects.toThrow('Highlights are not set up yet')
  })
})

describe('your players', () => {
  it('returns them, or throws', async () => {
    const fetchMock = answer(200, MINE)
    expect((await readMyHighlights()).players).toHaveLength(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/highlights/mine')
    answer(200, {})
    await expect(readMyHighlights()).rejects.toThrow('unexpected answer')
    answer(500, { error: 'Your leagues didn’t load' })
    await expect(readMyHighlights()).rejects.toThrow('Your leagues didn’t load')
  })
})

describe('the hub read', () => {
  it('returns the hub, an empty one included', async () => {
    answer(200, HUB)
    expect((await readHighlightsHub()).week).toBe(15)
    answer(200, EMPTY_HUB)
    expect((await readHighlightsHub()).week).toBeNull()
  })
  it('throws the server’s own message on a failure', async () => {
    answer(503, { error: 'Highlights are not set up yet' })
    await expect(readHighlightsHub()).rejects.toThrow('Highlights are not set up yet')
  })
  it('throws with the status when the failure isn’t JSON', async () => {
    answer(500, '<html>')
    await expect(readHighlightsHub()).rejects.toThrow('Highlights failed (500)')
  })
  it('a 200 of the wrong shape is a failure, not an empty hub', async () => {
    answer(200, {})
    await expect(readHighlightsHub()).rejects.toThrow('unexpected answer')
  })
})

describe('the clips read', () => {
  it('asks for a player or a team, and passes the cursor on', async () => {
    expect(highlightClipsUrl({ kind: 'player', id: 'p-1' }, null)).toBe('/api/highlights/clips?player=p-1')
    const fetchMock = answer(200, PATRIOTS_LIST)
    await readHighlightClips({ kind: 'team', abbr: 'NE' }, 'a=b')
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/highlights/clips?team=NE&cursor=a%3Db')
  })
  it('throws on a failure and on a wrong shape', async () => {
    answer(400, { error: 'Unknown player' })
    await expect(readHighlightClips({ kind: 'player', id: 'x' }, null)).rejects.toThrow('Unknown player')
    answer(200, { clips: null })
    await expect(readHighlightClips({ kind: 'player', id: 'x' }, null)).rejects.toThrow('unexpected answer')
  })
})
