import type { IngestHighlightsReport, VideoDecision } from './ingest'
import type { CollegeDecision, CollegeReport } from './ingest-college'
import type { RematchReport } from './ingest-rematch'
import type { WaiverReport } from './ingest-waivers'

/** Plain-text output for the highlights scripts. */

export function decisionLine(d: VideoDecision, playerName: (id: string) => string): string {
  if (!d.reading) return `- [${d.source}] ${d.title || d.youtubeId}  (${d.dropped})`
  const { type, season, week, game, players } = d.reading
  const featured = players.find((p) => p.role === 'featured')
  const facts = [
    type,
    `${season} week ${week ?? '?'}`,
    game.gameId ? `game ${game.gameId}` : `no game: ${game.reason}`,
    featured ? `about ${playerName(featured.playerId)}` : 'no featured player',
  ]
  return `+ [${d.source}] ${d.title}  (${facts.join(', ')})`
}

export function reportLines(r: IngestHighlightsReport): string[] {
  const { totals: t, recheck: c } = r
  return [
    `season ${r.season}: ${r.players} players, ${r.games} games`,
    ...r.sources.map((s) => {
      const why = [s.error, s.note].filter(Boolean).join('; ')
      return `${s.key.padEnd(11)} ${s.status.padEnd(10)} ${s.listed} uploads, ${s.new} new, ${s.known} known, ${s.dropped} dropped${why ? ` — ${why}` : ''}`
    }),
    ...(r.skipped.length > 0 ? [`switched off: ${r.skipped.join(', ')}`] : []),
    `total: ${t.listed} uploads, ${t.new} new, ${t.known} known, ${t.dropped} dropped`,
    ...(r.nothingNew ? [`nothing new: ${r.nothingNew}`] : []),
    `names not matched: ${r.refusedNames.map((n) => `${n.name} (${n.reason}, ${n.count})`).join('; ') || 'none'}`,
    `re-check: ${c.checked} of ${c.due} checked, ${c.updated} updated, ${c.gone} gone, ${c.expired} expired, ${c.left} left${c.error ? ` — ${c.error}` : ''}`,
    ...(r.waivers ? [waiverLine(r.waivers)] : []),
    `quota units: ${r.quotaUnits}${r.halted ? `; ${r.halted}` : ''}`,
    `outcome: ${r.outcome}${r.dryRun ? ' (dry run: nothing was written)' : ''}`,
  ]
}

function waiverLine(w: WaiverReport): string {
  if (w.week === null) return `waiver adds: season ${w.season} has no finished week yet`
  return `waiver adds, week ${w.week}: ${w.stored} stored of ${w.listed} listed, ${w.unknown} ids we do not know, ${w.otherPositions} kickers or defenses${w.error ? ` — ${w.error}` : ''}`
}

export function rematchLine(r: RematchReport, dryRun: boolean): string {
  return `re-read ${r.clips} clips of season ${r.season}: ${r.kept} kept (${r.featured} with a featured player), ${r.dropped} dropped, ${r.hiddenLeft} hidden left alone, ${r.otherSeasons} from other seasons left alone${dryRun ? ' (dry run: nothing was written)' : ''}`
}

export function collegeDecisionLine(d: CollegeDecision): string {
  if (d.dropped) return `- [${d.source}] ${d.title}  (${d.dropped})`
  return `+ [${d.source}] ${d.title}  (${d.rookies.map((r) => `${r.name}: ${r.rule}`).join(', ')})`
}

export function collegeReportLines(r: CollegeReport): string[] {
  const { totals: t } = r
  return [
    `season ${r.season}: ${r.rookies} rookies, ${r.rookiesFound} with a college video`,
    ...r.sources.map(
      (s) => `${s.key.padEnd(20)} ${s.status.padEnd(8)} ${s.listed} videos, ${s.new} new, ${s.known} known, ${s.dropped} dropped${s.error ? ` — ${s.error}` : ''}`,
    ),
    ...(r.skipped.length > 0 ? [`switched off: ${r.skipped.join(', ')}`] : []),
    `total: ${t.listed} videos, ${t.new} new, ${t.known} known, ${t.dropped} dropped`,
    `quota units: ${r.quotaUnits}`,
    `outcome: ${r.outcome}${r.error ? ` — ${r.error}` : ''}${r.dryRun ? ' (dry run: nothing was written)' : ''}`,
  ]
}
