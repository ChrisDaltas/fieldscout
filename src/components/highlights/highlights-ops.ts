import type { HighlightsTarget } from '@/hooks/use-highlights'
import type {
  HighlightClip,
  HighlightGameRow,
  HighlightPosition,
  HighlightsHub,
  HighlightTopPlayer,
} from '@/lib/highlights/types'
import { getNflTeam, NFL_TEAMS, type NflTeamInfo } from '@/lib/nfl-teams'

/** Row building and wording for the Highlights hub, shared by the desktop and
 *  phone screens (docs/specs/tasks-highlights.md §3). Pure. */

export const HIGHLIGHTS_HREF = '/app/highlights'
export const EMPTY_COPY = 'Highlights are added every Tuesday.'
export const ERROR_COPY = 'Couldn’t load highlights.'

/** A clip row with fewer clips than this is not shown. */
export const MIN_ROW_CLIPS = 3

export function playerHighlightsHref(playerId: string): string {
  return `${HIGHLIGHTS_HREF}?${new URLSearchParams({ player: playerId })}`
}

export function teamHighlightsHref(abbr: string): string {
  return `${HIGHLIGHTS_HREF}?${new URLSearchParams({ team: abbr })}`
}

/** Which list the address asks for; null = the hub. An unknown team code is
 *  the hub, not a list that can never have anything in it. */
export function highlightsTarget(params: Pick<URLSearchParams, 'get'>): HighlightsTarget | null {
  const player = params.get('player')?.trim()
  if (player) return { kind: 'player', id: player }
  const team = getNflTeam(params.get('team')?.trim())
  return team ? { kind: 'team', abbr: team.abbr } : null
}

// ---------------------------------------------------------------------------
// The hub's rows
// ---------------------------------------------------------------------------

export type HubRow =
  | { kind: 'clips'; key: string; title: string; note: string | null; clips: HighlightClip[] }
  | { kind: 'players'; key: 'best-players'; title: string; players: HighlightTopPlayer[] }
  | { kind: 'teams'; key: 'teams'; title: string; teams: NflTeamInfo[] }

const POSITIONS: readonly HighlightPosition[] = ['QB', 'RB', 'WR', 'TE']

/** The 32 teams, A to Z by city. */
export const HIGHLIGHT_TEAMS: NflTeamInfo[] = Object.values(NFL_TEAMS).sort((a, b) =>
  teamFullName(a).localeCompare(teamFullName(b)),
)

export function teamFullName(team: NflTeamInfo): string {
  return `${team.city} ${team.name}`
}

export function hubRows(hub: HighlightsHub): HubRow[] {
  const clips = (key: string, title: string, list: HighlightClip[], note: string | null = null): HubRow[] =>
    list.length >= MIN_ROW_CLIPS ? [{ kind: 'clips', key, title, note, clips: list }] : []
  return [
    ...clips('best-plays', 'Best plays', hub.bestPlays),
    ...(hub.bestPlayers.length > 0
      ? [{ kind: 'players', key: 'best-players', title: 'Best players', players: hub.bestPlayers } as const]
      : []),
    ...hub.games.flatMap((g) => clips(`game-${g.gameId}`, gameTitle(g), g.clips, gameNote(g))),
    ...POSITIONS.flatMap((pos) => clips(`top-${pos}`, `Top ${pos}s`, hub.positions[pos] ?? [])),
    { kind: 'teams', key: 'teams', title: 'Teams', teams: HIGHLIGHT_TEAMS },
    ...clips('new', 'New this week', hub.newest),
  ]
}

/** Nothing has been indexed: no clip anywhere, not merely rows too short to
 *  show. */
export function hubIsEmpty(hub: HighlightsHub): boolean {
  return (
    hub.hero === null &&
    hub.bestPlays.length === 0 &&
    hub.bestPlayers.length === 0 &&
    hub.newest.length === 0 &&
    hub.games.every((g) => g.clips.length === 0) &&
    POSITIONS.every((pos) => (hub.positions[pos] ?? []).length === 0)
  )
}

export function heroHeading(week: number | null): string {
  return week === null ? 'Best plays' : `Best plays from Week ${week}`
}

/** "Patriots at Chiefs". */
export function gameTitle(game: Pick<HighlightGameRow, 'awayTeam' | 'homeTeam'>): string {
  const name = (abbr: string) => getNflTeam(abbr)?.name ?? abbr
  return `${name(game.awayTeam)} at ${name(game.homeTeam)}`
}

/** "NE 31, KC 28 · Sun, Dec 20" — the day in Eastern time, as the NFL lists
 *  it. A missing score or a bad date is left out. */
export function gameNote(game: Omit<HighlightGameRow, 'clips' | 'gameId'>): string | null {
  const at = new Date(game.kickoffAt)
  const day = Number.isNaN(at.getTime())
    ? null
    : new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' }).format(at)
  const score =
    game.awayScore === null || game.homeScore === null
      ? null
      : `${game.awayTeam} ${game.awayScore}, ${game.homeTeam} ${game.homeScore}`
  return joined([score, day])
}

// ---------------------------------------------------------------------------
// One clip
// ---------------------------------------------------------------------------

function joined(parts: readonly (string | null | undefined)[]): string | null {
  const shown = parts.filter(Boolean)
  return shown.length > 0 ? shown.join(' · ') : null
}

/** "4:07", "1:02:09"; null when the length isn't known. */
export function durationLabel(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return null
  const s = Math.round(seconds)
  const two = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`
}

/** What follows the player's name on a card: "NYG · Wk 15". */
export function clipContext(clip: Pick<HighlightClip, 'featured' | 'week'>): string | null {
  return joined([clip.featured?.team, clip.week === null ? null : `Wk ${clip.week}`])
}

/** "24.3 pts"; null when there is no player or no stat line that week. */
export function pointsLabel(points: number | null | undefined): string | null {
  return points === null || points === undefined || !Number.isFinite(points) ? null : `${points.toFixed(1)} pts`
}

/** The hero's line under its title. The week is already in its heading. */
export function heroMeta(clip: HighlightClip): string | null {
  return joined([clip.featured?.name, clip.featured?.team, pointsLabel(clip.featured?.points), clip.sourceLabel])
}

export function clipCountLabel(n: number): string {
  return `${n} ${n === 1 ? 'clip' : 'clips'}`
}

/** A clip link's accessible name: everything the card says, and where the
 *  link goes. */
export function clipLinkLabel(clip: HighlightClip): string {
  return [
    clip.title,
    clip.featured?.name,
    clip.week === null ? null : `Week ${clip.week}`,
    clip.sourceLabel,
    'opens on YouTube',
  ]
    .filter(Boolean)
    .join(', ')
}

/** Every page's clips, each video once (a clip added between two reads can
 *  push one onto the next page). */
export function pagedClips(pages: readonly { clips: HighlightClip[] }[]): HighlightClip[] {
  const seen = new Set<string>()
  return pages.flatMap((p) => p.clips).filter((c) => !seen.has(c.youtubeId) && Boolean(seen.add(c.youtubeId)))
}

export function errorMessage(error: unknown): string | null {
  return error instanceof Error && error.message ? error.message : null
}
