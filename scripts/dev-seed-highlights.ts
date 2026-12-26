/**
 * Fills the LOCAL highlights tables with real current clips, no API key
 * needed: YouTube's public feeds, about 15 videos per channel and list,
 * through the same code the weekly run uses. Players and games must be there.
 *
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=<local key> \
 *     npm run seed:highlights
 *
 * LOCAL ONLY: any other host is refused before a single request. Every
 * channel reads "incomplete", because a feed never reaches back to week 1.
 * Clip lengths are unknown and stay empty. `--print` lists every decision.
 */
import { decisionLine, reportLines } from '../src/lib/highlights/ingest-print'
import { ingestHighlights } from '../src/lib/highlights/ingest'
import { createFeedReader } from '../src/lib/highlights/ingest-feeds'
import { systemTime } from '../src/lib/leagues/time/time-provider'
import { loadMatchPlayers } from '../src/lib/news/ingest'
import { cliClient, fail } from './_sync-cli'

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(url)) {
    throw new Error('refusing: NEXT_PUBLIC_SUPABASE_URL is not the local stack (this script is LOCAL ONLY)')
  }
  console.log(`target: ${new URL(url).host}`)
  const db = cliClient()
  const names = new Map((await loadMatchPlayers(db)).map((p) => [p.id, p.full_name]))
  const report = await ingestHighlights({
    db,
    time: systemTime,
    reader: createFeedReader(),
    budgetMs: Infinity,
    onVideo: process.argv.includes('--print') ? (d) => console.log(decisionLine(d, (id) => names.get(id) ?? id)) : undefined,
  })
  console.log(reportLines(report).join('\n'))
  if (report.sources.some((s) => s.status === 'failed') || report.outcome === 'failed') process.exit(1)
}

main().catch(fail)
