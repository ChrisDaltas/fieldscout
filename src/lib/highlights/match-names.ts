import { buildIndex, matchNames, type MatchPlayer, type MatchRule, nameKey, normalize, type PlayerIndex, type RefusalReason } from '@/lib/news/match'
import { getNflTeam, NFL_TEAMS } from '@/lib/nfl-teams'

import { quietWordAbbreviations } from './match-teams'

/**
 * Which players a video title names. Full names go through the news matcher.
 * Shorts mostly use less ("Stroud to Marv", "#DakPrescott powers in"), so this
 * file also reads surnames, first names, hashtags and nicknames, but only when
 * one player fits and nothing around the word says it is somebody else. Our
 * player table holds offensive players and kickers, so a defender, coach or
 * announcer can only be ruled out by the words, never looked up.
 */

/** How a short name was tied to its player. */
export type ShortNameRule =
  /** On a team's channel: a surname one player on its roster has. */
  | 'team_surname'
  /** The same with a first name, for a player with a stat line that week. */
  | 'team_first_name'
  /** #DakPrescott; on a team's channel also #skattebo. */
  | 'hashtag'
  | 'nickname'
  /** On NFL Network: a surname one player with a stat line that week has. */
  | 'week_surname'
export type NameRule = MatchRule | ShortNameRule

/** `other_team`: the name belongs to a player of a team this title is not
 *  about. `defender`: the title gives the name a defensive position or play.
 *  `other_person`: the word next to it makes it somebody else's full name. */
export type NameRefusal = RefusalReason | 'defender' | 'other_person'

export interface NameMatch {
  playerId: string
  /** The words in the title, normalized. */
  name: string
  team: string | null
  rule: NameRule
}

export interface TitleNames {
  matches: NameMatch[]
  refused: Array<{ name: string; reason: NameRefusal }>
  /** Players the hashtags name, those the words also name included. */
  tagged: string[]
}

export interface StatLine {
  playerId: string
  season: number
  week: number
  /** The team he played it for: he may have moved since. */
  team: string | null
}

export interface NameBook {
  index: PlayerIndex
  byId: Map<string, MatchPlayer>
  surnames: Map<string, MatchPlayer[]>
  firstNames: Map<string, MatchPlayer[]>
  /** "dakprescott" */
  joined: Map<string, MatchPlayer[]>
  nicknames: Map<string, MatchPlayer>
  /** Players with a stat line and their team then, by `weekKey`. */
  played: Map<string, Map<string, string | null>>
}

/** Who posted it and when: what a short name may be read against. */
export interface NameContext {
  /** The team whose channel it is; null = the NFL channel or NFL Network. */
  team: string | null
  network?: boolean
  /** The week the video belongs to, when one is certain. */
  week?: { season: number; week: number } | null
}

/** Each counts only while exactly one active player has the full name. */
const NICKNAMES: Record<string, string> = {
  cmc: 'Christian McCaffrey',
  jsn: 'Jaxon Smith-Njigba',
  mhj: 'Marvin Harrison Jr.',
  marv: 'Marvin Harrison Jr.',
  jettas: 'Justin Jefferson',
  kirko: 'Kirk Cousins',
  zay: 'Zay Flowers',
  tee: 'Tee Higgins',
  saquon: 'Saquon Barkley',
  bijan: 'Bijan Robinson',
  puka: 'Puka Nacua',
  baker: 'Baker Mayfield',
  caleb: 'Caleb Williams',
  lamar: 'Lamar Jackson',
  dak: 'Dak Prescott',
  ceedee: 'CeeDee Lamb',
  jahmyr: 'Jahmyr Gibbs',
  jamo: 'Jameson Williams',
  uno: "Ja'Marr Chase",
  'amon ra': 'Amon-Ra St. Brown',
  jamarr: "Ja'Marr Chase",
  ja17: 'Josh Allen',
  k9: 'Kenneth Walker III',
  skatt: 'Cam Skattebo',
  shedeur: 'Shedeur Sanders',
  kyren: 'Kyren Williams',
  chuba: 'Chuba Hubbard',
  tmac: 'Tetairoa McMillan',
  't mac': 'Tetairoa McMillan',
  'd mo': 'David Montgomery',
  bucky: 'Bucky Irving',
  deebo: 'Deebo Samuel Sr.',
  jk: 'J.K. Dobbins',
  jt: 'Jonathan Taylor',
  't law': 'Trevor Lawrence',
  chim: 'Chimere Dike',
  hutch: 'Xavier Hutchinson',
  jg: 'Jared Goff',
  muth: 'Pat Freiermuth',
  pop: 'DeMario Douglas',
  smitty: 'DeVonta Smith',
  ferg: 'Jake Ferguson',
  lbiii: 'Luther Burden III',
}

