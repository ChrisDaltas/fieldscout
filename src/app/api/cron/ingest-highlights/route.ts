import { NextResponse } from 'next/server'

import { isCronAuthorized } from '@/lib/auth/cron-secret'
import { ingestHighlights, youtubeReader } from '@/lib/highlights/ingest'
import { HighlightsNotReadyError } from '@/lib/highlights/ingest-store'
import { fetchTrendingAdds } from '@/lib/highlights/ingest-waivers'
import { createYouTubeClient } from '@/lib/highlights/youtube'
import { systemTime } from '@/lib/leagues/time/time-provider'
import { createTypedAdminClient } from '@/lib/supabase/admin'

/**
 * The weekly highlights ingest (docs/specs/tasks-highlights.md, HL.3), pinged
 * Tuesdays at 15:00Z by pg_cron `ingest-highlights-ping` (migration 232). One
 * pass inside a 50 s budget; what is left waits for the next run.
 *
 * 200 = everything read; 207 = something failed or was left, named in the
 * body; 503 = no YouTube key, or migration 232 is missing; 500 = nothing ran.
 */

export const maxDuration = 60

const BUDGET_MS = 50_000

export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const apiKey = process.env.YOUTUBE_DATA_API_KEY?.trim()
  if (!apiKey) {
    return NextResponse.json(
      { error: 'YOUTUBE_DATA_API_KEY is not set: no request was made', reason: 'youtube_key_missing' },
      { status: 503 },
    )
  }

  try {
    const client = createYouTubeClient({ apiKey, signal: AbortSignal.timeout(BUDGET_MS) })
    const report = await ingestHighlights({
      db: createTypedAdminClient(),
      time: systemTime,
      reader: youtubeReader(client),
      trending: fetchTrendingAdds,
      budgetMs: BUDGET_MS,
    })
    for (const s of report.sources) if (s.error) console.error('[ingest-highlights]', s.key, s.status, s.error)
    if (report.recheck.error) console.error('[ingest-highlights] re-check:', report.recheck.error)
    if (report.waivers?.error) console.error('[ingest-highlights] waiver adds:', report.waivers.error)
    console.log(
      '[ingest-highlights]',
      JSON.stringify({ outcome: report.outcome, ...report.totals, recheck: report.recheck, waivers: report.waivers, units: report.quotaUnits, nothingNew: report.nothingNew }),
    )
    const status = { ok: 200, partial: 207, failed: 500 }[report.outcome]
    return NextResponse.json(report, { status })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[ingest-highlights] failed:', message)
    if (err instanceof HighlightsNotReadyError) {
      return NextResponse.json({ error: message, reason: 'migration_229_missing' }, { status: 503 })
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
