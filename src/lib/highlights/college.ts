import { nameKey, normalize } from '@/lib/news/match'
import { NFL_TEAMS } from '@/lib/nfl-teams'

import type { CollegeChannel } from './college-channels'
import { isLiteralHighlight } from './literal'
import { teamsNamed, withoutPhrases } from './match-teams'

/**
 * Which rookies a college video is about, from its title and its channel
 * (tasks-highlights §3b). Pure. Tuned on every upload of 2025-26 from these
 * channels that contains a rookie's name.
 */

export interface Rookie {
  id: string
  name: string
  /** As `players.college` spells it. */
  college: string | null
  team: string | null
}

export type CollegeRefusal =
  | 'no_rookie'
  /** Two rookies have the name, so it names neither. */
  | 'shared_name'
  | 'not_a_highlight'
  /** A practice, a camp or a preseason game. */
  | 'practice'
  /** A show, a ranking or an award. */
  | 'show'
  | 'other_sport'
  /** Another school's player with his name. */
  | 'other_college'
  /** Nothing says it is this player and not a namesake. */
  | 'no_sign'

/** What told him from a namesake; stored as the link's `rule`. */
export type CollegeSign = 'college_name' | 'own_channel' | 'football' | 'nfl'

export interface NamedRookie {
  id: string
  name: string
  rule: CollegeSign
}

export type CollegeReading = { rookies: NamedRookie[]; refused: null } | { rookies: null; refused: CollegeRefusal }

/** The channel facts the rule reads; an NFL team's channel has neither. */
export type TitleChannel = Pick<CollegeChannel, 'team'> & Partial<Pick<CollegeChannel, 'footballOnly' | 'school'>>

// ---------------------------------------------------------------------------
// Schools
// ---------------------------------------------------------------------------

/** One school, the `players.college` spellings and what titles call it. */
const SAME_SCHOOL: readonly (readonly string[])[] = [
  ['Alabama', 'Bama'],
  ['Brigham Young', 'BYU'],
  ['California', 'Cal'],
  ['Connecticut', 'UConn'],
  ['East Carolina', 'ECU'],
  ['Florida International', 'FIU'],
  ['Florida State', 'FSU'],
  ['Georgia Tech', 'GT'],
  ['Louisiana', 'LA-Lafayette', 'Louisiana-Lafayette'],
  ['LSU', 'Louisiana State'],
  ['Miami (FL)', 'Miami'],
  ['Miami (OH)', 'Miami Ohio'],
  ['NC State', 'North Carolina State'],
  ['North Carolina', 'UNC'],
  ['North Dakota State', 'NDSU'],
  ['Ole Miss', 'Mississippi'],
  ['Pittsburgh', 'Pitt'],
  ['Prairie View', 'Prairie View A&M'],
  ['SMU', 'Southern Methodist'],
  ['Texas A&M', 'Texas A and M', 'TAMU'],
  ['UCF', 'Central Florida'],
  ['USC', 'Southern California'],
  ['Virginia', 'UVA'],
  ['West Virginia', 'WVU'],
]
const SCHOOL_KEY = new Map(SAME_SCHOOL.flatMap(([first, ...rest]) => [first, ...rest].map((s) => [normalize(s), normalize(first)] as const)))
const schoolKey = (name: string) => SCHOOL_KEY.get(normalize(name)) ?? normalize(name)

/** Schools whose name is as often a person's or a word: "Cleveland Brown
 *  Denzel Boston". They count for their own player, never as another school. */
const ALSO_WORDS: ReadonlySet<string> = new Set(
  ['Barton', 'Brown', 'Bryant', 'Campbell', 'Drake', 'Howard', 'Liberty', 'Marshall', 'Penn', 'Rice', 'Temple', 'Troy'].map(normalize),
)

/** First names titles shorten or spell out: "Nick Singleton" for Nicholas. */
const FIRST_NAMES: readonly (readonly string[])[] = [
  ['cam', 'cameron'],
  ['chris', 'christopher'],
  ['joe', 'joseph'],
  ['josh', 'joshua'],
  ['matt', 'matthew'],
  ['mike', 'michael'],
  ['nate', 'nathan', 'nathaniel'],
  ['nick', 'nicholas'],
  ['rob', 'robert'],
  ['will', 'william'],
  ['zach', 'zachary'],
]

