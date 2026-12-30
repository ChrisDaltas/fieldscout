import { createHash } from 'node:crypto'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { unstable_cache } from 'next/cache'

import type { ScoringRulesDoc } from '@/lib/leagues/scoring/rules-doc'
import type { ScoringSystemKey } from '@/lib/players/core-stats-ops'
import { computePoolStandings, type PoolStandings, storedLines, systemRules } from '@/lib/players/core-stats-service'
import { computePlayerPool, type PlayerPool, type PoolScoring } from '@/lib/players/player-pool'
import { presetLines } from '@/lib/players/preset-scoring'
import type { Database } from '@/types/database'

/**
 * The finished stats, worked out once and shared (perf, 2026-12-23).
 *
 * Scoring the whole player pool takes over a second, and every stats table
 * and player card used to do it again. The answer depends only on public
 * tables (`players`, `player_stats`, `nfl_games`) and the scoring rules, so
 * one copy serves everybody.
 *
 * WHEN A COPY IS REPLACED: each is stored under the stats' own version — when
 * a player and a stat line last changed (`statsVersion`). New stats
 * are a new version, so the next reader gets them; between games nothing
 * changes and the copy keeps serving. So EVERY write to a column read here
 * must move the row's `updated_at` — a write that doesn't stays unseen until
 * the copy runs out (`KEEP_SECONDS`).
 *
 * ONE TABLE IS READ BUT NOT IN THE VERSION: the pool's projections count the
 * games left in `nfl_games`. The live poll writes a week's stat lines and then,
 * in the same run, marks the finished game final, so the copy made once those
 * writes settle (`WRITING_MS`) sees both. Only a game that turns final with no
 * stat line written is seen late: until the next stat or player write, at the
 * latest the daily roster sync, which stamps every player. Until then a player
 * of those teams with no line that week keeps one game too many; anyone with a
 * line is right already. The season's first final does more: it switches every
 * player from the preseason number to the in-season rule, so seen late, injured
 * players keep their full forecast until that next write. Both are short enough
 * not to pay for a third check on every request. An injury status is a `players` write, seen at once.
 *
 * WHAT MUST STAY TRUE: everything here is read with the public key and no
 * sign-in, never the viewer's client and never the service role, so a shared
 * copy cannot hold anything a signed-out visitor couldn't read. A league's
 * scoring rules are read by the route with the VIEWER's client after the
 * membership check, and are part of the key; league names, members and
 * rosters never come in. A failed read throws and is not stored.
 */
/**
 * On Vercel a copy past this age is GONE, not served while a new one is made
 * (measured 2026-12-23), so a short life would make visitors to a quiet site
 * wait for the whole calculation. The version is what keeps the stats right;
 * this only clears out old copies.
 */
const KEEP_SECONDS = 24 * 60 * 60

/**
 * A stats update lands in batches that all carry one time, so a copy made
 * between two batches would look like the finished one. A copy made this soon
 * after a change is kept under its own key, and made again once it settles.
 * Longer than the gap between live-game polls, so a game in progress makes one
 * copy per poll, not two.
 */
const WRITING_MS = 60_000

/** The stored copies outlive a deploy, so each deploy keeps its own: a scoring
 *  fix or a new season must not be answered from the old code's copy. */
const DEPLOY = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? 'local'

/** Reads what a signed-out visitor may: the public key, no cookies. */
export function publicClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('supabase env missing')
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

type LatestRow = { data: { updated_at: string | null }[] | null; error: { message: string } | null }

function versionFrom(table: string, { data, error }: LatestRow): string {
  if (error) throw new Error(`${table}: ${error.message}`)
  const latest = data?.[0]?.updated_at ?? null
  const writing = latest !== null && Date.now() - Date.parse(latest) < WRITING_MS
  return `${latest ?? 'never'}${writing ? '~writing' : ''}`
}

const NEWEST_FIRST = { ascending: false, nullsFirst: false } as const

async function tableVersion(supabase: SupabaseClient<Database>, table: 'players' | 'player_stats'): Promise<string> {
  return versionFrom(table, await supabase.from(table).select('updated_at').order('updated_at', NEWEST_FIRST).limit(1))
}

