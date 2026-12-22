import { matchNames, type MatchRule, nameKey, normalize, type PlayerIndex, type RefusalReason } from '@/lib/news/match'
import { getNflTeam } from '@/lib/nfl-teams'

import { classifyVideo, isPreseason, seasonOf, statedWeek, type VideoFacts } from './classify'
import { quietWordAbbreviations, teamsNamed } from './match-teams'
import type { HighlightType } from './types'

/**
 * Who a video is about and which game it is from. The names come from the
 * news matcher; this file adds what a video title needs on top. When a name
 * or a game is in doubt the answer is nobody or nothing, with the reason.
 */

export interface MatchGame {
  id: string
  season: number
  week: number
  home_team: string
  away_team: string
  kickoff_at: string
}

/** `other_team`: the name belongs to a player of a team this title is not
 *  about. `defender`: a defensive position stands before the name, and our
 *  players are offensive players and kickers. */
export type NameRefusal = RefusalReason | 'defender'

export interface TitleNames {
  matches: Array<{ playerId: string; name: string; team: string | null; rule: MatchRule }>
  refused: Array<{ name: string; reason: NameRefusal }>
}

export type FeaturedRule =
  /** "Josh Allen's best plays…" */
  | 'headline'
  /** The only player the title names. */
  | 'only_name'

export interface ClipPlayer {
  playerId: string
  role: 'featured' | 'appears'
  /** 0–1. */
  confidence: number
  rule: FeaturedRule | MatchRule
}

export type NoGameReason =
  | 'covers_many_games'
  | 'preseason'
  | 'no_team'
  | 'too_many_teams'
  | 'no_such_game'
  | 'more_than_one_game'

export interface GameMatch {
  gameId: string | null
  week: number | null
  season: number
  confidence: number
  /** Set when `gameId` is null. */
  reason: NoGameReason | null
}

export interface ClipReading {
  type: HighlightType
  /** Stated in the title, else the matched game's. */
  week: number | null
  /** The same, else the season the video was published in. */
  season: number
  /** At most one is 'featured'. */
  players: ClipPlayer[]
  refused: TitleNames['refused']
  /** Teams named, plus the channel's own team. */
  teams: string[]
  game: GameMatch
}

const DEFENSIVE_POSITION = /\b(?:cb|db|s|fs|ss|lb|ilb|olb|mlb|de|dt|dl|nt|edge|cornerback|safety|linebacker)$/
/** The word before a name that makes him the other side of the play. */
const OPPONENT_BEFORE =
  /\b(?:vs|versus|against|on|off|over|past|sacks?|sacked|intercepts?|intercepted|picks?|strips?|stops?|denies|tackles?|hits|(?:pass|throw|strike|dime|bomb|ball) from)$/
const DEFENSIVE_PLAY =
  /\b(?:ints?|interceptions?|intercept(?:s|ed)|pick ?six|picks? off|picked off|sack(?:s|ed)?|strip(?:s|ped)?|fumbles?|stops?|stuff(?:s|ed)?|denie[sd]|block(?:s|ed)?|breaks? up)\b/
const HEADLINE_AFTER = /^(?:best|top|highlights?|every|full|must see|\d+|first)\b/
const HEADLINE_BEFORE = /(?:^|\b(?:highlights?|every|must watch|every \w+ from|all \d+ of) ?)$/

/** Players named in a title, by the news matcher's rules. A team channel's
 *  own team counts as named. */
export function readNames(title: string, sourceTeam: string | null, index: PlayerIndex): TitleNames {
  const source = getNflTeam(sourceTeam)
  if (sourceTeam && !source) throw new Error(`unknown team "${sourceTeam}"`)
  const text = quietWordAbbreviations(title) + (source ? ` | ${source.city} ${source.name}` : '')
  const found = matchNames(text, index)
  const byId = new Map([...index.byKey.values()].flat().map((p) => [p.id, p]))
  const norm = ` ${normalize(title)} `
  const names: TitleNames = { matches: [], refused: [...found.refused] }
  for (const m of found.matches) {
    const player = byId.get(m.player_id)!
    const name = nameKey(player.full_name)
    const before = norm.slice(0, norm.indexOf(` ${name} `)).trim()
    if (DEFENSIVE_POSITION.test(before)) names.refused.push({ name, reason: 'defender' })
    // On a team's channel a unique name from an unnamed team is more likely
    // that team's own defender or coach with the same name.
    else if (source && m.rule === 'unique_name') names.refused.push({ name, reason: 'other_team' })
    else names.matches.push({ playerId: player.id, name, team: player.team, rule: m.rule })
  }
  return names
}

