import { normalize } from '@/lib/news/match'

import { teamsNamed, withoutPhrases } from './match-teams'
import type { HighlightType } from './types'

/**
 * What a video is, from its title, its channel and its length. null = not a
 * highlight, and not stored. Team channels need a positive sign (the word
 * "highlights", "best plays", a touchdown in a short clip); the NFL channel's
 * short videos also count when they only name a player.
 */

export interface VideoFacts {
  title: string
  /** The team whose channel posted it; null = the NFL channel. */
  sourceTeam: string | null
  durationSeconds: number | null
  /** ISO instant. */
  publishedAt: string
  /** Normalized player names found in the title (`readNames` in match.ts). */
  playerNames?: readonly string[]
}

const SHORT_CLIP_SECONDS = 150
const MAX_SECONDS = 60 * 60
/** A video titled only "49ers vs. Chargers | Week 15" is the game's
 *  highlights at this length; shorter is a trailer, longer is a show. */
const MATCHUP_SECONDS = { min: 90, max: 20 * 60 }

/** Tested on normalized text: "Mic'd" is "micd", "Pre-Game" is "pre game". */
const NOT_A_HIGHLIGHT = new RegExp(
  `\\b(?:${[
    'press conferences?|pressers?|press pass|scrums?|availability|media|interview(?:s|ed)?|q and a',
    'podcast|episode|show(?<!on a show)|daily|weekly|unfiltered|uncut|roundtable|insiders?|huddle|report|live|storyline',
    'mic d|micd|sights and sounds|sounds of|sound|camcorder|all access|behind the scenes|locker room|speech|pep talk',
    'previews?|previewing|pre ?game|post ?game|trailer|predictions?|keys to|game plan|gameplan|hype|in 10|power rankings',
    'react(?:s|ed|ing|ions?)?|recap(?:s|ped|ping)?|review(?:s|ed|ing)?|breaks? down|break ?downs?|breaking down|film|playback|debate',
    'talks?|talkin|talking|discuss(?:es|ing)?|describes?|explains?|reflects?|says|joins?|shares?|answers?',
    'radio|booth|calls',
    'fantasy|draft|uniforms?|vote|probowlvote|mascots?|puppies|pro ?bowl|practice|training camp|kids|madden',
    // Show names that would otherwise read as a game story.
    'baltimore ravens final drive|birdwatch|vault|final thoughts',
    'memories|throwback|all time|in \\w+ history',
    // Reaction shots.
    'smil(?:es|ed|ing)|all of us',
    // A season's or career's worth: "All 19 of Chuba Hubbard's TDs".
    'all (?:[7-9]|\\d\\d+)(?: of)?',
  ].join('|')})\\b`,
)

/** "Career highlights" and "every career touchdown" look back over years.
 *  "First career win", "career day" and "career-high" are one game. */
const CAREER_LOOK_BACK =
  /(?<!\b(?:first|second|third|fourth|fifth|\d+(?:st|nd|rd|th)) (?:nfl )?)\bcareer\b(?! (?:high|long|win|day|night|game|outing|performance|start|debut|best(?! (?:plays?|moments?|highlights?|catches|runs|throws|tds|touchdowns)\b))\b)/

/** A question or an explainer: "How the Broncos earned…". */
const EXPLAINER_START = /^(?:how|why|what s|whats|everything|inside|can the|will the|is|who)\b(?! runs)/

/** Two of these make a title Spanish, German, French or Portuguese. */
const FOREIGN_WORDS = /\b(?:los|las|el|la|del|de|una?|con|por|para|que|les|encanta|contra|der|die|und|mit|gegen|le|et|pour|os|com|otra|charla)\b/g

const PLAY_WORD =
  /\b(?:tds?|touchdowns?|ints?|interceptions?|intercepts?|intercepted|pick ?six|picks? off|picked off|strip sacks?|sacks?|fumbles?|catch(?:es)?|mossed|one handed|to the house|flea flicker|field goal|hurdles?|stiff arms?|blocked|what a (?:play|catch|throw|run)|crazy play|play of the|rushing yards|(?:punt|kick) return|threading the needle|runs? it in|highlights?)\b/

/** The NFL channel's looser play talk, for its short clips only: on a team's
 *  channel "on the board" or "scores" is as often about something else. */
