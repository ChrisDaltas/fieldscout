import { normalize } from '@/lib/news/match'

import { classifyVideo, isPreseason, seasonOf, statedWeek, type VideoFacts } from './classify'
import { DEFENSIVE_PLAY, type NameBook, type NameMatch, type NameRule, readNames, throwsToUnknown, type TitleNames } from './match-names'
import { cleanTitle, teamsNamed } from './match-teams'
import type { HighlightType } from './types'

/**
 * Who a video is about and which game it is from. match-names.ts finds the
 * names; this file picks the one the clip is about. When a name or a game is
 * in doubt the answer is nobody or nothing, with the reason.
 */

export interface MatchGame {
  id: string
  season: number
  week: number
  home_team: string
  away_team: string
  kickoff_at: string
}

export type FeaturedRule =
  /** "Josh Allen's best plays…" */
  | 'headline'
  /** The only player the title names. */
  | 'only_name'
  /** The scorer in "Stroud to Marv touchdown"; the passer only appears. */
  | 'receiver'

export interface ClipPlayer {
  playerId: string
  role: 'featured' | 'appears'
  /** 0–1. */
  confidence: number
  /** How he was found; for the featured player, why he is featured, plus how
   *  he was found when that was not by his full name. */
  rule: NameRule | FeaturedRule | `${FeaturedRule}:${NameRule}`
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

/** The word before a name that makes him the other side of the play. */
const OPPONENT_BEFORE =
  /\b(?:vs|versus|against|on|off|over|past|sacks?|sacked|intercepts?|intercepted|picks?|strips?|stops?|denies|tackles?|hits|(?:pass|throw|strike|dime|bomb|ball|tds?|touchdowns?|score) from)$/
const HEADLINE_AFTER = /^(?:best|top|highlights?|every|full|must see|\d+|first)\b/
const HEADLINE_BEFORE = /(?:^|\b(?:highlights?|every|must watch|every \w+ from|all \d+ of) ?)$/

/** What stands between a passer and the player he threw to. */
const PASS_TO = /(?:^|\s)(?:to|finds?|hits|dots|(?:connects|links up) with|connects to)$/

const words = (title: string) => ` ${normalize(title.replace(/&/g, ' and ').replace(/🤝/gu, ' and '))} `

/** "Stroud to Marv": the one who caught it, when these two are teammates and
 *  nobody else is named. */
function receiverOf(norm: string, named: readonly NameMatch[]): NameMatch | null {
  if (named.length !== 2 || !named[0].team || named[0].team !== named[1].team) return null
  const [passer, receiver] = [...named].sort((a, b) => norm.indexOf(` ${a.name} `) - norm.indexOf(` ${b.name} `))
  const between = norm.slice(norm.indexOf(` ${passer.name} `) + passer.name.length + 1, norm.indexOf(` ${receiver.name} `)).trim()
  return PASS_TO.test(between) && between.split(' ').length <= 8 ? receiver : null
}

function pickFeatured(title: string, type: HighlightType, names: TitleNames): { match: NameMatch; rule: FeaturedRule } | null {
  if (type !== 'player_highlights') return null
  const inText = names.matches.filter((m) => m.rule !== 'hashtag')
  // Hashtags decide only when the words name nobody.
  if (inText.length === 0) {
    return names.matches.length === 1 && names.refused.length === 0 ? { match: names.matches[0], rule: 'only_name' } : null
  }
  const norm = words(title)
  const candidates = inText.flatMap((m) => {
    const at = norm.indexOf(` ${m.name} `)
    if (at === -1) return []
    const before = norm.slice(0, at).trim()
    const after = norm.slice(at + m.name.length + 2).trim()
    // Two people share the play: neither is the one it is about.
    const shared = /\band$/.test(before) || /^(?:(?:jr|sr|ii|iii|iv) )?and\b(?! (?:runs|takes|goes|scores|finds|hits|he)\b)/.test(after)
    if (shared || OPPONENT_BEFORE.test(before)) return []
    const rest = after.replace(/^(?:jr|sr|ii|iii|iv) /, '')
    return [{ match: m, headline: HEADLINE_AFTER.test(rest) || (before !== '' && HEADLINE_BEFORE.test(before)) }]
  })
  const headlines = candidates.filter((c) => c.headline)
  if (headlines.length === 1) return { match: headlines[0].match, rule: 'headline' }
  const receiver = names.refused.length === 0 ? receiverOf(norm, inText) : null
  if (receiver) return { match: receiver, rule: 'receiver' }
  const [only] = inText
  const alone =
    inText.length === 1 &&
    names.refused.length === 0 &&
    candidates.length === 1 &&
    // "An ode to Dart #skattebo" is Skattebo's.
    (names.tagged.length === 0 || names.tagged.includes(only.playerId)) &&
    !throwsToUnknown(title, only.name)
  return alone && !DEFENSIVE_PLAY.test(norm) ? { match: candidates[0].match, rule: 'only_name' } : null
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

/** The game under way or just played when the video went up: the team's, or
 *  for NFL Network anybody's. */
function gameBefore(team: string | null, publishedAt: string, games: readonly MatchGame[]): MatchGame | null {
  const published = Date.parse(publishedAt)
  let best: MatchGame | null = null
  for (const g of games) {
    const since = published - Date.parse(g.kickoff_at)
    if (since < 0 || since > RECENT_MS || (team && g.home_team !== team && g.away_team !== team)) continue
    if (!best || Date.parse(g.kickoff_at) > Date.parse(best.kickoff_at)) best = g
  }
  return best
}

/** Everything the index stores about one video; null = not a highlight. */
export function readVideo(
  video: Omit<VideoFacts, 'playerNames' | 'knowsPlayer' | 'hoursIn'>,
  book: NameBook,
  games: readonly MatchGame[],
): ClipReading | null {
  const { sourceTeam, network, publishedAt } = video
  const title = cleanTitle(video.title)
  const last = sourceTeam || network ? gameBefore(sourceTeam, publishedAt, games) : null
  const stated = statedWeek(title)
  const week = stated.week !== null ? { season: stated.season ?? seasonOf(publishedAt), week: stated.week } : last
  const names = readNames(title, { team: sourceTeam, network, week }, book)
  const playerNames = [...names.matches, ...names.refused].map((n) => n.name)
  const type = classifyVideo({
    ...video,
    title,
    playerNames,
    knowsPlayer: names.matches.length > 0,
    hoursIn: last ? (Date.parse(publishedAt) - Date.parse(last.kickoff_at)) / HOUR : null,
  })
  if (!type) return null

  const featured = pickFeatured(title, type, names)
  const namedTeams = teamsNamed(title, playerNames)
  const playerTeams = new Set(names.matches.map((m) => m.team))
  const playerTeam = featured?.match.team ?? (playerTeams.size === 1 ? [...playerTeams][0] : null)
  const game = findGame({ title, type, publishedAt, namedTeams, sourceTeam, playerTeam }, games)
  return {
    type,
    week: game.week,
    season: game.season,
    players: names.matches.map((m): ClipPlayer => {
      const full = m.rule === 'name_team' || m.rule === 'unique_name'
      if (m !== featured?.match) {
        return { playerId: m.playerId, role: 'appears', rule: m.rule, confidence: m.rule === 'name_team' ? 0.9 : 0.8 }
      }
      const sure = featured.rule === 'headline' ? 0.98 : 0.9
      return full
        ? { playerId: m.playerId, role: 'featured', rule: featured.rule, confidence: sure }
        : { playerId: m.playerId, role: 'featured', rule: `${featured.rule}:${m.rule}`, confidence: sure - 0.05 }
    }),
    refused: names.refused,
    teams: [...new Set([...namedTeams, ...(sourceTeam ? [sourceTeam] : [])])],
    game,
  }
}
