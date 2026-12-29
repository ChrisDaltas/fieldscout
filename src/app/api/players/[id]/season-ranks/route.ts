import { NextResponse } from 'next/server'
import { z } from 'zod'

import { systemTime } from '@/lib/leagues/time/time-provider'
import { DEFAULT_SCORING_SYSTEM, SCORING_SYSTEM_KEYS } from '@/lib/players/core-stats-ops'
import { readSeasonRanks } from '@/lib/players/season-ranks-service'
import { publicClient } from '@/lib/players/stats-cache'

interface RouteParams {
  params: Promise<{ id: string }>
}

const querySchema = z.strictObject({ scoring: z.enum(SCORING_SYSTEM_KEYS).default(DEFAULT_SCORING_SYSTEM) })

/** GET /api/players/[id]/season-ranks?scoring=: his points and ranks in every
 *  season on file. Public, preset scorings only, one answer for everybody. */
export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params
  if (id.length === 0 || id.length > 64) {
    return NextResponse.json({ error: 'Player not found' }, { status: 404 })
  }
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!parsed.success) return NextResponse.json({ error: z.flattenError(parsed.error) }, { status: 400 })

  const { status, body } = await readSeasonRanks(publicClient(), id, parsed.data.scoring, systemTime)
  return NextResponse.json(body, { status })
}