const NFL_PLAY_WORD =
  /\b(?:scores|scoop and score|on the board|(?:finds|sees) (?:daylight|the end ?zone)|end ?zone|for the pick|(?:for another|that|for) 6|goes deep|hauls? it in|launches it|snags?|calls game)\b/

/** Jokes and reactions that name a player but show no play. */
const GAG =
  /\b(?:dap up|shout ?out|get you a friend|we see you|is a character|so+ chill|excited for|all the love|santa)\b/

const BEST_PLAYS =
  /\b(?:top|best)(?: \d+)?(?: (?:offensive|defensive|special teams))? (?:plays?|catches|runs|throws|touchdowns|tds)\b/
const EVERY_PLAY =
  /\bevery (?:\w+ ){0,3}(?:throws?|catch|run|completions?|touch|target|carry|reception|rush|snap|sack|td|touchdown)\b|\ball \d+ (?:of )?.*\b(?:tds|touchdowns|catches|sacks|carries)\b/
const STAT_GAME = /\b\d+ (?:yards?|tds?|touchdowns?)\b.*\b(?:game|performance|day)\b/
const LEAGUE_WIDE =
  /\bevery (?:single )?touchdown (?:of|from|in)\b|\bbest plays? (?:of|from) (?:week|sunday|saturday|thursday|monday)\b|\btop (?:\d+ )?plays (?:of|from) (?:week|sunday|the week)\b/
const GAME_STORY = /\b(?:game winning drive|(?:insane|crazy|wild|thrilling|epic) (?:week \d+ )?ending|down to the wire)\b/
const COMEBACK = /\b(?:comeback|overtime)\b/
const AGAINST = /\b(?:vs|versus|at(?! the\b)|against|win over|loss to)\b/

/** Words that say nothing about whose highlights they are. */
const FILLER =
  /\b(?:the|a|full|full game|game|extended|must watch|official|nfl|regular|season|week ?\d*|\d{4}|and|\/)\b|\//g

/** January and February belong to the season that began the year before. */
export function seasonOf(iso: string): number {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) throw new Error(`"${iso}" is not a date`)
  return d.getUTCMonth() < 2 ? d.getUTCFullYear() - 1 : d.getUTCFullYear()
}

export function isPreseason(title: string): boolean {
  return /\bpre-? ?season\b/i.test(title)
}

/** Regular-season week and season, only when the title states them. */
export function statedWeek(title: string): { week: number | null; season: number | null } {
  const weeks = new Set([...title.matchAll(/\bweek ?(\d{1,2})\b/gi)].map((m) => Number(m[1])))
  const [only] = weeks
  const week = weeks.size === 1 && only >= 1 && only <= 18 && !isPreseason(title) ? only : null
  const year = /\b(20\d{2}) (?:NFL |Regular )*(?:Season|Week)\b|\b(?:NFL|Week ?\d{1,2}),? (20\d{2})\b/i.exec(title)
  return { week, season: year ? Number(year[1] ?? year[2]) : null }
}

function isForeign(norm: string): boolean {
  return (norm.match(FOREIGN_WORDS) ?? []).length >= 2
}

/** "Ja'Kobi Lane on His Clutch Catch": somebody talking about something. */
function isSomebodyOnSomething(title: string): boolean {
  const m = /^((?:(?:\S*[A-Z]\S*|&|and)\s+){2,8})[Oo]n\s+(?!\d|fire\b|the (?:run|ground|move))/.exec(title)
  return m !== null && !PLAY_WORD.test(normalize(m[1])) && !/[!|]/.test(m[1])
}

function hasQuote(title: string): boolean {
  return /(?:^|[\s(:])['"‘“][^'"’”]+.*?['"’”](?=$|[\s.,!?)|])/.test(title)
}