const words = (list: string) => new Set(list.trim().split(/\s+/))

/** Names that are also ordinary words, and the surnames every team has several
 *  of. They need a play verb or a passer
 *  beside them (`strongEvidence`). */
const WORD_NAMES = words(`
  all ali bass bell best black blair blue bond booth boston branch brown burden burns case chase chestnut church cook cooks cooper
  dallas dart day dean dell downs drake durham fields flowers ford foster gay gold golden good grant gray green grimes hall hill
  holiday homer hooker hooper horn house houston hunter hurst hurts irvin israel jam justice key king kirk knight kraft lake lamb lane
  lance large law lemon likely little lock long loop love lucky major mark marks marlin marshall mason means messiah miles mills moody
  payne pierce price princeton rice rich rivers rock roman rome rose ross royals sample sharp sincere small smart sterling stick stone
  strange strong swift tank tate thomas tip tune turner victory wade walker ward warren washington waters wells white will woods worthy
  wright young smith jones johnson williams
`)
/** Of those, the ones a play verb settles only with the title in ordinary
 *  case or a passer beside them; the rest are safe next to any play word. */
const LOOSE_WORD_NAMES = words(
  'cooper drake hunter hurts kirk mason marlin tate thomas turner walker warren ward washington pierce kraft lamb wade marshall ross swift smith jones johnson williams',
)

/** Words that are not part of a name when capitalized beside one. */
const ORDINARY = words(`
  a about absolute absolutely after again air all almost already also always an and another any are as at away back bad ball balls
  baller bang be beast because beautiful been before behind best better between big bigger bomb boom both boy boys breaks bro but by bye
  call called calls came can cannot cant career carry carries cash catch catches caught clean clutch cold come comes comeback connect
  connection connects cooking could crazy dance day deep did different dime dimes do does doin doing dont dot dots down downfield
  dominant drive dub during easy electric elite end ends endzone enough epic escapes even ever every everybody everyone explosive
  extends extra fake fakes far fast feels field fight filthy final find finds fire first flea flicker flip flying for force forever
  fourth free from fumble full game games gave get gets getting gives go goal goes going gone gonna good goodness got gotta grab grabs
  great ground had half hands happy has hat haul hauls have he heads hello hes help her here hes hey high highlight highlights highstep
  him himself his hit hits hold home hot house how huge hurdles hyped i ice if im in incredible insane inside into is isnt it its
  juke jump just keep keeps kick king know knows last launches lead leads leap leaps left let lets like live long longest look looking
  looks loose made magic make makes making man me mercy midfield mode monster more moss mosses moves much must my near need needs never new
  next nfl nice night no nobody not nothing now of off offense oh ok on one ones only open our out outside over pass passes passing past
  perfect personal picks play playing plays please points power powers pull punch punches pure put puts pylon quick ran really receiving
  red redzone reel reels return returns ridiculous right rookie roll rolls run runner running runs rush rushing rushes sauce scamper scampers score scored
  scores scoring season second see sees seven shake shakes she sheesh shot show showtime sick side sideline silly six slant slides smash smooth
  snag snags sneak so some somebody somehow someone soft speed spike spin spins splits squad squeezes stand start starts statement stays
  stiff still stop straight stretch strike strikes strikes strolls strong stuff such super take takes tds td team tell ten that thats the their
  them then there these they third this those three threw through throw throws time to toe together told ton too took top tough toss touch
  touchdown touchdowns trot trots truck trucks try tuddies tuddy turn turns twice two unbelievable under unreal unstoppable up us walk walks walkoff
  wants was watch way we welcome went were what whata whats when where which while who whoa whole whos wide wild will win winner winning wins
  with woo work working wow yac yard yards yeah years yes yet you your youre
  qb rb wr te fb hb k qb1 rb1 wr1 te1 rookie quarterback receiver
  bday birthday vision giving angle szn day night today tonight history
  q1 q2 q3 q4 ot ht nfc afc usa mvp
`)
const TITLED = words('coach coaches hc oc dc gm mr mrs ms dr owner president captain legend cb db s fs ss lb ilb olb mlb de dt dl nt og ot ol lt rt lg rg edge safety linebacker cornerback')
const PLAY_VERB =
  /^(?:finds?|throws?|connects?|launch(?:es)?|dots|drops|dimes|hauls?|punch(?:es)?|powers|scampers|scores|runs|takes|goes|dives|leaps|breaks|catches|snags|grabs|keeps|escapes|trucks|hurdles|highsteps?|strikes|rumbles|mosses|snatches|bulldozes|plows|walks|waltzes|weaves|races)$/
