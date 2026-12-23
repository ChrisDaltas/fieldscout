import { NFL_TEAMS } from '@/lib/nfl-teams'
import { mentionsTeam, normalize } from '@/lib/news/match'

/** Short names YouTube titles use that are not in NFL_TEAMS. */
const NICKNAMES: Record<string, string> = {
  bucs: 'TB',
  niners: 'SF',
  jags: 'JAX',
  pats: 'NE',
  vikes: 'MIN',
}

/** Hashtag spellings that differ from ours: "#NYJvsAZ". */
const HASHTAG_ABBRS: Record<string, string> = { AZ: 'ARI', WSH: 'WAS', LA: 'LAR', JAC: 'JAX' }

/** Lower-cases abbreviations that are also words, so an all-caps title
 *  ("NO WAY", "THAT WAS…") does not name the Saints or the Commanders. */
export function quietWordAbbreviations(title: string): string {
  return title.replace(/\b(?:NO|WAS|CAR|TEN|MIN|SEA|DEN|IND|NE)\b/g, (w) => w.toLowerCase())
}

/**
 * The title without what teams hang on it: the next game ("Next up: #CINatIND
 * Dec 26", "#INDvsTEN 12/20"), the TV credit ("📺: @NFLonCBS")
 * and Pro Bowl vote tags, whose name becomes a hashtag. An arrow between two names reads as "to".
 */
export function cleanTitle(title: string): string {
  const cut = title
    .replace(/(?:\b(?:next up|up next|next game)\b|🔜)[\s\S]*$/i, ' ')
    .replace(/#[A-Z]{2,3}(?:vs|at)[A-Z]{2,3}\s+\d{1,2}\/\d{1,2}(?!\d)/g, ' ')
    .replace(/#ProBowlVote\s+(\p{Lu}[\p{L}.'’-]+)\s+(\p{Lu}[\p{L}.'’-]+)/gu, (_, a: string, b: string) => ` #${`${a}${b}`.replace(/[^\p{L}]/gu, '')}`)
    .replace(/(?:📺|📲)\s*:?/gu, ' | ')
    .replace(/@\w+/g, ' ')
    .replace(/\b(?:stream )?on (?:fox|cbs|espn|abc|nbc|nfl ?\+|prime(?: video)?|nfl network)(?:\/paramount\+?)?(?![a-z])/gi, ' | ')
    .replace(/(^|[|:]\s*)(?:nfl on )?(?:fox|cbs|espn|abc|nbc|nfln|anf|nfl ?\+|prime(?: video)?)\+?(?=\s*(?:$|[|#]))/gi, '$1 ')
    .replace(/(?:➡|→|👉|➜)\uFE0F?/gu, ' to ')
    .replace(/\s+/g, ' ')
    .trim()
  // A title that was nothing else keeps its words.
  return cut || title
}

/** Removes whole phrases from normalized text. */
export function withoutPhrases(norm: string, phrases: readonly string[]): string {
  let out = ` ${norm} `
  for (const p of phrases) out = out.replaceAll(` ${p} `, ' / ')
  return out.trim()
}

/** Removes normalized names from a raw title, however they are cased or
 *  punctuated: "kc concepcion" takes out "K.C. CONCEPCION". */
function withoutNames(title: string, names: readonly string[]): string {
  let out = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  for (const name of names) {
    const words = name.split(' ').map((w) => [...w].join("[.'’]*"))
    out = out.replace(new RegExp(`(?<![A-Za-z0-9])${words.join('[^A-Za-z0-9]+')}(?![A-Za-z0-9])`, 'gi'), ' / ')
  }
  return out
}

/**
 * Teams a title names, as abbreviations. Player names (normalized) are taken
 * out first, so Dallas Goedert does not name the Cowboys nor KC Concepcion the
 * Chiefs. "New York" and "Los Angeles" alone name nobody.
 */
export function teamsNamed(title: string, playerNames: readonly string[] = []): string[] {
  const found = new Set<string>()
  for (const [, a, b] of title.matchAll(/#([A-Z]{2,3})(?:vs|at)([A-Z]{2,3})\b/g)) {
    for (const code of [a, b]) {
      const abbr = HASHTAG_ABBRS[code] ?? code
      if (NFL_TEAMS[abbr]) found.add(abbr)
    }
  }
  const raw = quietWordAbbreviations(withoutNames(title, playerNames))
  const norm = withoutPhrases(normalize(title), playerNames)
  for (const abbr of Object.keys(NFL_TEAMS)) if (mentionsTeam(raw, norm, abbr)) found.add(abbr)
  for (const word of norm.split(' ')) if (NICKNAMES[word]) found.add(NICKNAMES[word])
  return [...found]
}
