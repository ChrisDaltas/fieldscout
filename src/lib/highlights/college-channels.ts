import type { HighlightChannel } from './channels'

/**
 * The official college, conference and broadcaster channels a rookie's college
 * videos come from (tasks-highlights §3b), besides the NFL teams' own. Every id
 * was opened and checked on 2026-12-30. `npm run ingest:college` reads them,
 * once per draft class; the Tuesday run only re-checks what they gave.
 */

export interface CollegeChannel extends HighlightChannel {
  kind: 'college'
  /** Everything on it is football, so a title need not say so. */
  footballOnly: boolean
  /** The school whose own channel it is, as `players.college` spells it. */
  school: string | null
}

function channel(key: string, channelId: string, label: string, over: { footballOnly?: true; school?: string } = {}): CollegeChannel {
  return {
    key,
    kind: 'college',
    channelId,
    uploadsPlaylistId: `UU${channelId.slice(2)}`,
    team: null,
    label,
    footballOnly: over.footballOnly ?? false,
    school: over.school ?? null,
  }
}

export const COLLEGE_CHANNELS: readonly CollegeChannel[] = [
  channel('b1g-football', 'UCXnslB_TwYqScBRf4bPf3vA', 'Big Ten Football', { footballOnly: true }),
  channel('acc', 'UC0hy7TcR1gGD8nQBqrF2FaA', 'ACC Digital Network'),
  channel('big12', 'UCLnfOCTbfqMy_3ah8OmTHEQ', 'Big 12 Conference'),
  channel('sec', 'UC60q_WUDde_NK-ze3frvtiA', 'SEC'),
  channel('cbs-sports', 'UCja8sZ2T4ylIqjggA1Zuukg', 'CBS Sports'),
  channel('nbc-sports', 'UCqZQlzSHbVJrwrn5XvzrzcA', 'NBC Sports'),
  channel('nbc-sports-boston', 'UCdsoOlQl8E8p4sajQtY2UIw', 'NBC Sports Boston'),
  channel('sny', 'UCL_OEjsHTwsHK6WKWs7s7Uw', 'SNY'),
  channel('cfb-on-fox', 'UCpwix-O6ceqMgdxhqIynzFA', 'CFB on FOX', { footballOnly: true }),
  channel('br-cfb', 'UCVdYVhBbGiI4vzSJu4OouvA', 'B/R CFB', { footballOnly: true }),
  channel('bleacher-report', 'UC9-OpMMVoNP5o10_Iyq7Ndw', 'Bleacher Report'),
  channel('notre-dame', 'UCAMR05qSc5mfhVx20fDyAoQ', 'Notre Dame', { school: 'Notre Dame' }),
  channel('alabama', 'UCUQis-AjFEA1AgRbnTbuBqA', 'Alabama Crimson Tide', { school: 'Alabama' }),
  channel('usc', 'UCFnDxyL6N0et_oM0wjACqzw', 'USC Trojans', { school: 'USC' }),
  channel('texas-tech', 'UCeGcdO4Xell4mdc_RLIjEew', 'Texas Tech Red Raiders', { school: 'Texas Tech' }),
  channel('baylor', 'UCt1Z0nJWuI6KDozeflRvRWw', 'Baylor', { school: 'Baylor' }),
  channel('nebraska', 'UCMqWeJDl7yjblwPKVNo4XfA', 'Nebraska Huskers', { school: 'Nebraska' }),
  channel('washington-football', 'UCyTiy1J0SA5gnOLC0or_OIQ', 'Washington Football', { footballOnly: true, school: 'Washington' }),
  channel('smu', 'UC_vKL25z2ipN8Jhgu7pmqWw', 'SMU Mustangs', { school: 'SMU' }),
  channel('byu', 'UCreL2UlUK2cV2OXZ4SGstBQ', 'BYU Cougars', { school: 'BYU' }),
]