/** Before a short name these make him the other side of the play. */
const AGAINST_HIM = words('vs versus against sacks sacked intercepts intercepted picks strips stops denies tackles over')
/** Defensive plays: a surname in one of these is as likely a defender's. */
const DEFENDERS_PLAY =
  /\b(?:ints?|interceptions?|intercept(?:s|ed)|pick ?(?:six|6)|picks? (?:\w+ )?off|picked (?:\w+ )?off|with the pick|picks(?! up)|sack(?:s|ed)?|strip(?:s|ped)?|fumbles?|stops?|stuff(?:s|ed)?|denie[sd]|block(?:s|ed)?|breaks? up|takedown|turnovers?|recover(?:s|y|ed)|tackles?|tfl|defen[sc]e|defensive|deflect(?:s|ion)|swat(?:s|ted)?)\b/

/** The same for a full name, which is him: only a play done to him counts. */
export const DEFENSIVE_PLAY =
  /\b(?:ints?|interceptions?|intercept(?:s|ed)|pick ?six|picks? off|picked off|sack(?:s|ed)?|strip(?:s|ped)?|fumbles?|stops?|stuff(?:s|ed)?|denie[sd]|blocked|breaks? up)\b/

const TEAM_WORDS = new Set(Object.values(NFL_TEAMS).flatMap((t) => normalize(`${t.city} ${t.name}`).split(' ')))
const PLACE_NAMES = new Set(Object.values(NFL_TEAMS).map((t) => normalize(t.city)))

export const weekKey = (w: { season: number; week: number }) => `${w.season}-${w.week}`

