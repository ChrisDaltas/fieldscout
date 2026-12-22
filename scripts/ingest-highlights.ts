/**
 * The highlights ingest, by hand (docs/specs/tasks-highlights.md, HL.3). The
 * first run reads the whole season, which does not fit the weekly route's
 * 50 seconds; there is no time limit here. Safe to run again.
 *
 *   npm run ingest:highlights -- --dry-run          # writes nothing, prints every decision
 *   npm run ingest:highlights                       # each channel from where it stopped
 *   npm run ingest:highlights -- --since 2026-12-01 # read again from this date
 *
 * Needs YOUTUBE_DATA_API_KEY. TARGET: whatever NEXT_PUBLIC_SUPABASE_URL
 * names, which in .env.local is the HOSTED project; the first line printed
 * says which. For the local stack set both variables on the command line.
 * Exit 1 when anything failed or was left unread.
 */
import { decisionLine, reportLines } from '../src/lib/highlights/ingest-print'
import { ingestHighlights, youtubeReader } from '../src/lib/highlights/ingest'
import { createYouTubeClient } from '../src/lib/highlights/youtube'
import { systemTime } from '../src/lib/leagues/time/time-provider'
import { loadMatchPlayers } from '../src/lib/news/ingest'
import { cliClient, fail } from './_sync-cli'

function parseArgs(args: string[]): { since?: string; dryRun: boolean } {
  let since: string | undefined
  let dryRun = false
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dry-run') dryRun = true
    else if (args[i] === '--since') {
      const at = new Date(args[++i] ?? '')
      if (Number.isNaN(at.getTime())) throw new Error('--since needs a date, like 2026-12-01')
      since = at.toISOString()
    } else throw new Error(`unknown argument "${args[i]}" (use --since <date> and --dry-run)`)
  }
  return { since, dryRun }
}

async function main() {
  const { since, dryRun } = parseArgs(process.argv.slice(2))
  const db = cliClient()
  console.log(`target: ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').host}${dryRun ? ' (dry run)' : ''}`)
  const reader = youtubeReader(createYouTubeClient({ apiKey: process.env.YOUTUBE_DATA_API_KEY }))
  const names = new Map((await loadMatchPlayers(db)).map((p) => [p.id, p.full_name]))
  const report = await ingestHighlights({
    db,
    time: systemTime,
    reader,
    since,
    dryRun,
    budgetMs: Infinity,
    maxPages: 400,
    onVideo: dryRun ? (d) => console.log(decisionLine(d, (id) => names.get(id) ?? id)) : undefined,
  })
  console.log(reportLines(report).join('\n'))
  if (report.outcome !== 'ok') process.exit(1)
}

main().catch(fail)
