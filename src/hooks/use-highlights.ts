'use client'

import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'

import type { PoolPlayer } from '@/components/draft/available-players-ops'
import { collegeClips } from '@/components/highlights/highlights-ops'
import { useAuth } from '@/hooks/use-auth'
import { MOBILE_SEARCH_PAGE, mobileSearchKeys } from '@/hooks/use-mobile-search'
import { featureFlags } from '@/lib/feature-flags'
import type { Side } from '@/lib/highlights/read-ops'
import type { HighlightsList, HighlightsPage, MyHighlights } from '@/lib/highlights/types'

/**
 * Highlights reads (docs/specs/tasks-highlights.md §3a): the page, the signed-in
 * person's players, and one player's or team's clips, each side paged on its own. A non-2xx answer throws with the
 * server's own message, and so does an answer of the wrong shape — never an
 * empty list.
 */

/** Clips are added once a week, so a read stays good for a while. */
const STALE_MS = 10 * 60_000

export type HighlightsTarget = { kind: 'player'; id: string } | { kind: 'team'; abbr: string }

export const highlightsKeys = {
  all: ['highlights'] as const,
  page: () => ['highlights', 'page'] as const,
  mine: (userId: string) => ['highlights', 'mine', userId] as const,
  clips: (target: HighlightsTarget, side: Side) =>
    ['highlights', 'clips', target.kind, target.kind === 'player' ? target.id : target.abbr, side] as const,
}

export function highlightClipsUrl(target: HighlightsTarget, side: Side, cursor: string | null): string {
  const params = new URLSearchParams({ side, ...(target.kind === 'player' ? { player: target.id } : { team: target.abbr }) })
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

/** The page. An answer without one of its rows is a failure, not a page with
 *  that row missing. */
export async function readHighlightsPage(): Promise<HighlightsPage> {
  const body = (await getJson('/api/highlights', 'Highlights')) as Partial<HighlightsPage> | null
  const lists = [body?.videos, body?.reels].flatMap((side) => {
    const week = side?.playersOfTheWeek
    return [week?.QB, week?.RB, week?.WR, side?.waiver, side?.games, side?.newest]
  })
  lists.push(body?.videos?.bestPlays, body?.reels?.quickClips)
  if (!lists.every(Array.isArray)) throw new Error('Highlights: unexpected answer')
  return body as HighlightsPage
}

export async function readMyHighlights(): Promise<MyHighlights> {
  const body = (await getJson('/api/highlights/mine', 'Your players’ highlights')) as MyHighlights | null
  if (!body || !Array.isArray(body.videos) || !Array.isArray(body.reels)) throw new Error('Your players’ highlights: unexpected answer')
  return body
}

export async function readHighlightClips(target: HighlightsTarget, side: Side, cursor: string | null): Promise<HighlightsList> {
  const body = (await getJson(highlightClipsUrl(target, side, cursor), 'Highlights')) as HighlightsList | null
  if (!body || !Array.isArray(body.clips)) throw new Error('Highlights: unexpected answer')
  return body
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

function useClipSide(target: HighlightsTarget, side: Side, enabled: boolean) {
  return useInfiniteQuery({
    enabled,
    queryKey: highlightsKeys.clips(target, side),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => readHighlightClips(target, side, pageParam),
    getNextPageParam: (last: HighlightsList) => last.nextCursor ?? undefined,
    staleTime: STALE_MS,
  })
}

/** Two reads, so neither side waits for the other to be paged through. */
export function useHighlightClips(target: HighlightsTarget, enabled = true) {
  return { videos: useClipSide(target, 'videos', enabled), reels: useClipSide(target, 'reels', enabled) }
}
export type HighlightClipsRead = ReturnType<typeof useHighlightClips>

/** One player's clips for his player view. `has` stays false until a side's
 *  first page has come back with one in it, or with a college video. No request
 *  while the flag is off. */
export function usePlayerClips(playerId: string) {
  const on = Boolean(featureFlags.highlights)
  const read = useHighlightClips({ kind: 'player', id: playerId }, on)
  const some = [read.videos, read.reels].some((r) => r.data?.pages.some((p) => p.clips.length > 0))
  return { read, has: on && (some || collegeClips(read.videos).length > 0) }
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