export function classifyVideo(video: VideoFacts): HighlightType | null {
  const { sourceTeam, durationSeconds: length, playerNames = [] } = video
  const norm = normalize(video.title.replace(/&/g, ' and '))
  if (length !== null && length > MAX_SECONDS) return null
  // The NFL's end-of-game cuts shout first ("TRAVIS HUNTER CALLS GAME! Jaguars
  // vs Texans Week 15 Down To The Wire"), so their words are not a show's.
  const endOfGame =
    sourceTeam === null && GAME_STORY.test(norm) && statedWeek(video.title).week !== null && teamsNamed(video.title, playerNames).length >= 2
  if (!endOfGame) {
    if (NOT_A_HIGHLIGHT.test(norm) || CAREER_LOOK_BACK.test(norm) || EXPLAINER_START.test(norm) || isForeign(norm)) return null
    if (isSomebodyOnSomething(video.title) || GAG.test(norm)) return null
  }
  const season = seasonOf(video.publishedAt)
  if ([...norm.matchAll(/\b((?:19|20)\d{2})\b/g)].some((m) => Number(m[1]) < season)) return null

  // Hashtags are noise for the title rules; the short-clip rule reads them.
  const text = video.title.replace(/#\w+/g, ' ')
  const segments = text.split('|').map((s) => normalize(s.replace(/&/g, ' and '))).filter(Boolean)
  const whole = segments.join(' ')
  const teams = teamsNamed(text, playerNames)
  const oneGame = AGAINST.test(whole) || statedWeek(video.title).week !== null

  /** Whose plays: decided by what stands right before the key words. */
  const owner = (subject: string): 'player' | 'team' | 'nobody' => {
    if (playerNames.some((n) => ` ${subject} `.includes(` ${n} `))) return 'player'
    if (teamsNamed(subject).length > 0) return 'team'
    return subject.replace(FILLER, ' ').trim() ? 'player' : 'nobody'
  }

  if (LEAGUE_WIDE.test(whole) && sourceTeam === null) return 'top_plays'

  for (const segment of segments) {
    const best = BEST_PLAYS.exec(segment)
    if (!best) continue
    const who = owner(segment.slice(0, best.index).replace(/^.*\bhighlights?\b/, ''))
    if (who === 'player') return 'player_highlights'
    if (teams.length >= 2) return 'game_highlights'
    if (sourceTeam === null) return 'top_plays'
    return oneGame ? 'game_highlights' : 'top_plays'
  }

  for (const segment of segments) {
    const word = /\bhighlights?\b/.exec(segment)
    if (!word) continue
    let who = owner(segment.slice(0, word.index))
    if (/\bgame highlights?\b/.test(segment)) who = 'team'
    // "Highlights: Giants vs. Browns" — the subject follows.
    if (who === 'nobody') who = owner(segment.slice(word.index + word[0].length))
    // "Lions at Vikings | Highlights" — the subject is another segment.
    if (who === 'nobody') who = teams.length >= 2 ? 'team' : 'player'
    return who === 'team' ? 'game_highlights' : 'player_highlights'
  }

  if (EVERY_PLAY.test(whole) || STAT_GAME.test(whole)) return 'player_highlights'

  const sides = new Set([...teams, ...(sourceTeam ? [sourceTeam] : [])]).size
  if ((GAME_STORY.test(whole) && sides >= 1) || (COMEBACK.test(whole) && sides >= 2)) return 'game_highlights'

  if (sourceTeam !== null && teams.length === 2 && length !== null) {
    const rest = withoutPhrases(segments[0], playerNames)
    const isMatchup = /^[a-z0-9]+(?: [a-z0-9]+){0,2} (?:vs|at) [a-z0-9]+(?: [a-z0-9]+){0,2}$/.test(rest)
    const onlyWeek = segments.slice(1).every((s) => /^(?:\d{4} )?(?:regular season )?week ?\d+$/.test(s))
    if (isMatchup && onlyWeek && length >= MATCHUP_SECONDS.min && length <= MATCHUP_SECONDS.max) return 'game_highlights'
  }

  if (length !== null && length > SHORT_CLIP_SECONDS) return null
  // Some teams tag nearly every short "#highlights": alone it says nothing.
  const played = playerNames.length > 0 ? norm : normalize(video.title.replace(/#highlights?\b/gi, ' '))
  if (PLAY_WORD.test(played)) return sourceTeam !== null && hasQuote(video.title) ? null : 'player_highlights'
  return sourceTeam === null && (playerNames.length > 0 || NFL_PLAY_WORD.test(played)) ? 'player_highlights' : null
}

/** Whether a stored clip's title names a play or a set of them, not only the
 *  player: "Hunter Henry TD" does, "Josh Allen can do it all" does not. */
export function namesAPlay(title: string): boolean {
  const norm = normalize(title.replace(/&/g, ' and ').replace(/#highlights?\b/gi, ' '))
  return [PLAY_WORD, NFL_PLAY_WORD, BEST_PLAYS, EVERY_PLAY, STAT_GAME].some((re) => re.test(norm))
}