function add<T>(map: Map<string, T[]>, key: string, value: T): void {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

export function buildNameBook(players: readonly MatchPlayer[], lines: readonly StatLine[] = []): NameBook {
  const book: NameBook = {
    index: buildIndex(players),
    byId: new Map(players.map((p) => [p.id, p])),
    surnames: new Map(),
    firstNames: new Map(),
    joined: new Map(),
    nicknames: new Map(),
    played: new Map(),
  }
  for (const [key, list] of book.index.byKey) {
    // "J.K. Dobbins" and "Amon-Ra St. Brown" split at the first real space.
    for (const p of list) {
      const first = normalize(p.full_name.trim().split(/\s+/)[0])
      add(book.firstNames, first, p)
      add(book.surnames, key.slice(first.length + 1), p)
      add(book.joined, key.replaceAll(' ', ''), p)
      const whole = normalize(p.full_name).replaceAll(' ', '')
      if (whole !== key.replaceAll(' ', '')) add(book.joined, whole, p)
    }
  }
  for (const [nick, fullName] of Object.entries(NICKNAMES)) {
    const found = book.index.byKey.get(nameKey(fullName)) ?? []
    if (found.length === 1) book.nicknames.set(nick, found[0])
  }
  for (const line of lines) {
    const key = weekKey(line)
    const week = book.played.get(key) ?? new Map<string, string | null>()
    week.set(line.playerId, line.team)
    book.played.set(key, week)
  }
  return book
}

function linesOf(book: NameBook, context: NameContext): Map<string, string | null> | undefined {
  return context.week ? book.played.get(weekKey(context.week)) : undefined
}

/** His team that week, else his team now. */
function teamThen(player: MatchPlayer, played: Map<string, string | null> | undefined): string | null {
  return played?.get(player.id) ?? player.team
}

/** Full names, by the news matcher's rules. A team channel's own team counts
 *  as named. */
function readFullNames(title: string, context: NameContext, book: NameBook): TitleNames {
  const { team } = context
  const played = linesOf(book, context)
  const source = getNflTeam(team)
  if (team && !source) throw new Error(`unknown team "${team}"`)
  const text = quietWordAbbreviations(title) + (source ? ` | ${source.city} ${source.name}` : '')
  const found = matchNames(text, book.index)
  const norm = ` ${normalize(title)} `
  const names: TitleNames = { matches: [], refused: [...found.refused], tagged: [] }
  for (const m of found.matches) {
    const player = book.byId.get(m.player_id)!
    const name = nameKey(player.full_name)
    const before = norm.slice(0, norm.indexOf(` ${name} `)).trim().split(' ')
    if (TITLED.has(before.at(-1)!)) names.refused.push({ name, reason: 'defender' })
    // On a team's channel a unique name from an unnamed team is more likely
    // that team's own defender or coach with the same name.
    else if (source && m.rule === 'unique_name' && teamThen(player, played) !== team) names.refused.push({ name, reason: 'other_team' })
    else names.matches.push({ playerId: player.id, name, team: teamThen(player, played), rule: m.rule })
  }
  return names
}

interface Token {
  norm: string
  capital: boolean
  /** Nothing but a space before it: it reads on from the last word. */
  joined: boolean
  used: boolean
}

function tokenize(title: string): Token[] {
  const out: Token[] = []
  let end = 0
  for (const m of title.matchAll(/[\p{L}\p{N}]+(?:['’.-]+[\p{L}\p{N}]+)*/gu)) {
    out.push({ norm: normalize(m[0]), capital: /^[\p{Lu}\p{N}]/u.test(m[0]), joined: out.length > 0 && /^['’]?\s+$/.test(title.slice(end, m.index)), used: false })
    end = m.index + m[0].length
  }
  return out
}

/** "TEEEEEE" → "tee" and "te". */
function spellings(norm: string): string[] {
  if (!/([a-z])\1\1/.test(norm)) return [norm]
  return [norm.replace(/([a-z])\1{2,}/g, '$1$1'), norm.replace(/([a-z])\1{2,}/g, '$1')]
}

/** Could this neighbour be the other half of somebody's name? */
function looksLikeName(t: Token | undefined): boolean {
  return t !== undefined && t.capital && !/^\d/.test(t.norm) && t.norm !== '' && !ORDINARY.has(t.norm) && !TEAM_WORDS.has(t.norm)
}

type Found = { player: MatchPlayer; rule: ShortNameRule } | 'shared' | null

function lookUp(phrase: string, book: NameBook, context: NameContext): Found {
  const played = linesOf(book, context)
  for (const spelling of spellings(phrase)) {
    const nick = book.nicknames.get(spelling)
    if (context.team) {
      if (nick && teamThen(nick, played) === context.team) return { player: nick, rule: 'nickname' }
      const mine = (map: Map<string, MatchPlayer[]>) => (map.get(spelling) ?? []).filter((p) => teamThen(p, played) === context.team)
      const last = mine(book.surnames)
      const first = mine(book.firstNames)
      let all = [...new Set([...last, ...first])]
      // A namesake who did not play that week is not the one in the clip.
      if (all.length > 1) all = all.filter((p) => played?.has(p.id))
      if (last.length + first.length > 1 && all.length !== 1) return 'shared'
      if (all.length === 0) continue
      if (last.includes(all[0])) return { player: all[0], rule: 'team_surname' }
      if (played?.has(all[0].id)) return { player: all[0], rule: 'team_first_name' }
      continue
    }
    if (nick && (!context.network || played?.has(nick.id))) return { player: nick, rule: 'nickname' }
    if (!context.network || !played) continue
    const last = (book.surnames.get(spelling) ?? []).filter((p) => played.has(p.id))
    if (last.length > 1) return 'shared'
    if (last.length === 1) return { player: last[0], rule: 'week_surname' }
  }
  return null
}

/** For a name that is also a word: a play verb after it, or a pass to him. */
function strongEvidence(phrase: string, [earlier, before]: Array<Token | undefined>, after: Token | undefined, later: Token | undefined, shouting: boolean): boolean {
  if (PLACE_NAMES.has(phrase) && !LOOSE_WORD_NAMES.has(phrase)) return false
  const passed = before !== undefined && (/^(?:to|finds|hits|by)$/.test(before.norm) || (before.norm === 'for' && /^(?:tds?|touchdowns?|score)$/.test(earlier?.norm ?? '')))
  const acts = after !== undefined && (PLAY_VERB.test(after.norm) || (/^(?:to|hits)$/.test(after.norm) && later?.capital === true))
  const loose = LOOSE_WORD_NAMES.has(phrase) && (acts || passed || /^(?:tds?|touchdowns?|tudd(?:y|ies)|for|with|in|into)$/.test(after?.norm ?? ''))
  return loose || (!shouting && (acts || passed))
}

function readShortNames(title: string, context: NameContext, book: NameBook, names: TitleNames): void {
  const text = title.replace(/[#@][\p{L}\p{N}_]+/gu, ' | ')
  const norm = normalize(text)
  const shouting = !/\p{Ll}{2}/u.test(text.replace(/(?:to|the|for|and|in|of)\b/g, ''))
  const defensive = DEFENDERS_PLAY.test(norm.replace(/\bbreaks? (?:\w+ )?tackles\b|\b(?:follows|behind) (?:his|the) blocks?\b/g, ' '))
  const tokens = tokenize(text)
  for (const { name } of [...names.matches, ...names.refused]) {
    for (let from = 0; from < tokens.length; from++) {
      let joined = ''
      for (let to = from; to < tokens.length && joined.length < name.length; to++) {
        joined = `${joined} ${tokens[to].norm}`.trim()
        if (joined === name) for (let i = from; i <= to; i++) tokens[i].used = true
      }
    }
  }
  const has = new Set(names.matches.map((m) => m.playerId))
  for (let at = 0; at < tokens.length; at++) {
    for (const size of [2, 1]) {
      const part = tokens.slice(at, at + size)
      if (part.length < size || part.some((t) => t.used || !t.capital) || (size === 2 && !part[1].joined)) continue
      const phrase = part.map((t) => t.norm).join(' ')
      // One letter is an initial ("J." for J. Michael Sturdivant).
      if (phrase.length < 2) continue
      const found = lookUp(phrase, book, context)
      if (!found) continue
      const before = part[0].joined ? tokens[at - 1] : undefined
      const next = tokens[at + size]
      const after = next?.joined ? next : undefined
      if (WORD_NAMES.has(phrase) || TEAM_WORDS.has(phrase)) {
        if (!strongEvidence(phrase, [tokens[at - 2], before], after, tokens[at + size + 1], shouting)) continue
      }
      for (const t of part) t.used = true
      const refuse = (reason: NameRefusal) => names.refused.push({ name: phrase, reason })
      if (found === 'shared') {
        refuse('shared_name')
        continue
      }
      const { player, rule } = found
      const alsoFirst = rule !== 'team_surname' && rule !== 'week_surname' ? true : book.firstNames.has(phrase)
      const nextIsName = looksLikeName(after) && (alsoFirst || !/s$/.test(after!.norm)) && !/(?:ed|ing)$/.test(after!.norm)
      if (looksLikeName(before) || nextIsName) refuse('other_person')
      else if (defensive || (before && TITLED.has(before.norm))) refuse('defender')
      else if (before && AGAINST_HIM.has(before.norm)) refuse('other_person')
      else if (!has.has(player.id)) {
        has.add(player.id)
        names.matches.push({ playerId: player.id, name: phrase, team: teamThen(player, linesOf(book, context)), rule })
      }
    }
  }
}

function readHashtags(title: string, context: NameContext, book: NameBook, names: TitleNames): void {
  const played = linesOf(book, context)
  const has = new Set(names.matches.map((m) => m.playerId))
  for (const [, raw] of title.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    const tag = normalize(raw.replaceAll('_', ''))
    const mine = (list: MatchPlayer[] | undefined) => (list ?? []).filter((p) => !context.team || teamThen(p, played) === context.team)
    let found = mine(book.joined.get(tag))
    if (found.length === 0 && book.joined.has(tag)) names.refused.push({ name: tag, reason: 'other_team' })
    if (found.length === 0 && context.team && tag.length >= 4 && !WORD_NAMES.has(tag) && !TEAM_WORDS.has(tag)) {
      const nick = book.nicknames.get(tag)
      found = nick && teamThen(nick, played) === context.team ? [nick] : mine(book.surnames.get(tag))
    }
    if (found.length !== 1) continue
    if (!names.tagged.includes(found[0].id)) names.tagged.push(found[0].id)
    if (has.has(found[0].id)) continue
    has.add(found[0].id)
    names.matches.push({ playerId: found[0].id, name: tag, team: teamThen(found[0], played), rule: 'hashtag' })
  }
}

/** Does the title give the ball from `passer` to somebody we could not name?
 *  "C.J. finds Hutchy for 6" is Hutchy's. */
export function throwsToUnknown(title: string, passer: string): boolean {
  const tokens = tokenize(title)
  const at = tokens.findIndex((t, i) => tokens.slice(i, i + passer.split(' ').length).map((x) => x.norm).join(' ') === passer)
  if (at === -1) return false
  const rest = tokens.slice(at + passer.split(' ').length)
  const to = rest.findIndex((t) => /^(?:to|finds?|hits|dots|with)$/.test(t.norm))
  if (to === -1 || to > 3 || !looksLikeName(rest[to + 1])) return false
  const before = rest[to - 1]?.norm
  if (rest[to].norm === 'to') return before === undefined || /^(?:tds?|touchdowns?|pass|dime|dot|bomb|strike|throws|connects)$/.test(before)
  return rest[to].norm !== 'with' || before === 'connects'
}

/** Every player a title names, and the names turned down. */
export function readNames(title: string, context: NameContext, book: NameBook): TitleNames {
  const names = readFullNames(title, context, book)
  readShortNames(title, context, book, names)
  // A tag on a defender's play is him or his victim.
  if (!DEFENDERS_PLAY.test(normalize(title))) readHashtags(title, context, book, names)
  return names
}
