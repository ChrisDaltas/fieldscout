import { normalize } from '@/lib/news/match'

import { BEST_PLAYS, namesAPlay, NOT_A_HIGHLIGHT } from './classify'

/**
 * Whether a title says it is a highlight video (tasks-highlights §3a): a set of
 * plays, not one play and not somebody talking. Tuned on every stored title of
 * 2026, weeks 1–15.
 */

const COUNT = '(?:\\d+|one|two|three|four|five|six)'
const UNIT = '(?:yards?|yds?|tds?|touchdowns?|sacks?|ints?|interceptions?|catch(?:es)?|receptions?|touch(?:es)?)'
/** Plural: "the best catch since OBJ" is one play. */
const PLAYS = '(?:play|plays|catches|receptions|runs|rushes|carries|throws|passes|completions|sacks|stops|touchdowns|tds)'
const EACH = '(?:throws?|pass(?:es)?|completions?|catch(?:es)?|receptions?|targets?|touch(?:es)?|runs?|rush(?:es)?|carry|carries|snaps?|sacks?|tds?|touchdowns?|interceptions?)'

const SAYS_SO: readonly RegExp[] = [
  /\bhighlights\b/,
  BEST_PLAYS,
  new RegExp(`\\b(?:top|best)(?: \\d+)?(?: (?:offensive|defensive|special teams))? ${PLAYS}\\b`),
  new RegExp(`\\bevery (?:\\w+ ){0,4}${EACH}\\b`),
  new RegExp(`\\ball ${COUNT} (?:of )?(?:\\w+ ){0,4}(?:tds|touchdowns|catches|sacks|carries|interceptions)\\b`),
  // "309-yard, 3-TD game", not "53-yard game-winning field goal".
  new RegExp(`\\b(?:${COUNT} (?:total |scrimmage )?${UNIT} (?:and )?)+(?:(?:rushing|receiving|passing) )?(?:game|performance|day|night|outing)\\b(?! winn)`),
  /\b(?:goes for|hits) [1-5]\d\d (?:\w+ )?yards\b/,
  /\b(?:two|three|four|five|six|[2-6]) (?:\w+ ){0,3}touchdowns\b/,
  /\btouchdown (?:catches|runs|passes)\b/,
  /\b(?:game winning|final) (?:\w+ )?drive\b/,
]

/** "Download the app to watch more highlights", "More highlights coming soon". */
const PROMO = /\bdownload (?:the|our)\b.*$|\bmore (?:\w+ )?highlights\b/g

/** Plays `namesAPlay` does not know ("CALEB TO KALIF!! THAT'S SIX."). */
const ONE_PLAY =
  /\b(?:(?:that|for|gets?|adds|another) (?:6|six)|toe (?:tap|drag)|deep to|house call|walks? it off|(?:one|1) hand|connects with|a (?:dart|laser|strike) (?:from|to))\b/

/** Talk, shows, leader boards, throwbacks, highlights of something else
 *  ("Corgi Races Highlights"), and the end of a broadcast, up to an hour of it. */
const TALK = new RegExp(
  `${NOT_A_HIGHLIGHT.source}|\\b(?:${[
    'analy[sz]\\w*|awards?|coach|command center|altitude advantage|saints hq|director cut|cleveland browns pick six',
    'corgi|leap frogs|statue|high school|leaders|memorable moments|iconic(?!.* highlights)|greatest|years ago|celebrates?|was hyped',
    'my cause|own highlights|handing out|(?:making|make) every',
    'speedy recovery|race to the end ?zone|powered by (?:verizon|reliantenergy)|extravaganza|catches up with|proud wife|a sony',
    'ending|down to the wire|overtime finish',
  ].join('|')})\\b`,
)
/** "Brown on Pick-Six", "Khalil Shakir After Comeback Victory Versus Broncos". */
const SOMEBODY_ON_SOMETHING = /^(?:\w+ ){1,4}on (?:(?:his|her|their)(?! (?:way|back|feet))|being|taking|pick six|(?:first|1st) career)\b/
const AFTER_SOMETHING =
  /^(?:\w+ ){1,4}after (?:(?:his|her|their|the|a|an|first|career|getting|scoring|\d+)\b(?! (?:catch|punt|kick))|(?:\w+ ){0,3}(?:win|victory|loss|defeat|game)\b)/
/** The Cardinals' "Film Room", a studio show: "INSANE TREY MCBRIDE CATCH 👀 | AZ Cardinals". */
const FILM_ROOM = /\baz cardinals$/
const EVERY_ANGLE = /\b(?:every|all the) angles?\b/

/** 'highlights' = the title says it is a set of plays; 'play' = it names one;
 *  'talk' = it is about something else; 'unclear' = it says nothing either way. */
export type HighlightKind = 'highlights' | 'play' | 'talk' | 'unclear'

export function highlightKind(title: string): HighlightKind {
  const norm = normalize(title.replace(/#\w+/g, ' ').replace(/&/g, ' and ')).replace(PROMO, ' ').trim()
  if (TALK.test(norm)) return 'talk'
  if (!/\bhighlights\b/.test(norm) && (SOMEBODY_ON_SOMETHING.test(norm) || AFTER_SOMETHING.test(norm))) return 'talk'
  if (!EVERY_ANGLE.test(norm) && SAYS_SO.some((re) => re.test(norm))) return 'highlights'
  if (FILM_ROOM.test(norm)) return 'talk'
  // Tags count here: "Bo Nix #touchdown" names a play.
  return ONE_PLAY.test(norm) || namesAPlay(title.replace(/\bdownload (?:the|our)\b.*$/i, ' ')) ? 'play' : 'unclear'
}

export const isLiteralHighlight = (title: string): boolean => highlightKind(title) === 'highlights'
