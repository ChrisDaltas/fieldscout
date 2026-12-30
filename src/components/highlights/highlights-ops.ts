import type { HighlightsTarget } from '@/hooks/use-highlights'
import type {
  HighlightClip,
  HighlightGame,
  HighlightPlayerCard,
  HighlightRankedPlayer,
  HighlightsPage,
  HighlightsSide,
  HighlightWaiverPlayer,
} from '@/lib/highlights/types'
import { getNflTeam, NFL_TEAMS, type NflTeamInfo } from '@/lib/nfl-teams'

/** Row building and wording for the Highlights page, shared by the desktop and
 *  phone screens (docs/specs/tasks-highlights.md §3, §3a). Pure. */

export const HIGHLIGHTS_HREF = '/app/highlights'
export const EMPTY_COPY = 'Highlights are added every Tuesday.'
/** On a player's card with no video. */
export const NO_VIDEO_COPY = 'No highlight video yet'
export const ERROR_COPY = 'Couldn’t load highlights.'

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
// Videos and Reels
// ---------------------------------------------------------------------------

/** The page's two sides. A reel is a YouTube Short; they never mix. */
export type SideKey = 'videos' | 'reels'

export const SIDES: readonly { value: SideKey; label: string }[] = [
  { value: 'videos', label: 'Videos' },
  { value: 'reels', label: 'Reels' },
]

export const EMPTY_SIDE: Record<SideKey, { copy: string; other: SideKey; go: string }> = {
  videos: { copy: 'No highlight videos yet.', other: 'reels', go: 'See reels' },
  reels: { copy: 'No reels yet.', other: 'videos', go: 'See videos' },
}

export const sideOf = (clip: Pick<HighlightClip, 'isShort'>): SideKey => (clip.isShort ? 'reels' : 'videos')

export function highlightsSide(params: Pick<URLSearchParams, 'get'>): SideKey {
  return params.get('show') === 'reels' ? 'reels' : 'videos'
}

/** The page's address on `side`: Videos is the bare one. */
export function sideHref(search: string, side: SideKey): string {
  const params = new URLSearchParams(search)
  if (side === 'reels') params.set('show', side)
  else params.delete('show')
  const query = params.toString()
  return query ? `${HIGHLIGHTS_HREF}?${query}` : HIGHLIGHTS_HREF
}

interface SideRead {
  data?: { pages: readonly { clips: HighlightClip[]; college?: HighlightClip[] }[] }
  isError: boolean
}

/** A rookie's college videos: they come with the first page of his videos. An
 *  answer the CDN kept from before there were any has no such field. */
export function collegeClips(videos: Pick<SideRead, 'data'>): HighlightClip[] {
  return videos.data?.pages[0]?.college ?? []
}

export interface ClipGroup<R> {
  group: SideKey | 'college'
  /** How its cards look: a college video is a video. */
  side: SideKey
  title: string
  /** What loads more of it; null = all of it is here. */
  read: R | null
  clips: HighlightClip[]
}

/** A list's clips under their headings: Videos, College, Reels. One with none
 *  is left out; a side that didn't load stays, with no clips, to say so. */
export function clipGroups<R extends SideRead>(read: Record<SideKey, R>): ClipGroup<R>[] {
  const [videos, reels] = SIDES.map(
    ({ value, label }): ClipGroup<R> => ({ group: value, side: value, title: label, read: read[value], clips: pagedClips(read[value].data?.pages ?? []) }),
  )
  const college: ClipGroup<R> = { group: 'college', side: 'videos', title: 'College', read: null, clips: collegeClips(read.videos) }
  return [videos!, college, reels!].filter((g) => g.clips.length > 0 || (g.read !== null && !g.read.data && g.read.isError))
}

