import { highlightsFailure } from '@/lib/highlights/read'
import { loadMine } from '@/lib/highlights/read-mine'
import { highlightsError, highlightsPrivate } from '@/lib/highlights/read-response'
import { createServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** GET /api/highlights/mine: the signed-in person's rostered players and their
 *  clips. 401 signed out. Never kept by a shared cache. */
export async function GET() {
  try {
    return highlightsPrivate(await loadMine(await createServerClient()))
  } catch (error) {
    const { status, body } = highlightsFailure(error)
    return highlightsError(status, body.error)
  }
}
