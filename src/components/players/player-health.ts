/**
 * What a player's health status says, and its colour (Chris, 2026-12-29:
 * "IR should be Red, Questionable should be Orange, Probable or better
 * Green"). The one place that decides it: every table, card and pop-up asks
 * here, so a status can't be orange on one screen and black on the next.
 *
 *   out    red     he isn't playing: Out, IR, PUP, NFI, Suspended
 *   watch  orange  he might not: Questionable, Doubtful
 *   good   green   he should be: Probable, Active
 *   quiet  grey    not a health status (Inactive, NA…), in the feed's words
 */
export type HealthTone = 'out' | 'watch' | 'good' | 'quiet'

export interface PlayerHealth {
  /** The whole word: "Questionable". */
  label: string
  /** For a tight row: "Q". */
  short: string
  tone: HealthTone
}

const HEALTH: Record<string, PlayerHealth> = {
  active: { label: 'Active', short: 'Active', tone: 'good' },
  probable: { label: 'Probable', short: 'P', tone: 'good' },
  questionable: { label: 'Questionable', short: 'Q', tone: 'watch' },
  doubtful: { label: 'Doubtful', short: 'D', tone: 'watch' },
  out: { label: 'Out', short: 'Out', tone: 'out' },
  ir: { label: 'IR', short: 'IR', tone: 'out' },
  pup: { label: 'PUP', short: 'PUP', tone: 'out' },
  nfi: { label: 'NFI', short: 'NFI', tone: 'out' },
  sus: { label: 'Suspended', short: 'SUS', tone: 'out' },
  suspended: { label: 'Suspended', short: 'SUS', tone: 'out' },
}

/** Null only when the feed says nothing at all. */
export function healthOf(status: string | null | undefined): PlayerHealth | null {
  const s = status?.trim()
  if (!s) return null
  const key = s.toLowerCase()
  if (HEALTH[key]) return HEALTH[key]
  // "injured", "Injured Reserve".
  if (key.includes('injur')) return HEALTH.ir
  return { label: s, short: s, tone: 'quiet' }
}
