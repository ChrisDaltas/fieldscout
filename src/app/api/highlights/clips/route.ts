import { z } from 'zod'

import { decodeCursor } from '@/lib/highlights/list-ops'
import { createHighlightsClient, highlightsFailure, type ListTarget, loadList } from '@/lib/highlights/read'
import { highlightsError, highlightsOk } from '@/lib/highlights/read-response'
import { getNflTeam } from '@/lib/nfl-teams'

export const dynamic = 'force-dynamic'

const querySchema = z
  .strictObject({
    side: z.enum(['videos', 'reels']),
    player: z.string().optional(),
    team: z.string().optional(),
    cursor: z.string().max(300).optional(),
  })
  .refine((q) => (q.player === undefined) !== (q.team === undefined))

/** GET /api/highlights/clips?side=videos|reels&player=<id> | &team=<abbr>
 *  [&cursor=]: one side of a player's or team's clips, 24 at a time. Open to
 *  signed-out visitors. */
export async function GET(request: Request) {
  const query: Record<string, string> = {}
  for (const [key, value] of new URL(request.url).searchParams.entries()) if (value !== '') query[key] = value
  const parsed = querySchema.safeParse(query)
  if (!parsed.success) return highlightsError(400, 'Pick videos or reels, and one player or one team.')

  const { side, player, team: teamCode, cursor: rawCursor } = parsed.data
  let target: ListTarget
  if (player !== undefined) {
    if (player.length > 64) return highlightsError(404, 'Player not found.')
    target = { kind: 'player', id: player }
  } else {
    const team = getNflTeam(teamCode)
    if (!team) return highlightsError(404, 'Team not found.')
    target = { kind: 'team', abbr: team.abbr }
  }
  const cursor = rawCursor === undefined ? null : decodeCursor(rawCursor, side)
  if (rawCursor !== undefined && !cursor) return highlightsError(400, 'That page of highlights isn’t valid. Reload and try again.')

  try {
    return highlightsOk(await loadList(createHighlightsClient(), target, side, cursor))
  } catch (error) {
    const { status, body } = highlightsFailure(error)
    return highlightsError(status, body.error)
  }
}
