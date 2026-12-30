'use client'

import { useMemo, type ReactNode } from 'react'

import { SeededQueries } from '@/components/providers/seeded-queries'
import { commishLogKeys } from '@/hooks/use-commish-log'
import { auctionPoolKeys } from '@/hooks/use-draft-pool'
import { leagueActivityKeys } from '@/hooks/use-league-activity'
import { leagueChatKeys } from '@/hooks/use-league-chat'
import { leagueNoteKeys } from '@/hooks/use-league-note'
import { leaguePlayerValueKeys } from '@/hooks/use-league-player-values'
import { leaguesKeys } from '@/hooks/use-leagues'
import { teamLineupKeys } from '@/hooks/use-lineup'
import { leagueMatchupKeys } from '@/hooks/use-matchups'
import { playoffBracketKeys } from '@/hooks/use-playoff-bracket'
import { scheduleKeys } from '@/hooks/use-schedule'
import type { SeedEntry } from '@/hooks/use-seed-queries-ops'
import { leagueStandingsKeys } from '@/hooks/use-standings'
import { statsDegradedKeys } from '@/hooks/use-stats-degraded'
import { seedIdOf, type LeagueHomeBundle, type LeagueShellBundle } from '@/lib/league-prefetch/league-bundle'

import { COMMISH_LOG_HOME_LIMIT, HOME_ACTIVITY_LIMIT } from './league-home-season-ops'

/**
 * Puts what the server loaded for a league page where the page's own hooks
 * read it (`src/lib/league-prefetch/` loads it; `SeededQueries` says when it
 * is written). Each entry is filed under the key factory of the hook
 * that reads it — the hook's own, imported, never a copy — with the same
 * arguments the page passes. A part the server did not load has no entry,
 * and its hook fetches it as before.
 *
 * `league-home-seed.render.test.ts` mounts League Home over a seeded cache
 * and fails on any request: a key here that drifts from its hook shows up
 * there as the request it no longer prevents.
 */

/** The league sidebar's three reads (`league-sidebar.tsx`). */
export function shellSeedEntries(bundle: LeagueShellBundle): SeedEntry[] {
  const { leagueId } = bundle
  const entries: SeedEntry[] = []
  if (bundle.detail) entries.push({ queryKey: leaguesKeys.detail(leagueId), data: bundle.detail.data })
  if (bundle.standings) entries.push({ queryKey: leagueStandingsKeys.all(leagueId), data: bundle.standings.data })
  if (bundle.scoringRules) entries.push({ queryKey: auctionPoolKeys.scoring(leagueId), data: bundle.scoringRules.data })
  return entries
}

/** The header's reads plus League Home's own (`league-home-states.tsx`,
 *  `league-home-season.tsx`). */
export function homeSeedEntries(bundle: LeagueHomeBundle): SeedEntry[] {
  const { leagueId } = bundle
  const entries = shellSeedEntries(bundle)
  if (bundle.note) entries.push({ queryKey: leagueNoteKeys.detail(leagueId), data: bundle.note.data })
  if (bundle.schedule) entries.push({ queryKey: scheduleKeys.all(leagueId), data: bundle.schedule.data })
  if (bundle.matchups) {
    entries.push({ queryKey: leagueMatchupKeys.week(leagueId, bundle.matchups.data.week), data: bundle.matchups.data.doc })
  }
  for (const lineup of bundle.lineups) {
    entries.push({ queryKey: teamLineupKeys.week(lineup.teamId, lineup.week), data: lineup.row })
  }
  if (bundle.playerValues) {
    const { season, week, rows } = bundle.playerValues.data
    entries.push({ queryKey: leaguePlayerValueKeys.week(leagueId, season, week), data: rows })
  }
  if (bundle.flags) entries.push({ queryKey: statsDegradedKeys.flag(), data: bundle.flags.data })
  if (bundle.bracket) entries.push({ queryKey: playoffBracketKeys.all(leagueId), data: bundle.bracket.data })
  if (bundle.activity) {
    entries.push({ queryKey: leagueActivityKeys.feed(leagueId, { limit: HOME_ACTIVITY_LIMIT }), data: bundle.activity.data })
  }
  if (bundle.commishLog) {
    // The log is read page by page; League Home shows its first page.
    entries.push({
      queryKey: commishLogKeys.list(leagueId, { limit: COMMISH_LOG_HOME_LIMIT }),
      data: { pages: [bundle.commishLog.data], pageParams: [undefined] },
    })
  }
  if (bundle.chat) entries.push({ queryKey: leagueChatKeys.board(leagueId), data: bundle.chat.data })
  return entries
}

/**
 * League Home over the server's load. `fallback` is what the page renders
 * while its league is loading (`LeagueHomeSkeleton`) — see `SeededQueries`
 * for why the server's HTML is that outline and not the content.
 */
export function LeagueHomeSeed({ bundle, fallback, children }: { bundle: LeagueHomeBundle; fallback: ReactNode; children: ReactNode }) {
  const entries = useMemo(() => homeSeedEntries(bundle), [bundle])
  return (
    <SeededQueries seedId={seedIdOf(bundle)} entries={entries} fallback={fallback}>
      {children}
    </SeededQueries>
  )
}
