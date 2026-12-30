/** The lists' order, pages and cursor (tasks-highlights §3a). */
import { describe, expect, it } from 'vitest'

import { type ClipCursor, decodeCursor, encodeCursor, LIST_PAGE_SIZE, collegeGroup, listPage } from './list-ops'
import type { ClipRow, PlayerRow } from './read-ops'

const clip = (n: number, title: string, isShort: boolean, day = 1): ClipRow => ({
  youtube_id: `id${String(n).padStart(9, '0')}`,
  title,
  type: 'player_highlights',
  thumbnail_url: 'https://i.ytimg.com/x.jpg',
  duration_s: 30,
  is_short: isShort,
  published_at: `2026-12-${String(day).padStart(2, '0')}T12:00:00.123456+00:00`,
  season: 2026,
  week: 15,
  game_id: null,
  college: false,
  source: { key: 'den', label: 'Denver Broncos', kind: 'team' },
  players: [],
})

function walk(clips: ClipRow[], side: 'videos' | 'reels'): ClipRow[][] {
  const pages: ClipRow[][] = []
  let cursor: ClipCursor | null = null
  do {
    const page = listPage(clips, cursor)
    pages.push(page.rows)
    cursor = page.nextCursor === null ? null : decodeCursor(page.nextCursor, side)
  } while (cursor && pages.length < 20)
  return pages
}

describe('a list', () => {
  it('of videos: newest first, highlights and single plays alike; talk left out', () => {
    const [page] = walk([
      clip(3, 'Bo Nix TD', false, 7), clip(4, 'JSN is inevitable', false, 8),
      clip(5, 'Best plays', false, 1), clip(6, 'Every Throw & Run', false, 2), clip(7, 'Bo Nix After Comeback Victory', false, 9),
    ], 'videos')
    expect(page?.map((c) => Number(c.youtube_id.slice(2)))).toEqual([4, 3, 6, 5])
  })

  it('of reels: every one, newest first', () => {
    const [page] = walk([clip(2, 'Best plays', true, 8), clip(1, 'Bo Nix is him', true, 9)], 'reels')
    expect(page?.map((c) => Number(c.youtube_id.slice(2)))).toEqual([1, 2])
  })

  it.each(['videos', 'reels'] as const)('of %s pages with no gap or repeat, across clips that share an instant', (side) => {
    const clips = Array.from({ length: 100 }, (_, i) => clip(i, i % 3 ? 'Best plays' : 'Bo Nix TD', side === 'reels', 1 + (i % 4)))
    const pages = walk(clips, side)
    expect(pages.map((p) => p.length)).toEqual([24, 24, 24, 24, 4])
    expect(new Set(pages.flat()).size).toBe(100)
  })

  it('no next page when the last one is exactly full, and an empty list is one empty page', () => {
    expect(listPage(Array.from({ length: LIST_PAGE_SIZE }, (_, i) => clip(i, 'Best plays', false)), null).nextCursor).toBeNull()
    expect(listPage([], null)).toEqual({ rows: [], nextCursor: null })
  })

  it('keeps its place when the clip a page ended on is taken down', () => {
    const clips = Array.from({ length: 30 }, (_, i) => clip(i, 'Best plays', false))
    const first = listPage(clips, null)
    const last = first.rows.at(-1)
    const next = listPage(clips.filter((c) => c !== last), decodeCursor(first.nextCursor ?? '', 'videos'))
    expect(next.rows).toHaveLength(6)
  })
})

describe('the College group', () => {
  const player = (experience_years: number | null): PlayerRow => ({ id: 'p', full_name: 'P', position: 'WR', team: 'DEN', headshot_url: null, experience_years })
  // A title the lists would call talk: what is stored has been judged already.
  const college = (n: number, day: number) => ({ ...clip(n, 'P 2026 NFL Draft Tape', false, day), college: true, season: null, week: null })

  it('is a rookie’s, newest first, 24 at most, and holds no NFL clip', () => {
    const his = [college(1, 1), college(2, 3), college(3, 2), clip(4, 'Best plays', false, 9)]
    expect(collegeGroup(player(0), his).map((c) => Number(c.youtube_id.slice(2)))).toEqual([2, 3, 1])
    expect(collegeGroup(player(0), Array.from({ length: 30 }, (_, i) => college(i, 1)))).toHaveLength(24)
  })

  it('is empty for anyone else, unknown years included', () => {
    for (const years of [1, 9, null]) expect(collegeGroup(player(years), [college(1, 1)])).toEqual([])
  })

  it('never reaches the list itself', () => {
    expect(listPage([college(1, 9), clip(2, 'Best plays', false)], null).rows.map((c) => c.college)).toEqual([false])
  })
})

describe('the cursor', () => {
  const cursor: ClipCursor = { side: 'videos', at: '2026-12-21T12:00:00.123456+00:00', id: 'abc-_123456' }

  it('round-trips', () => expect(decodeCursor(encodeCursor(cursor), 'videos')).toEqual(cursor))

  it('refuses the other side’s', () => {
    expect(decodeCursor(encodeCursor(cursor), 'reels')).toBeNull()
    expect(decodeCursor(encodeCursor({ ...cursor, side: 'reels' }), 'videos')).toBeNull()
  })

  it('refuses anything else', () => {
    const forged = (over: object) => Buffer.from(JSON.stringify({ ...cursor, ...over })).toString('base64url')
    for (const raw of ['', 'junk', forged({ id: 'a"' }), forged({ at: '2026-99-99T12:00:00Z' }), forged({ side: 'both' }), forged({ extra: 1 })]) {
      expect(decodeCursor(raw, 'videos')).toBeNull()
    }
  })
})
