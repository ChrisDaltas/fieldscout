import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  stats: { status: 200, body: {} as object },
  core: { status: 200, body: {} as object },
  lines: vi.fn(),
}))
vi.mock('@/lib/players/player-stats-service', () => ({ readPlayerStats: async () => h.stats }))
vi.mock('@/lib/players/public-core-stats', () => ({ readPublicCoreStats: async () => h.core }))
vi.mock('@/lib/players/stats-cache', () => ({ publicClient: () => ({}) }))
vi.mock('@/lib/players/profile-stat-lines', async (original) => ({
  ...(await original<typeof import('@/lib/players/profile-stat-lines')>()),
  readProfileStatLines: h.lines,
}))

import { readPublicPlayerStats } from './public-player-stats'

beforeEach(() => {
  h.stats = { status: 200, body: { player: { id: 'p1' } } }
  h.core = { status: 200, body: { projections: 'sign_in' } }
  h.lines.mockReset().mockResolvedValue([])
})

describe('the public player page’s own reads', () => {
  it('lands under the keys the hooks read', async () => {
    const { queries } = await readPublicPlayerStats('p1')
    expect(queries.map((q) => q.queryKey)).toEqual([
      ['players', 'stats', 'p1'],
      ['player-core-stats', 'p1', 'espn_standard'],
      ['mobile-pprofile-stat-lines', 'p1', 2026],
    ])
  })

  it('any failed read throws, so an empty page is never cached', async () => {
    h.core = { status: 500, body: { error: 'down' } }
    await expect(readPublicPlayerStats('p1')).rejects.toThrow('down')
    h.core = { status: 200, body: {} }
    h.stats = { status: 500, body: { error: 'gone' } }
    await expect(readPublicPlayerStats('p1')).rejects.toThrow('gone')
    h.stats = { status: 200, body: {} }
    h.lines.mockRejectedValue(new Error('lines'))
    await expect(readPublicPlayerStats('p1')).rejects.toThrow('lines')
  })
})
