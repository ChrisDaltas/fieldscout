/**
 * A player's two addresses: `/app/players/<id>` for someone signed in, and
 * `/players/<id>`, the public page. The middleware sends each visitor to
 * theirs, so nothing here may import React or a component.
 */

/** His page inside the app, in one league's view when `leagueId` is given. */
export function playerPageHref(playerId: string, leagueId?: string | null): string {
  const path = `/app/players/${encodeURIComponent(playerId)}`
  return leagueId ? `${path}?${new URLSearchParams({ league: leagueId })}` : path
}

/** The address to share: anyone can open it. */
export function playerShareHref(playerId: string): string {
  return `/players/${encodeURIComponent(playerId)}`
}

/** The id in a route's `[playerId]`, which arrives still encoded. Null when
 *  it can't be decoded (no player has such an id). */
export function playerIdFromSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment) || null
  } catch {
    return null
  }
}

const PLAYER_PATH = /^(\/app)?\/players\/([^/]+)\/?$/

/** Which player's page a path is, and which of the two; null for any other. */
export function parsePlayerPath(pathname: string): { playerId: string; surface: 'app' | 'public' } | null {
  const m = PLAYER_PATH.exec(pathname)
  const playerId = m ? playerIdFromSegment(m[2]!) : null
  return playerId ? { playerId, surface: m![1] ? 'app' : 'public' } : null
}

/** Where a player address sends this visitor: the public page signed out, the
 *  app's page signed in. Null when they are already on theirs, or elsewhere. */
export function playerPathFor(pathname: string, signedIn: boolean): string | null {
  const at = parsePlayerPath(pathname)
  if (!at || (at.surface === 'app') === signedIn) return null
  return signedIn ? playerPageHref(at.playerId) : playerShareHref(at.playerId)
}

/** Whether this address already shows him: his page, in that league's view
 *  when one is asked for. */
export function onPlayerPage(pathname: string, search: string, playerId: string, leagueId: string | null): boolean {
  if (parsePlayerPath(pathname)?.playerId !== playerId) return false
  return leagueId === null || new URLSearchParams(search).get('league') === leagueId
}
