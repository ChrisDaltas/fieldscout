/**
 * The YouTube channels Highlights reads: the NFL's own, NFL Network's and all
 * 32 teams'. Every id was opened and checked on 2026-12-22 (NFL Network's on
 * 2026-12-23; name, following, recent uploads, and the YouTube link on the team's own website where it has one).
 * Handles are not proof: @denverbroncos and @minnesotavikings are not the
 * teams' channels. Check the same way before changing an id.
 */

export interface HighlightChannel {
  /** Stable key for storage: 'nfl', 'nfl-network' or the lower-case team
   *  abbreviation. */
  key: string
  /** 'network': only its Shorts are read; the rest is studio talk. 'college':
   *  `college-channels.ts`; the weekly run never reads those. */
  kind: 'nfl' | 'network' | 'team' | 'college'
  channelId: string
  /** Every upload, newest first: the channel id with UC replaced by UU. */
  uploadsPlaylistId: string
  /** Team abbreviation (`src/lib/nfl-teams.ts`); null = nobody's. */
  team: string | null
  /** Shown as the clip's source. */
  label: string
}

function channel(key: string, channelId: string, team: string | null, label: string): HighlightChannel {
  return { key, kind: team ? 'team' : key === 'nfl' ? 'nfl' : 'network', channelId, uploadsPlaylistId: `UU${channelId.slice(2)}`, team, label }
}

export const HIGHLIGHT_CHANNELS: readonly HighlightChannel[] = [
  channel('nfl', 'UCDVYQ4Zhbm3S2dlz7P1GBDg', null, 'NFL'),
  channel('nfl-network', 'UC_1H9v258pXiyLDaW0R5exw', null, 'NFL Network'),
  channel('buf', 'UCcEvCxUe2Sm5W6MliEUv0vg', 'BUF', 'Buffalo Bills'),
  channel('mia', 'UCHUSfEzpSRkUUsRkk_aJwDw', 'MIA', 'Miami Dolphins'),
  channel('ne', 'UCMm_V8YjmnZRhToXIqDYDuw', 'NE', 'New England Patriots'),
  channel('nyj', 'UCROj9vBjc4ZW3AL4cd_BjHg', 'NYJ', 'New York Jets'),
  channel('bal', 'UCbpj2JAUMb8G_oQQFPeGrhg', 'BAL', 'Baltimore Ravens'),
  channel('cin', 'UCnQUpSnJ39KsjZKbT0CprHQ', 'CIN', 'Cincinnati Bengals'),
  channel('cle', 'UCQQQO7Kdo0cu9iEb19qOoYA', 'CLE', 'Cleveland Browns'),
  channel('pit', 'UChaRXjMDs4ppKfnTPE6Z89w', 'PIT', 'Pittsburgh Steelers'),
  channel('hou', 'UCa_FcpOBe8G6VAR18RYS-aA', 'HOU', 'Houston Texans'),
  channel('ind', 'UCyYn26HPC4HIedifGnNbjBw', 'IND', 'Indianapolis Colts'),
  channel('jax', 'UCsGacW6z0GedR-Wv45SBRZg', 'JAX', 'Jacksonville Jaguars'),
  channel('ten', 'UCHBsqVkFraWvtNd1w0Qx4_g', 'TEN', 'Tennessee Titans'),
  channel('den', 'UCDGdBexlDZA8T7hnweWWyow', 'DEN', 'Denver Broncos'),
  channel('kc', 'UC-hXefb6XBFSubWz6Ezf_lA', 'KC', 'Kansas City Chiefs'),
  channel('lv', 'UC1es5fp8FEK1L0EgHjCvmtQ', 'LV', 'Las Vegas Raiders'),
  channel('lac', 'UCUyz_gEY_N-KBU4zjt2s-uQ', 'LAC', 'Los Angeles Chargers'),
  channel('dal', 'UCC0BPKJxAyxjQoRTYbpW0FQ', 'DAL', 'Dallas Cowboys'),
  channel('nyg', 'UCk2FqoG8dN5EAz5WU3A0D7A', 'NYG', 'New York Giants'),
  channel('phi', 'UCaogx6OHpsGg0zuGRKsjbtQ', 'PHI', 'Philadelphia Eagles'),
  channel('was', 'UC2a0ENbCZqIO5C1fWXGXZXA', 'WAS', 'Washington Commanders'),
  channel('chi', 'UCP0Cdc6moLMyDJiO0s-yhbQ', 'CHI', 'Chicago Bears'),
  channel('det', 'UCv5J06V-ESk5_1uriG65f3w', 'DET', 'Detroit Lions'),
  channel('gb', 'UCJtI-l6La0zniodFtSHYrBg', 'GB', 'Green Bay Packers'),
  channel('min', 'UCcsw_KrB_wg5lQ5nXWR_LFA', 'MIN', 'Minnesota Vikings'),
  channel('atl', 'UCzjCfV3LHyarKbdb-2ScGZg', 'ATL', 'Atlanta Falcons'),
  channel('car', 'UC6vl4XAyO5mZLczhFC8MgpA', 'CAR', 'Carolina Panthers'),
  channel('no', 'UCwuddf1JrodMlc5fYpVlrQA', 'NO', 'New Orleans Saints'),
  channel('tb', 'UC0Wwu7r1ybaaR09ANhudTzA', 'TB', 'Tampa Bay Buccaneers'),
  channel('ari', 'UCzNfiKcvNjLHljohEkO83Rg', 'ARI', 'Arizona Cardinals'),
  channel('lar', 'UCyJ6yZdVUkBvt2vl4R03jcA', 'LAR', 'Los Angeles Rams'),
  channel('sf', 'UCeIOarQkwmGhimim9cDUTng', 'SF', 'San Francisco 49ers'),
  channel('sea', 'UCzkFCRiMcOBeef8xcaqipmw', 'SEA', 'Seattle Seahawks'),
]

/** Channels whose Shorts YouTube refuses to play inside other sites. On every
 *  other channel here they play (measured on fieldscout.gg, 2026-12-23:
 *  tasks-highlights §2). Longer videos are treated as refused everywhere. */
const SHORTS_REFUSED: ReadonlySet<string> = new Set(['nfl', 'sea', 'sf'])

/** NFL teams whose college videos play here. Measured on fieldscout.gg,
 *  2026-12-30 (tasks-highlights §3b): these ten played; LAC, MIN, NO, NYG and
 *  SEA were refused; the rest had none to try, so they count as refused. */
const COLLEGE_PLAYS_FROM: ReadonlySet<string> = new Set(['atl', 'chi', 'hou', 'ind', 'jax', 'lar', 'ne', 'nyj', 'tb', 'ten'])
const NFL_KEYS: ReadonlySet<string> = new Set(HIGHLIGHT_CHANNELS.map((c) => c.key))

/** Whether a clip plays inside FieldScout. A college video does from every
 *  college, conference and broadcaster channel (109 of 109 the same day). */
export function clipPlaysHere(sourceKey: string, isShort: boolean, college = false): boolean {
  if (college) return !NFL_KEYS.has(sourceKey) || COLLEGE_PLAYS_FROM.has(sourceKey)
  return isShort && !SHORTS_REFUSED.has(sourceKey)
}

/** The channel's Shorts-only playlist. The Data API does not say which
 *  videos are Shorts, and length alone does not either: the NFL posts
 *  ordinary videos under a minute long. */
export function shortsPlaylistId(channelId: string): string {
  return `UUSH${channelId.slice(2)}`
}

/** The channel's longer videos only, so a Short can never be among them. */
export function longVideosPlaylistId(channelId: string): string {
  return `UULF${channelId.slice(2)}`
}
