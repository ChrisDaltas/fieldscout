'use client'

import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query'

import type { PlayerPool, PoolPlayerRow, PoolScoring } from '@/lib/players/player-pool'
import { playerNameMatches } from '@/lib/players/name-search'

export type { PlayerPool, PoolPlayerRow, PoolScoring }

/**
 * The player pool in the browser: ONE copy per scoring, shared by every
 * screen that shows players' season stats (the Players table, the phone's
 * Players tab, Home's trending card, adding players to a list, rankings, the
 * right-side Players panel).
 *
 * It is always the WHOLE pool, never one position or team of it, so a filter
 * is a filter over rows already here and answers at once, and coming back to
 * a screen shows it straight away. Past a minute the next screen to open
 * still draws the copy in hand and checks for a newer one behind it.
 */
const STALE_MS = 60_000
/** Kept half an hour after the last screen using it closes. */
const KEEP_MS = 30 * 60_000

const POOL_KEY = 'player-pool'

export function playerPoolQuery(scoring: PoolScoring) {
  return queryOptions({
    queryKey: [POOL_KEY, scoring] as const,
    staleTime: STALE_MS,
    gcTime: KEEP_MS,
    queryFn: async (): Promise<PlayerPool> => {
      const res = await fetch(`/api/players/builder?scoring=${scoring}`)
      const body = (await res.json().catch(() => null)) as (Partial<PlayerPool> & { error?: unknown }) | null
      if (!res.ok) throw new Error(typeof body?.error === 'string' ? body.error : `Players failed (${res.status})`)
      // A body without its players or seasons is a failure, never "no
      // players" and never a guessed year (CLAUDE.md).
      if (!Array.isArray(body?.players) || typeof body.season?.current !== 'number' || typeof body.season.last !== 'number') {
        throw new Error('The players read came back without its players or seasons.')
      }
      return body as PlayerPool
    },
  })
}

export function usePlayerPool(scoring: PoolScoring, enabled = true) {
  return useQuery({ ...playerPoolQuery(scoring), enabled })
}

/** The pool's players at these positions (null or empty = every position). */
export function poolAt(players: readonly PoolPlayerRow[], positions: readonly string[] | null | undefined): PoolPlayerRow[] {
  if (!positions || positions.length === 0) return [...players]
  return players.filter((p) => positions.includes(p.position))
}

/** Every pool already in this browser, newest first. Never fetches. */
function poolsInHand(client: QueryClient): PlayerPool[] {
  return client
    .getQueryCache()
    .findAll({ queryKey: [POOL_KEY] })
    .filter((q) => q.state.data !== undefined)
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
    .map((q) => q.state.data as PlayerPool)
}

/** A player from a pool already in this browser, or null. Only who he is is
 *  the same in every scoring — never show his points from here. */
export function playerInHand(client: QueryClient, playerId: string): PoolPlayerRow | null {
  for (const pool of poolsInHand(client)) {
    const player = pool.players.find((p) => p.id === playerId)
    if (player) return player
  }
  return null
}

const TEAM_CODE = /^[A-Za-z]{2,3}$/

/**
 * The player search's answer from the pool already in this browser, by the
 * server's own rule and order (`/api/players/search`: name match, then ADP,
 * then name), so results show as you type while the server's answer is on its
 * way. Undefined when no pool is here yet — "not known", never "no matches".
 */
export function searchInHand(
  client: QueryClient,
  term: string,
  opts: { limit: number; position?: string | null; matchTeam?: boolean },
): PoolPlayerRow[] | undefined {
  const [pool] = poolsInHand(client)
  const q = term.trim()
  if (!pool || !q) return undefined
  const team = opts.matchTeam && TEAM_CODE.test(q) ? q.toUpperCase() : null
  return pool.players
    .filter((p) => (!opts.position || p.position === opts.position) && (playerNameMatches(p, q) || (team !== null && p.team === team)))
    .sort((a, b) => (a.adp ?? Infinity) - (b.adp ?? Infinity) || a.full_name.localeCompare(b.full_name))
    .slice(0, opts.limit)
}
