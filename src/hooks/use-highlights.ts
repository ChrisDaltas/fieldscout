'use client'

import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'

import type { PoolPlayer } from '@/components/draft/available-players-ops'
import { useAuth } from '@/hooks/use-auth'
import { MOBILE_SEARCH_PAGE, mobileSearchKeys } from '@/hooks/use-mobile-search'
import type { HighlightsHub, HighlightsList, HighlightsPage, MyHighlights } from '@/lib/highlights/types'

/**
 * Highlights reads (docs/specs/tasks-highlights.md §3): the page, the signed-in
 * person's players, and one player's or team's clips a page at a time. A non-2xx answer throws with the
 * server's own message, and so does an answer of the wrong shape — never an
 * empty list.
 */

/** Clips are added once a week, so a read stays good for a while. */
const STALE_MS = 10 * 60_000

export type HighlightsTarget = { kind: 'player'; id: string } | { kind: 'team'; abbr: string }

export const highlightsKeys = {
  all: ['highlights'] as const,
  hub: () => ['highlights', 'hub'] as const,
  page: () => ['highlights', 'page'] as const,
  mine: (userId: string) => ['highlights', 'mine', userId] as const,
  clips: (target: HighlightsTarget) =>
    ['highlights', 'clips', target.kind, target.kind === 'player' ? target.id : target.abbr] as const,
}

export function highlightClipsUrl(target: HighlightsTarget, cursor: string | null): string {
  const params = new URLSearchParams(target.kind === 'player' ? { player: target.id } : { team: target.abbr })
  if (cursor !== null) params.set('cursor', cursor)
  return `/api/highlights/clips?${params}`
}

/** The server's `error` text, whether it is a string or absent. */
function errorText(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('error' in body)) return null
  return typeof body.error === 'string' && body.error.trim() !== '' ? body.error : null
}

async function getJson(url: string, what: string): Promise<unknown> {
  const res = await fetch(url)
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) throw new Error(errorText(body) ?? `${what} failed (${res.status})`)
  return body
}

/** The page. The first version's answer is a failure here, not a page with
 *  its new rows missing. */
export async function readHighlightsPage(): Promise<HighlightsPage> {
  const body = (await getJson('/api/highlights', 'Highlights')) as Partial<HighlightsPage> | null
  const week = body?.playersOfTheWeek
  const lists = [week?.QB, week?.RB, week?.WR, body?.waiver, body?.quickClips, body?.games, body?.bestPlays, body?.newest]
  if (!lists.every(Array.isArray)) throw new Error('Highlights: unexpected answer')
  return body as HighlightsPage
}

export async function readMyHighlights(): Promise<MyHighlights> {
  const body = (await getJson('/api/highlights/mine', 'Your players’ highlights')) as MyHighlights | null
  if (!body || !Array.isArray(body.players)) throw new Error('Your players’ highlights: unexpected answer')
  return body
}

/** The first version's read, until the phone is on `useHighlightsPage`. */
export async function readHighlightsHub(): Promise<HighlightsHub> {
  const body = (await getJson('/api/highlights', 'Highlights')) as HighlightsHub | null
  if (!body || !Array.isArray(body.bestPlays) || !Array.isArray(body.games) || !Array.isArray(body.newest)) {
    throw new Error('Highlights: unexpected answer')
  }
  return body
}

export async function readHighlightClips(target: HighlightsTarget, cursor: string | null): Promise<HighlightsList> {
  const body = (await getJson(highlightClipsUrl(target, cursor), 'Highlights')) as HighlightsList | null
  if (!body || !Array.isArray(body.clips)) throw new Error('Highlights: unexpected answer')
  return body
}

export function useHighlightsHub() {
  return useQuery({ queryKey: highlightsKeys.hub(), queryFn: readHighlightsHub, staleTime: STALE_MS })
}

export function useHighlightsPage() {
  return useQuery({ queryKey: highlightsKeys.page(), queryFn: readHighlightsPage, staleTime: STALE_MS })
}

/** Signed out, it never asks. */
export function useMyHighlights() {
  const userId = useAuth().user?.id
  return useQuery({
    queryKey: highlightsKeys.mine(userId ?? ''),
    enabled: userId !== undefined,
    queryFn: readMyHighlights,
    staleTime: STALE_MS,
  })
}

export function useHighlightClips(target: HighlightsTarget) {
  return useInfiniteQuery({
    queryKey: highlightsKeys.clips(target),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => readHighlightClips(target, pageParam),
    getNextPageParam: (last: HighlightsList) => last.nextCursor ?? undefined,
    staleTime: STALE_MS,
  })
}

/** Players for the phone's Highlights search: the full-screen search's player
 *  read (same cache entry) without its people-and-lists half. */
export function useHighlightsPlayerSearch(term: string) {
  return useQuery({
    queryKey: mobileSearchKeys.players(term),
    enabled: term.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    queryFn: async (): Promise<PoolPlayer[]> => {
      const params = new URLSearchParams({ q: term, limit: String(MOBILE_SEARCH_PAGE), matchTeam: 'true' })
      const body = (await getJson(`/api/players/search?${params}`, 'Player search')) as { results?: unknown } | null
      if (!Array.isArray(body?.results)) throw new Error('Player search: no results array')
      return body.results as PoolPlayer[]
    },
  })
}
