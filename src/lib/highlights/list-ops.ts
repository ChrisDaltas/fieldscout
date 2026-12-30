/** Highlights — one player's or team's list: its order and its cursor
 *  (docs/specs/tasks-highlights.md §3a). Pure. */
import { z } from 'zod'

import { type ClipRow, isRookie, kindOf, newestFirst, type PlayerRow, type Side } from './read-ops'

export const LIST_PAGE_SIZE = 24

const sideOf = (clip: ClipRow): Side => (clip.is_short ? 'reels' : 'videos')

/** A longer video of somebody talking is not a highlight or a play. College
 *  videos have their own group. */
const listed = (clip: ClipRow) => !clip.college && (clip.is_short || kindOf(clip) !== 'talk')

/** The clip a page ended on, and its side. */
const cursorSchema = z.strictObject({
  side: z.enum(['videos', 'reels']),
  at: z.string().max(40).refine((s) => !Number.isNaN(Date.parse(s))),
  id: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
})
export type ClipCursor = z.infer<typeof cursorSchema>

export const encodeCursor = (cursor: ClipCursor): string => Buffer.from(JSON.stringify(cursor)).toString('base64url')

/** null = not a cursor this side of a list handed out. */
export function decodeCursor(raw: string, side: Side): ClipCursor | null {
  try {
    const cursor = cursorSchema.safeParse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))).data
    return cursor?.side === side ? cursor : null
  } catch {
    return null
  }
}

/** A rookie's College group, from his own videos: newest first (§3b). */
export function collegeGroup(player: PlayerRow, his: readonly ClipRow[]): ClipRow[] {
  return isRookie(player) ? his.filter((c) => c.college).sort(newestFirst).slice(0, LIST_PAGE_SIZE) : []
}

/** One side's page after `cursor`, newest first (Chris, 2026-12-30: "we should
 *  start with newest first"). It holds its place even when that clip is gone. */
export function listPage(clips: readonly ClipRow[], cursor: ClipCursor | null): { rows: ClipRow[]; nextCursor: string | null } {
  const after = cursor && { published_at: cursor.at, youtube_id: cursor.id }
  const left = clips.filter((c) => listed(c) && (!after || newestFirst(after, c) < 0)).sort(newestFirst)
  const rows = left.slice(0, LIST_PAGE_SIZE)
  const last = rows.at(-1)
  return {
    rows,
    nextCursor: last && left.length > rows.length ? encodeCursor({ side: sideOf(last), at: last.published_at, id: last.youtube_id }) : null,
  }
}
