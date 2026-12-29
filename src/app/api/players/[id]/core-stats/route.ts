import { NextResponse } from 'next/server'
import { z } from 'zod'

import { systemTime } from '@/lib/leagues/time/time-provider'
import { DEFAULT_SCORING_SYSTEM, SCORING_SYSTEM_KEYS } from '@/lib/players/core-stats-ops'
import { readPlayerCoreStats } from '@/lib/players/core-stats-service'
import { sharedLeagueStandings, sharedPresetStandings } from '@/lib/players/stats-cache'
import { createServerClient } from '@/lib/supabase/server'

interface RouteParams {
  params: Promise<{ id: string }>
}

const querySchema = z
  .strictObject({
    league: z.uuid().optional(),
    scoring: z.enum(SCORING_SYSTEM_KEYS).optional(),
  })
  .refine((q) => !(q.league && q.scoring), { message: 'league and scoring are exclusive' })

/** GET /api/players/[id]/core-stats?scoring=|?league= — the player page's
 *  core-stats row (D486(10)/(11)); read-only. `league` needs sign-in and
 *  membership; a preset (default ESPN Standard) is open to everyone. The answer
 *  depends on who asks, so it must never carry a public Cache-Control. */
export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params
  if (id.length === 0 || id.length > 64) {
    return NextResponse.json({ error: 'Player not found' }, { status: 404 })
  }
  const url = new URL(request.url)
  const query: Record<string, string> = {}
  for (const [key, value] of url.searchParams.entries()) if (value !== '') query[key] = value
  const parsed = querySchema.safeParse(query)
  if (!parsed.success) return NextResponse.json({ error: z.flattenError(parsed.error) }, { status: 400 })

  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user && parsed.data.league) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const choice = parsed.data.league
    ? ({ kind: 'league', leagueId: parsed.data.league } as const)
    : ({ kind: 'system', system: parsed.data.scoring ?? DEFAULT_SCORING_SYSTEM } as const)
  const result = await readPlayerCoreStats(supabase, id, choice, systemTime, {
    cache: { preset: sharedPresetStandings, league: sharedLeagueStandings },
    projections: user ? 'on' : 'sign_in',
  })
  return NextResponse.json(result.body, { status: result.status })
}
