import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { onPlayerPage, parsePlayerPath, playerIdFromSegment, playerPageHref, playerPathFor, playerShareHref } from './player-routes'

describe('player addresses', () => {
  it('both, with the id encoded', () => {
    expect(playerPageHref('p1')).toBe('/app/players/p1')
    expect(playerPageHref('p1', null)).toBe('/app/players/p1')
    expect(playerPageHref('p1', 'L 1')).toBe('/app/players/p1?league=L+1')
    expect(playerShareHref('p1')).toBe('/players/p1')
    expect(playerShareHref('a/b c')).toBe('/players/a%2Fb%20c')
  })

  it('reads the id back from either, trailing slash or not', () => {
    for (const id of ['p1', 'PHI', 'a/b c', '50%']) {
      expect(parsePlayerPath(playerPageHref(id))).toEqual({ playerId: id, surface: 'app' })
      expect(parsePlayerPath(`${playerShareHref(id)}/`)).toEqual({ playerId: id, surface: 'public' })
    }
    expect(playerIdFromSegment('%E0%A4%A')).toBeNull()
  })

  it.each(['/app/players', '/app/players/', '/players', '/players/p1/log', '/app/players/p1/log', '/app/leagues/L1/players', '/players/%E0%A4%A'])(
    '%s is no player’s page',
    (pathname) => {
      expect(parsePlayerPath(pathname)).toBeNull()
      expect([playerPathFor(pathname, true), playerPathFor(pathname, false)]).toEqual([null, null])
    },
  )

  it('sends each visitor to the one for them', () => {
    expect(playerPathFor('/app/players/a%20b/', false)).toBe('/players/a%20b')
    expect(playerPathFor('/players/a%20b', true)).toBe('/app/players/a%20b')
    expect(playerPathFor('/app/players/p1', true)).toBeNull()
    expect(playerPathFor('/players/p1', false)).toBeNull()
  })

  it('already on his page: same player, and the same league when one is asked for', () => {
    expect(onPlayerPage('/app/players/p1', '?league=L1', 'p1', 'L1')).toBe(true)
    expect(onPlayerPage('/app/players/p1', '?league=L1', 'p1', null)).toBe(true)
    expect(onPlayerPage('/players/p1', '', 'p1', null)).toBe(true)
    expect(onPlayerPage('/app/players/p1', '', 'p1', 'L1')).toBe(false)
    expect(onPlayerPage('/app/players/p2', '', 'p1', null)).toBe(false)
    expect(onPlayerPage('/app', '?player=p1', 'p1', null)).toBe(false)
  })

  it('imports nothing: the middleware ships with every request', () => {
    expect(readFileSync(path.join(__dirname, 'player-routes.ts'), 'utf8')).not.toMatch(/^import /m)
  })
})
