/** Highlights — one player's or team's list: its order and its cursor
 *  (docs/specs/tasks-highlights.md §3a). Pure. */
import { z } from 'zod'

import { type ClipRow, kindOf, newestFirst, type Side } from './read-ops'

export const LIST_PAGE_SIZE = 24

/** The order: Videos is the first two, Reels the last; each newest first. A longer video whose title is
 *  unclear counts as a single play; talk is left out. */
const LIST_PARTS = ['highlights', 'plays', 'reels'] as const
type ListPart = (typeof LIST_PARTS)[number]

function partOf(clip: ClipRow): ListPart | null {
  if (clip.is_short) return 'reels'
  const kind = kindOf(clip)
  return kind === 'highlights' ? 'highlights' : kind === 'talk' ? null : 'plays'
}

/** The clip a page ended on, and its group. */
const cursorSchema = z.strictObject({
  part: z.enum(LIST_PARTS),
  at: z.string().max(40).refine((s) => !Number.isNaN(Date.parse(s))),
  id: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
})
export type ClipCursor = z.infer<typeof cursorSchema>

export const encodeCursor = (cursor: ClipCursor): string => Buffer.from(JSON.stringify(cursor)).toString('base64url')

/** null = not a cursor this side of a list handed out. */
export function decodeCursor(raw: string, side: Side): ClipCursor | null {
  try {
    const cursor = cursorSchema.safeParse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))).data
    return cursor && (cursor.part === 'reels') === (side === 'reels') ? cursor : null
  } catch {
    return null
  }
}

type Place = { part: ListPart; row: Pick<ClipRow, 'published_at' | 'youtube_id'> }

const inOrder = (a: Place, b: Place) => LIST_PARTS.indexOf(a.part) - LIST_PARTS.indexOf(b.part) || newestFirst(a.row, b.row)

/** One side's page after `cursor`. It holds its place even when that clip is gone. */
export function listPage(clips: readonly ClipRow[], cursor: ClipCursor | null): { rows: ClipRow[]; nextCursor: string | null } {
  const after: Place | null = cursor && { part: cursor.part, row: { published_at: cursor.at, youtube_id: cursor.id } }
  const left = clips
    .flatMap((row) => {
      const part = partOf(row)
      return part ? [{ part, row }] : []
    })
    .filter((c) => !after || inOrder(after, c) < 0)
    .sort(inOrder)
  const page = left.slice(0, LIST_PAGE_SIZE)
  const last = page.at(-1)
  return {
    rows: page.map((c) => c.row),
    nextCursor: last && left.length > page.length ? encodeCursor({ part: last.part, at: last.row.published_at, id: last.row.youtube_id }) : null,
  }
}