function nameKeys(name: string): string[] {
  const [first, ...rest] = nameKey(name).split(' ')
  return (FIRST_NAMES.find((forms) => forms.includes(first)) ?? [first]).map((form) => [form, ...rest].join(' '))
}

export interface CollegeBook {
  /** Rookies by `nameKey`, under each form of the first name. */
  byName: ReadonlyMap<string, readonly Rookie[]>
  /** Finds every school in normalized text, the longest name first. A word
   *  before or after makes it another school: "Arkansas State", "Northern
   *  Iowa", "Texas Southern". */
  schools: RegExp
}

/** `colleges`: every `players.college` value there is. */
export function buildCollegeBook(rookies: readonly Rookie[], colleges: readonly string[]): CollegeBook {
  const byName = new Map<string, Rookie[]>()
  for (const r of rookies) for (const key of nameKeys(r.name)) byName.set(key, [...(byName.get(key) ?? []), r])
  const names = [...new Set([...colleges, ...rookies.flatMap((r) => r.college ?? []), ...SAME_SCHOOL.flat()].map(normalize))]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
  return {
    byName,
    schools: new RegExp(
      `\\b(?:(?:north|south|east|west)(?:ern)? |central )?(?:${names.join('|')})(?: (?:state|st|tech|a m|southern|christian|pine bluff))?\\b`,
      'g',
    ),
  }
}

interface SchoolMention {
  key: string
  /** Named only as who he played: "vs. UCLA", "at No. 5 Oregon". */
  opponent: boolean
}

const VERSUS = /\b(?:vs?|versus|against|over|past|at)(?: (?:the|no|\d+))*$/
/** What a player's name is swapped for before schools are looked for: Mike
 *  Washington did not play for Washington. */
const PLAYER = 'theplayer'
/** Between two schools, "UCLA vs. Indiana" or "Georgia Bulldogs vs. Kentucky":
 *  the game's name, not "Cal's Chris Bell vs. Louisville". */
const MATCHUP = new RegExp(`^ (?:(?!(?:s|highlights|${PLAYER}) )\\w+ ){0,2}(?:vs?|versus|at) (?:(?:no )?\\d+ )?$`)

function schoolsIn(norm: string, book: CollegeBook): SchoolMention[] {
  const found = [...norm.matchAll(book.schools)]
  return found.map((m) => {
    const before = norm.slice(0, m.index).trimEnd()
    const inMatchup = found.some((o) => o.index < m.index && MATCHUP.test(norm.slice(o.index + o[0].length, m.index)))
    return { key: schoolKey(m[0].replace(/ st$/, ' state')), opponent: VERSUS.test(before) && !inMatchup }
  })
}

// ---------------------------------------------------------------------------
// Is it a highlight video
// ---------------------------------------------------------------------------

const PRACTICE = /\b(?:practices?|otas?|mini ?camp|camp|pre ?season|spring game|scrimmage|pro day|combine|workouts?)\b/
const SHOW = /\b(?:watch ?(?:along|party)|awards? (?:show|ceremony)|rankings?|ranking|ranks|b1g today|landing spots?|mock draft)\b/
const OTHER_SPORT =
  /\b(?:(?:basket|base|soft|volley)ball|nba|wnba|hoops|march madness|forward|guard|f g|dunks?|buzzer|triple double|\d+ (?:pts?|points)|soccer|lacrosse|hockey|wrestling|track and field)\b/

/** What the draft adds to a highlight title. The word alone would make it talk. */
const DRAFT_WORDS = /#\w*draft\w*|\b(?:20\d\d )?(?:nfl )?(?:draft(?:ed)?|drft)(?: (?:picks?|class|prospects?|day|night))?\b/gi