function pickFeatured(title: string, type: HighlightType, names: TitleNames) {
  if (type !== 'player_highlights') return null
  const norm = ` ${normalize(title.replace(/&/g, ' and '))} `
  const candidates = names.matches.flatMap((m) => {
    const at = norm.indexOf(` ${m.name} `)
    if (at === -1) return []
    const before = norm.slice(0, at).trim()
    const after = norm.slice(at + m.name.length + 2).trim()
    // Two people share the play: neither is the one it is about.
    const shared = /\band$/.test(before) || /^(?:(?:jr|sr|ii|iii|iv) )?and\b/.test(after)
    if (shared || OPPONENT_BEFORE.test(before)) return []
    const rest = after.replace(/^(?:jr|sr|ii|iii|iv) /, '')
    return [{ ...m, headline: HEADLINE_AFTER.test(rest) || (before !== '' && HEADLINE_BEFORE.test(before)) }]
  })
  const headlines = candidates.filter((c) => c.headline)
  if (headlines.length === 1) return { playerId: headlines[0].playerId, team: headlines[0].team, rule: 'headline' as const }
  const alone = names.matches.length === 1 && names.refused.length === 0 && candidates.length === 1
  if (alone && !DEFENSIVE_PLAY.test(norm)) {
    return { playerId: candidates[0].playerId, team: candidates[0].team, rule: 'only_name' as const }
  }
  return null
}

const HOUR = 60 * 60 * 1000
/** A clip with no stated week belongs to a game this recent. */
const RECENT_MS = 6 * 24 * HOUR

export interface FindGameInput {
  title: string
  type: HighlightType
  publishedAt: string
  /** Teams the title names, without the channel's own. */
  namedTeams: readonly string[]
  sourceTeam: string | null
  /** The one team all the named players are on: used when the title names no team. */
  playerTeam?: string | null
}

export function findGame(input: FindGameInput, games: readonly MatchGame[]): GameMatch {
  const stated = statedWeek(input.title)
  const season = stated.season ?? seasonOf(input.publishedAt)
  const none = (reason: NoGameReason): GameMatch => ({ gameId: null, week: stated.week, season, confidence: 0, reason })
  if (isPreseason(input.title)) return none('preseason')
  if (input.type === 'top_plays') return none('covers_many_games')

  const teams = new Set(input.namedTeams)
  if (input.sourceTeam) teams.add(input.sourceTeam)
  if (teams.size > 2) return none('too_many_teams')
  if (teams.size === 0 && input.playerTeam) teams.add(input.playerTeam)
  if (teams.size === 0) return none('no_team')

  const published = Date.parse(input.publishedAt)
  let found = games.filter((g) => {
    const kickoff = Date.parse(g.kickoff_at)
    if (g.season !== season || kickoff > published) return false
    if (![...teams].every((t) => g.home_team === t || g.away_team === t)) return false
    return stated.week !== null ? g.week === stated.week : published - kickoff <= RECENT_MS
  })
  // Two games inside the window (Sunday, then Thursday): the later one.
  if (stated.week === null && found.length > 1) {
    const latest = Math.max(...found.map((g) => Date.parse(g.kickoff_at)))
    found = found.filter((g) => Date.parse(g.kickoff_at) === latest)
  }
  if (found.length === 0) return none('no_such_game')
  if (found.length > 1) return none('more_than_one_game')
  const confidence = (teams.size === 2 ? 0.9 : 0.75) + (stated.week !== null ? 0.09 : 0)
  return { gameId: found[0].id, week: found[0].week, season: found[0].season, confidence, reason: null }
}

/** Everything the index stores about one video; null = not a highlight. */
export function readVideo(
  video: Omit<VideoFacts, 'playerNames'>,
  index: PlayerIndex,
  games: readonly MatchGame[],
): ClipReading | null {
  const { title, sourceTeam, publishedAt } = video
  const names = readNames(title, sourceTeam, index)
  const playerNames = [...names.matches, ...names.refused].map((n) => n.name)
  const type = classifyVideo({ ...video, playerNames })
  if (!type) return null

  const featured = pickFeatured(title, type, names)
  const namedTeams = teamsNamed(title, playerNames)
  const playerTeams = new Set(names.matches.map((m) => m.team))
  const playerTeam = featured?.team ?? (playerTeams.size === 1 ? [...playerTeams][0] : null)
  const game = findGame({ title, type, publishedAt, namedTeams, sourceTeam, playerTeam }, games)
  return {
    type,
    week: game.week,
    season: game.season,
    players: names.matches.map((m): ClipPlayer => {
      if (m.playerId === featured?.playerId) {
        return { playerId: m.playerId, role: 'featured', rule: featured.rule, confidence: featured.rule === 'headline' ? 0.98 : 0.9 }
      }
      return { playerId: m.playerId, role: 'appears', rule: m.rule, confidence: m.rule === 'name_team' ? 0.9 : 0.8 }
    }),
    refused: names.refused,
    teams: [...new Set([...namedTeams, ...(sourceTeam ? [sourceTeam] : [])])],
    game,
  }
}
