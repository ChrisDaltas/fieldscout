import { NextResponse } from 'next/server'
import { z } from 'zod'

import { selectFromPool } from '@/lib/players/player-pool'
import { sharedPlayerPool } from '@/lib/players/stats-cache'

const querySchema = z.object({
  positions: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean)
        : undefined,
    ),
  teams: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean)
        : undefined,
    ),
  scoring: z.enum(['ppr', 'standard', 'half_ppr']).default('ppr'),
  /**
   * Omit for the WHOLE active pool (the default — see pageAll). Pass a limit
   * only for a deliberately bounded widget. Capped at 1000 because that is
   * PostgREST's per-response ceiling: a larger number is a promise the server
   * will not keep, which is precisely how players went missing before.
   */
  limit: z.coerce.number().int().min(1).max(1000).optional(),
})

/**
 * GET /api/players/builder — the stats tables' player pool. The pool is the
 * same for every viewer, so it is worked out once per scoring each time the
 * stats change (`sharedPlayerPool`); this only cuts it to the request.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const parsed = querySchema.safeParse({
    positions: searchParams.get('positions') ?? undefined,
    teams: searchParams.get('teams') ?? undefined,
    scoring: searchParams.get('scoring') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
  })
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }
  const { scoring, ...cut } = parsed.data

  try {
    return NextResponse.json(selectFromPool(await sharedPlayerPool(scoring), cut))
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load players' },
      { status: 500 },
    )
  }
}