/** Both sides at once, so that reels never move down under a finger. */
export function clipsState(read: Record<SideKey, SideRead>): 'loading' | 'failed' | 'ready' {
  const sides = [read.videos, read.reels]
  if (sides.some((r) => !r.data && !r.isError)) return 'loading'
  return sides.some((r) => r.data) ? 'ready' : 'failed'
}

// ---------------------------------------------------------------------------
// The page's rows
// ---------------------------------------------------------------------------

export type PageRow =
  | { kind: 'ranked'; key: 'players-of-the-week'; title: string; week: number | null; note: string | null; groups: RankedGroup[] }
  | { kind: 'mine'; key: 'mine' }
  | { kind: 'waiver'; key: 'waiver'; title: string; week: number | null; players: HighlightWaiverPlayer[] }
  | { kind: 'clips'; key: string; title: string; note: string | null; clips: HighlightClip[]; playAll?: true }
  | { kind: 'teams'; key: 'teams'; title: string; teams: NflTeamInfo[] }

export interface RankedGroup {
  position: 'QB' | 'RB' | 'WR'
  title: string
  players: HighlightRankedPlayer[]
}

const RANKED: readonly Omit<RankedGroup, 'players'>[] = [
  { position: 'QB', title: 'Quarterbacks' },
  { position: 'RB', title: 'Running backs' },
  { position: 'WR', title: 'Wide receivers' },
]

/** One side's rows in §3a's order. A row with nothing in it is left out; Teams is always there.
 *  `mine` only marks the place of "Your players", which loads on its own. */
export function pageRows(page: HighlightsPage, side: SideKey): PageRow[] {
  const { playersOfTheWeek, waiver, games, newest } = page[side]
  const clips = (key: string, title: string, list: HighlightClip[], note: string | null = null): PageRow[] =>
    list.length > 0 ? [{ kind: 'clips', key, title, note, clips: list }] : []
  const groups = RANKED.map((r) => ({ ...r, players: playersOfTheWeek[r.position] })).filter((g) => g.players.length > 0)
  return [
    ...(groups.length > 0
      ? [
          {
            kind: 'ranked',
            key: 'players-of-the-week',
            title: 'Players of the week',
            week: page.week,
            note: page.week === null ? null : `Week ${page.week}`,
            groups,
          } as const,
        ]
      : []),
    { kind: 'mine', key: 'mine' },
    ...(waiver.length > 0
      ? [{ kind: 'waiver', key: 'waiver', title: 'Waiver wire pickups', week: page.week, players: waiver } as const]
      : []),
    ...(side === 'reels' ? clips('quick-clips', 'Quick clips', page.reels.quickClips).map((r) => ({ ...r, playAll: true }) as PageRow) : []),
    ...games.flatMap((g) => clips(`game-${g.gameId}`, gameTitle(g), g.clips, gameNote(g))),
    ...(side === 'videos' ? clips('best-plays', 'Best plays', page.videos.bestPlays) : []),
    { kind: 'teams', key: 'teams', title: 'Teams', teams: HIGHLIGHT_TEAMS },
    ...clips('new', 'New this week', newest),
  ]
}

/** No clip on this side at all. */
export function sideIsEmpty(page: HighlightsPage, key: SideKey): boolean {
  const side: HighlightsSide = page[key]
  return (
    (key === 'videos' ? page.videos.bestPlays : page.reels.quickClips).length === 0 &&
    side.newest.length === 0 &&
    side.waiver.length === 0 &&
    side.games.every((g) => g.clips.length === 0) &&
    RANKED.every((r) => side.playersOfTheWeek[r.position].every((p) => p.clip === null))
  )
}

/** Nothing has been indexed: no clip anywhere. */
export function pageIsEmpty(page: HighlightsPage): boolean {
  return SIDES.every((s) => sideIsEmpty(page, s.value))
}

/** The clips the viewer can roll through, in the row's order. */
export function playableClips(clips: readonly HighlightClip[]): HighlightClip[] {
  return clips.filter((c) => c.playsHere)
}