/** The title as `isLiteralHighlight` should read it. */
function plain(title: string): string {
  return title
    .replace(/\bpresented by [^|]*/gi, ' ')
    .replace(/\b(?:draft|scouting) tapes?\b/gi, 'highlights')
    // "18 MINUTES of Josh Cameron Catches".
    .replace(/\b\d+ minutes of\b/gi, 'highlights')
    .replace(DRAFT_WORDS, ' ')
    .replace(/\bcollege\b/gi, ' ')
    .replace(/\b[\w']+ award winner\b/gi, ' ')
    .replace(/\bTDs\b/g, 'touchdowns')
    // "Highlight vs. NC State", "Draft Highlight | Round 7": the noun, not "a highlight TD".
    .replace(/\bhighlight(?=\s*(?:$|\||vs\b))/gi, 'highlights')
}

// ---------------------------------------------------------------------------
// The rule
// ---------------------------------------------------------------------------

const FOOTBALL = /\b(?:football|cfb|heisman|touchdowns?|tds?|catch(?:es)?|quarterback|qbs?|running backs?|rbs?|wide receivers?|wrs?|tight ends?)\b/
const NFL_WORDS = /\b(?:nfl|nfldraft|draft|drafted)\b/
const NFL_NAMES = Object.values(NFL_TEAMS).map((t) => normalize(`${t.city} ${t.name}`))

function signFor(
  rookie: Rookie,
  title: { raw: string; norm: string; schools: readonly SchoolMention[]; names: readonly string[] },
  channel: TitleChannel,
): CollegeSign | 'other_college' | null {
  const own = rookie.college ? schoolKey(rookie.college) : null
  const his = title.schools.filter((s) => s.key === own)
  if (his.some((s) => !s.opponent)) return 'college_name'
  // "Cal's Chris Bell Highlights vs. Louisville" is not Louisville's Chris Bell.
  if (title.schools.some((s) => !s.opponent && s.key !== own && !ALSO_WORDS.has(s.key))) return 'other_college'
  if (own && channel.school && schoolKey(channel.school) === own) return 'own_channel'
  if (channel.footballOnly || FOOTBALL.test(title.norm)) return 'football'
  if (channel.team !== null && channel.team === rookie.team) return 'nfl'
  if (NFL_WORDS.test(title.norm) || (rookie.team && teamsNamed(title.raw, title.names).includes(rookie.team))) return 'nfl'
  return null
}

export function readCollegeTitle(raw: string, channel: TitleChannel, book: CollegeBook): CollegeReading {
  const refuse = (refused: CollegeRefusal): CollegeReading => ({ rookies: null, refused })
  const norm = normalize(raw)
  const names = [...book.byName.keys()].filter((name) => ` ${norm} `.includes(` ${name} `))
  if (names.length === 0) return refuse('no_rookie')
  const named = [...new Set(names.flatMap((name) => (book.byName.get(name)?.length === 1 ? book.byName.get(name)! : [])))]
  if (named.length === 0) return refuse('shared_name')
  if (PRACTICE.test(norm)) return refuse('practice')
  if (SHOW.test(norm)) return refuse('show')
  if (OTHER_SPORT.test(norm)) return refuse('other_sport')
  if (!isLiteralHighlight(plain(raw))) return refuse('not_a_highlight')

  // The Tennessee Titans' pick did not play for Tennessee.
  const schools = schoolsIn(names.reduce((text, name) => text.replaceAll(name, PLAYER), withoutPhrases(norm, NFL_NAMES)), book)
  const signs = named.map((r) => ({ id: r.id, name: r.name, rule: signFor(r, { raw, norm, schools, names }, channel) }))
  const rookies = signs.filter((s): s is NamedRookie => s.rule !== null && s.rule !== 'other_college')
  if (rookies.length > 0) return { rookies, refused: null }
  return refuse(signs.some((s) => s.rule === 'other_college') ? 'other_college' : 'no_sign')
}

// ---------------------------------------------------------------------------
// Which one leads
// ---------------------------------------------------------------------------

const COUNT = '\\d+|two|three|four|five|six'
const MONTH = 'august|september|october|november|december|january'
/** An opponent, a stat line or a date; NBC tags one game's cut "COLLEGE
 *  FOOTBALL HIGHLIGHTS". */
const ONE_GAME = new RegExp(
  `\\b(?:vs?|versus|against|win over|highlights at|performance|opener|yard game|college football highlights|(?:${COUNT}) (?:\\w+ )?(?:touchdowns?|tds?)|(?:${MONTH}) \\d+)\\b`,
)

/** Whether a college video is one game's, not a season's or a career's. */
export const isOneGame = (title: string): boolean => ONE_GAME.test(normalize(title))
