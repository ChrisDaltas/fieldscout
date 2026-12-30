import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { playerInHand, playerPoolQuery, poolAt, searchInHand, type PlayerPool, type PoolPlayerRow } from './use-player-pool'

const player = (id: string, full_name: string, over: Partial<PoolPlayerRow> = {}): PoolPlayerRow => ({
  id,
  full_name,
  search_name: full_name.toLowerCase().replace(/[^a-z]/g, ''),
  position: 'WR',
  team: 'PHI',
  headshot_url: null,
  status: null,
  adp: null,
  bye_week: null,
  depth_chart_order: null,
  depth_chart_position: null,
  current_pts: 0,
  current_games: 0,
  last_pts: 0,
  last_games: 0,
  projected_pts: null,
  games_left: null,
  stats_last: {},
  stats_current: {},
  ...over,
})
const pool = (players: PoolPlayerRow[]): PlayerPool => ({ players, scoring: 'ppr', season: { current: 2026, last: 2025, default: 'current' } })

function clientWith(players: PoolPlayerRow[]) {
  const client = new QueryClient()
  client.setQueryData(playerPoolQuery('ppr').queryKey, pool(players))
  return client
}

const players = [
  player('1', 'A.J. Brown', { adp: 12 }),
  player('2', 'Amon-Ra St. Brown', { team: 'DET', adp: 5 }),
  player('3', 'Noah Brown', { team: 'WAS' }),
  player('4', 'Jalen Hurts', { position: 'QB', adp: 30 }),
]
const names = (rows: PoolPlayerRow[] | undefined) => rows?.map((p) => p.full_name)

describe('searchInHand — the server search, answered here', () => {
  it('matches by name in ADP order, players without one last', () => {
    expect(names(searchInHand(clientWith(players), 'brown', { limit: 8 }))).toEqual(['Amon-Ra St. Brown', 'A.J. Brown', 'Noah Brown'])
  })
  it('finds A.J. Brown from "aj brown"', () => {
    expect(names(searchInHand(clientWith(players), ' aj brown ', { limit: 8 }))).toEqual(['A.J. Brown'])
  })
  it('narrows to a position, a team code only when asked, and the limit', () => {
    const client = clientWith(players)
    expect(names(searchInHand(client, 'a', { limit: 8, position: 'QB' }))).toEqual(['Jalen Hurts'])
    expect(names(searchInHand(client, 'phi', { limit: 8 }))).toEqual([])
    expect(names(searchInHand(client, 'phi', { limit: 8, matchTeam: true }))).toEqual(['A.J. Brown', 'Jalen Hurts'])
    expect(searchInHand(client, 'brown', { limit: 1 })).toHaveLength(1)
  })
  it('says nothing — not "no matches" — with no pool here or nothing typed', () => {
    expect(searchInHand(new QueryClient(), 'brown', { limit: 8 })).toBeUndefined()
    expect(searchInHand(clientWith(players), '  ', { limit: 8 })).toBeUndefined()
  })
})

describe('playerInHand and poolAt', () => {
  it('finds a player in any pool here, else null', () => {
    expect(playerInHand(clientWith(players), '4')?.full_name).toBe('Jalen Hurts')
    expect(playerInHand(clientWith(players), 'nobody')).toBeNull()
    expect(playerInHand(new QueryClient(), '4')).toBeNull()
  })
  it('no positions means every position', () => {
    expect(poolAt(players, ['QB'])).toHaveLength(1)
    expect(poolAt(players, null)).toHaveLength(4)
    expect(poolAt(players, [])).toHaveLength(4)
  })
})

describe('a bad answer is an error, never "no players"', () => {
  afterEach(() => vi.unstubAllGlobals())
  const read = (status: number, body: unknown) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))
    return new QueryClient().fetchQuery({ ...playerPoolQuery('ppr'), retry: false })
  }
  it('throws on a failed read, and on a body without players or seasons', async () => {
    await expect(read(500, { error: 'database down' })).rejects.toThrow('database down')
    await expect(read(200, {})).rejects.toThrow('without its players or seasons')
    await expect(read(200, { players: [] })).rejects.toThrow('without its players or seasons')
    await expect(read(200, pool(players))).resolves.toMatchObject({ scoring: 'ppr' })
  })
})
