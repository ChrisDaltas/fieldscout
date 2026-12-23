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
 * tables (`players`, `player_stats`) and the scoring rules, so one copy serves
 * everybody.
 *
 * WHEN A COPY IS REPLACED: each is stored under the stats' own version — when
 * a player and a stat line last changed (`statsVersion`). New stats
 * are a new version, so the next reader gets them; between games nothing
 * changes and the copy keeps serving. So EVERY write to a column read here
 * must move the row's `updated_at` — a write that doesn't stays unseen until
 * the copy runs out (`KEEP_SECONDS`).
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

function publicClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('supabase env missing')
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function tableVersion(supabase: SupabaseClient<Database>, table: 'players' | 'player_stats'): Promise<string> {
  const { data, error } = await supabase
    .from(table)
    .select('updated_at')
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(1)
  if (error) throw new Error(`${table}: ${error.message}`)
  const latest = data?.[0]?.updated_at ?? null
  const writing = latest !== null && Date.now() - Date.parse(latest) < WRITING_MS
  return `${latest ?? 'never'}${writing ? '~writing' : ''}`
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

async function shared<T>(key: string[], compute: (supabase: SupabaseClient<Database>) => Promise<T>): Promise<T> {
  const supabase = publicClient()
  const parts = [...key, await statsVersion(supabase), DEPLOY]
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
