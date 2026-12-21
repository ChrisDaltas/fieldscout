import type { DraftChatRow } from '@/hooks/use-draft-chat-ops'
import type { LeagueDetail } from '@/hooks/use-league'
import type { LeaguePlayerValue } from '@/hooks/use-league-player-values'
import type { TeamLineupRow } from '@/hooks/use-lineup'
import type { LeagueSchedule } from '@/hooks/use-schedule'
import type { ActivityFeed } from '@/lib/leagues/api/activity-service'
import type { CommishLogPage } from '@/lib/leagues/api/commish-log-service'
import type { LeagueNoteView } from '@/lib/leagues/api/league-note-service'
import type { WeekMatchups } from '@/lib/leagues/api/matchups-service'
import type { PlayoffBracket } from '@/lib/leagues/api/playoffs-service'
import type { LeagueStandings } from '@/lib/leagues/api/standings-service'
import type { LiveScoringFlags } from '@/lib/sync/ingest-flags'
import type { Json } from '@/types/database'

/**
 * What the server hands a league page so the page does not have to ask for
 * it again — the data only, as plain JSON. `load-league-bundle.ts` fills it
 * on the server; `league-seed.tsx` puts each part where the page's own hook
 * reads it.
 *
 * `Loaded<T>` is deliberately not `T | undefined`: `null` here means "the
 * server did not load this" (it was not needed, or the read failed) and the
 * page fetches it itself exactly as it did before this existed. A part is
 * never filled from a failed or refused read, so an empty list in a bundle
 * is a real empty list.
 */
export type Loaded<T> = { data: T } | null

/** What every league page's header reads. */
export interface LeagueShellBundle {
  leagueId: string
  /** The server's instant for this load — with `leagueId`, the bundle's
   *  identity on the client (`seedIdOf`). */
  loadedAt: string
  /** The signed-in viewer the reads were made as; null = nothing was read. */
  viewerId: string | null
  detail: Loaded<LeagueDetail>
  standings: Loaded<LeagueStandings>
  scoringRules: Loaded<Json | null>
}

/** What League Home reads on top of the header. */
export interface LeagueHomeBundle extends LeagueShellBundle {
  note: Loaded<LeagueNoteView>
  schedule: Loaded<LeagueSchedule>
  matchups: Loaded<{ week: number; doc: WeekMatchups }>
  /** The viewer's own lineup and, for a started week, each unscored team's. */
  lineups: Array<{ teamId: string; week: number; row: TeamLineupRow | null }>
  playerValues: Loaded<{ season: number; week: number; rows: LeaguePlayerValue[] }>
  flags: Loaded<LiveScoringFlags>
  bracket: Loaded<PlayoffBracket>
  activity: Loaded<ActivityFeed>
  commishLog: Loaded<CommishLogPage>
  chat: Loaded<DraftChatRow[]>
}

export function seedIdOf(bundle: Pick<LeagueShellBundle, 'leagueId' | 'loadedAt'>): string {
  return `${bundle.leagueId}@${bundle.loadedAt}`
}
