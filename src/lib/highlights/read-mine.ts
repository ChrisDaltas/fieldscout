/**
 * Highlights — GET /api/highlights/mine: the clips of the signed-in person's
 * own rostered players (docs/specs/tasks-highlights.md §3a).
 *
 * WHOSE ROSTER. The database lets a league member read every roster in his
 * league, so its rules alone are not enough: this file keeps to the teams his
 * own seats name. Who he is comes from the session on the client, never from
 * an argument, so no caller can ask for somebody else's. Never hand it a
 * service-role client.
 *
 * QUERIES: 7 (the latest season with clips, its games, the latest finished
 * week with clips, his seats, their rosters, his players' clips, their points)
 * and the session check.
 */
import { needsOf, pagedRows, type PageOptions, HighlightsReadError, readCurrentWeek, readPlayerClips, readPoints, type Supabase } from './read'
import { myPlayers, type Side, sideClips, subjectsOf } from './read-ops'
import type { MyHighlights } from './types'

/** The players on the teams this person manages in that season's leagues;
 *  null = he has no team. An archived league does not count. */
async function readMyRoster(supabase: Supabase, userId: string, season: number): Promise<Set<string> | null> {
  const seats = await pagedRows('league_members: mine', (from, to) =>
    supabase
      .from('league_members')
      .select('id, team_id, leagues!inner(season, deleted_at)', { count: 'exact' })
      .eq('user_id', userId)
      .eq('leagues.season', season)
      .is('leagues.deleted_at', null)
      .not('team_id', 'is', null)
      .order('id')
      .range(from, to),
  )
  const teamIds = seats.flatMap((s) => (s.team_id ? [s.team_id] : []))
  if (teamIds.length === 0) return null
  const rows = await pagedRows('league_rosters: mine', (from, to) =>
    supabase.from('league_rosters').select('id, player_id', { count: 'exact' }).in('team_id', teamIds).order('id').range(from, to),
  )
  return new Set(rows.map((r) => r.player_id))
}

export async function loadMine(supabase: Supabase, options: PageOptions = {}): Promise<MyHighlights> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new HighlightsReadError(401, 'Sign in to see your players.')

  const { at, season } = await readCurrentWeek(supabase, options)
  const roster = await readMyRoster(supabase, user.id, season)
  if (!roster || !at) return { week: at?.week ?? null, hasTeam: roster !== null, videos: [], reels: [] }

  const clips = await readPlayerClips(supabase, at.season, [...roster])
  // This week's points order the cards, even for a card whose clip is older.
  const players = clips.flatMap((c) => subjectsOf(c)).filter((p) => roster.has(p.id))
  const points = await readPoints(supabase, [...needsOf(clips), ...players.map((player) => ({ ...at, player }))])
  const cards = (side: Side) => myPlayers(sideClips(clips, side), roster, points, at)
  return { week: at.week, hasTeam: true, videos: cards('videos'), reels: cards('reels') }
}
