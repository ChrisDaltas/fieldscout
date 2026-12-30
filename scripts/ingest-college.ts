/**
 * A draft class's college highlight videos, by hand, once a year after the
 * draft (docs/specs/tasks-highlights.md §3b). Safe to run again: it adds and
 * refreshes, and deletes no video. The weekly run re-checks them after that.
 *
 *   npm run ingest:college -- --dry-run   # writes nothing, prints every decision
 *   npm run ingest:college
 *
 * Needs YOUTUBE_DATA_API_KEY and migration 235. TARGET: whatever
 * NEXT_PUBLIC_SUPABASE_URL names, which in .env.local is the HOSTED project;
 * the first line printed says which. For the local stack set both variables on
 * the command line. Exit 1 when a channel failed or nothing was found.
 */
import { collegeReader, ingestCollege } from '../src/lib/highlights/ingest-college'
import { collegeDecisionLine, collegeReportLines } from '../src/lib/highlights/ingest-print'
import { createYouTubeClient } from '../src/lib/highlights/youtube'
import { systemTime } from '../src/lib/leagues/time/time-provider'
import { cliClient, fail } from './_sync-cli'

async function main() {
  const args = process.argv.slice(2)
  const unknown = args.find((a) => a !== '--dry-run')
  if (unknown) throw new Error(`unknown argument "${unknown}" (use --dry-run)`)
  const dryRun = args.includes('--dry-run')
  const db = cliClient()
  console.log(`target: ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').host}${dryRun ? ' (dry run)' : ''}`)
  const reader = collegeReader(createYouTubeClient({ apiKey: process.env.YOUTUBE_DATA_API_KEY }))
  const report = await ingestCollege({
    db,
    time: systemTime,
    reader,
    dryRun,
    onVideo: dryRun ? (d) => console.log(collegeDecisionLine(d)) : undefined,
  })
  console.log(collegeReportLines(report).join('\n'))
  if (report.outcome !== 'ok') process.exit(1)
}

main().catch(fail)