/**
 * Changes whenever a player or a stat line is written or added. Asked on every
 * read, so it must stay one index entry per table (migration 231): counting
 * the rows as well read the whole table, and took seconds after a quiet spell.
 * A DELETED row is therefore not seen until the copy runs out; the app never
 * deletes either (a stat that is taken back is cleared in place).
 */
export async function statsVersion(supabase: SupabaseClient<Database>): Promise<string> {
  const [players, stats] = await Promise.all([tableVersion(supabase, 'players'), tableVersion(supabase, 'player_stats')])
  return `${players}|${stats}`
}

/** The work under way in this server, by key: people who arrive while a new
 *  copy is being made wait for that one instead of each starting their own. */
const inFlight = new Map<string, Promise<unknown>>()

type Compute<T> = (supabase: SupabaseClient<Database>) => Promise<T>

async function shared<T>(key: string[], compute: Compute<T>): Promise<T> {
  const supabase = publicClient()
  return sharedAt(supabase, key, await statsVersion(supabase), compute)
}

async function sharedAt<T>(supabase: SupabaseClient<Database>, key: string[], version: string, compute: Compute<T>): Promise<T> {
  const parts = [...key, version, DEPLOY]
  const id = JSON.stringify(parts)
  const running = inFlight.get(id) as Promise<T> | undefined
  if (running) return running
  const run = unstable_cache(() => compute(supabase), parts, { revalidate: KEEP_SECONDS })()
  inFlight.set(id, run)
  try {
    return await run
  } finally {
    inFlight.delete(id)
  }
}

/** The stats tables' whole pool in one scoring. */
export function sharedPlayerPool(scoring: PoolScoring): Promise<PlayerPool> {
  return shared(['player-pool', scoring], (supabase) => computePlayerPool(supabase, scoring))
}

/** Every player's total, average and ranks under a preset scoring. */
export function sharedPresetStandings(system: ScoringSystemKey, season: number, week: number | null): Promise<PoolStandings> {
  return shared(['player-core-stats-pool', system, String(season), String(week)], (supabase) =>
    computePoolStandings(supabase, systemRules(system), new Map(), season, week, presetLines),
  )
}

/**
 * When one season's lines last changed. No index answers that in one entry, so
 * it is worked out once per change of the whole table: a write to any season
 * moves the table's own version too.
 */
async function seasonVersion(supabase: SupabaseClient<Database>, season: number): Promise<string> {
  const table = await tableVersion(supabase, 'player_stats')
  return sharedAt(supabase, ['stats-season-version', String(season)], table, async (db) =>
    versionFrom(
      'player_stats',
      await db.from('player_stats').select('updated_at').eq('season', season).order('updated_at', NEWEST_FIRST).limit(1),
    ),
  )
}

/**
 * A finished season's standings under a preset. Kept by that season's own last
 * change, so this week's games never throw it away. A player whose position
 * changes is therefore ranked at the old one until the copy runs out.
 */
export async function sharedPastSeasonStandings(system: ScoringSystemKey, season: number): Promise<PoolStandings> {
  const supabase = publicClient()
  return sharedAt(supabase, ['player-past-season-pool', system, String(season)], await seasonVersion(supabase, season), (db) =>
    computePoolStandings(db, systemRules(system), new Map(), season, null, presetLines, { pastSeason: true }),
  )
}

/**
 * The same under a league's own rules: the current ones, plus each opened
 * week's stored rules. The key is the rules themselves, so two leagues that
 * score alike share a copy and a scoring change makes a new one.
 */
export function sharedLeagueStandings(
  rules: ScoringRulesDoc,
  pastWeekRules: ReadonlyMap<number, ScoringRulesDoc>,
  season: number,
  week: number | null,
): Promise<PoolStandings> {
  const past = [...pastWeekRules].sort(([a], [b]) => a - b)
  const digest = createHash('sha256').update(JSON.stringify([rules, past])).digest('hex')
  return shared(['player-core-stats-league', digest, String(season), String(week)], (supabase) =>
    computePoolStandings(supabase, rules, pastWeekRules, season, week, storedLines),
  )
}