/** What a player's card opens in the viewer: his clips, from the one it
 *  shows. null = his clip doesn't play here. */
export function playerRoll(card: Pick<HighlightPlayerCard, 'clip' | 'more'>): { clips: HighlightClip[]; start: number } | null {
  const { clip } = card
  if (!clip?.playsHere) return null
  const clips = playableClips(card.more)
  const start = clips.findIndex((c) => c.youtubeId === clip.youtubeId)
  return start === -1 ? { clips: [clip, ...clips], start: 0 } : { clips, start }
}

/** The 32 teams, A to Z by city. */
export const HIGHLIGHT_TEAMS: NflTeamInfo[] = Object.values(NFL_TEAMS).sort((a, b) =>
  teamFullName(a).localeCompare(teamFullName(b)),
)

export function teamFullName(team: NflTeamInfo): string {
  return `${team.city} ${team.name}`
}

/** "Patriots at Chiefs". */
export function gameTitle(game: Pick<HighlightGame, 'awayTeam' | 'homeTeam'>): string {
  const name = (abbr: string) => getNflTeam(abbr)?.name ?? abbr
  return `${name(game.awayTeam)} at ${name(game.homeTeam)}`
}

/** "NE 31, KC 28 · Sun, Dec 20" — the day in Eastern time, as the NFL lists
 *  it. A missing score or a bad date is left out. */
export function gameNote(game: Omit<HighlightGame, 'clips' | 'gameId'>): string | null {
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

type ClipTime = Pick<HighlightClip, 'week'> & Partial<Pick<HighlightClip, 'college'>>

/** When a clip is from: "Wk 15" (`long`: "Week 15"), or "College". */
export function clipWhen({ week, college }: ClipTime, long = false): string | null {
  if (college) return 'College'
  return week === null ? null : `${long ? 'Week' : 'Wk'} ${week}`
}

/** Under a player's name: "WR · CIN", and "Wk 13 clip" or "College" when his
 *  clip is not from the page's week, because the points beside it are. */
export function playerCardLine({ player, clip }: HighlightPlayerCard, pageWeek: number | null): string {
  const older = clip !== null && clip.week !== null && clip.week !== pageWeek
  return [player.position, player.team, clip?.college ? 'College' : older ? `Wk ${clip.week} clip` : null].filter(Boolean).join(' · ')
}

/** What follows the player's name on a card: "NYG · Wk 15", "TEN · College". */
export function clipContext(clip: Pick<HighlightClip, 'featured'> & ClipTime): string | null {
  return joined([clip.featured?.team, clipWhen(clip)])
}

/** A title without the run of hashtags it ends in. */
export function clipTitle(title: string): string {
  return title.replace(/(?:\s*#[\p{L}_][^\s#]*)+\s*$/u, '').trim() || title
}

/** `short` ("1.5M") is the phone's narrow card. */
export function addsLabel(adds: number, short = false): string {
  return `Added ${adds.toLocaleString('en-US', short ? { notation: 'compact' } : undefined)} ${adds === 1 ? 'time' : 'times'}`
}

/** "24.3 pts"; null when there is no player or no stat line that week. */
export function pointsLabel(points: number | null | undefined): string | null {
  return points === null || points === undefined || !Number.isFinite(points) ? null : `${points.toFixed(1)} pts`
}

/** A clip link's accessible name: everything the card says, and where the
 *  link goes. */
export function clipLinkLabel(clip: HighlightClip): string {
  return [
    clipTitle(clip.title),
    clip.featured?.name,
    clipWhen(clip, true),
    clip.sourceLabel,
    'opens on YouTube',
  ]
    .filter(Boolean)
    .join(', ')
}

/** The accessible name of the button that plays a clip here. */
export function clipPlayLabel(clip: HighlightClip): string {
  return ['Play', [clipTitle(clip.title), clip.featured?.name, clipWhen(clip, true)].filter(Boolean).join(', ')].join(' ')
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
