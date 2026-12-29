import { NextResponse } from 'next/server'

import { readPlayerStats } from '@/lib/players/player-stats-service'
import { createServerClient } from '@/lib/supabase/server'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, { params }: RouteParams) {
  const { id } = await params
  const { status, body } = await readPlayerStats(await createServerClient(), id)
  return NextResponse.json(body, { status })
}
