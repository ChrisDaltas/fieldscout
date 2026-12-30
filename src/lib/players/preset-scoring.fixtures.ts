/**
 * Test fixtures for the preset scorer (K0): real Sleeper lines, the row shape
 * ingest stores for them, and a small Supabase stand-in that returns only the
 * columns a read selected, so a wrong SELECT fails the way it would for real.
 * Imported by tests only.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import type { SupabaseClient } from '@supabase/supabase-js'

import type { StatLineRow } from '@/lib/leagues/scoring/score-week-worker'
import { mapToCanonicalKeys, readZeroOmittedYardsAllowed } from '@/lib/leagues/stats/sleeper-stats-provider'
import { NULL_IS_PENDING_COLUMNS, STAT_COLUMN_SURFACE } from '@/lib/sync/ingest-week'
import { toStatColumns } from '@/lib/sync/live-stats'

/** What ingest stores for a raw Sleeper line: the adapter's own mapping, then
 *  every surface column filled with its default (`ingest-week.ts`). */
export function storedLine(raw: Record<string, number>): StatLineRow {
  const columns = toStatColumns(readZeroOmittedYardsAllowed(raw, mapToCanonicalKeys(raw, { feed: 'actuals' })))
  const row: StatLineRow = { player_id: 'x', updated_at: 'x', advanced: null }
  for (const column of STAT_COLUMN_SURFACE) row[column] = columns[column] ?? (NULL_IS_PENDING_COLUMNS.has(column) ? null : 0)
  return row
}

export type StoredGame = Record<string, unknown> & { player_id: string; season: number; week: number; source: string | null }

/** A stored `player_stats` row for one game. */
export function storedGame(playerId: string, season: number, week: number, raw: Record<string, number>, over: Record<string, unknown> = {}): StoredGame {
  return { ...storedLine(raw), id: `${playerId}-${season}-${week}`, player_id: playerId, season, week, source: 'sleeper+nflverse', is_live: false, ...over }
}

type RecordedRow = { player_id: string; stats: Record<string, number> }

const LEAGUE_PLAYS = JSON.parse(
  readFileSync(fileURLToPath(new URL('../leagues/stats/fixtures/sleeper-league-plays.json', import.meta.url)), 'utf8'),
) as { actuals: Record<string, RecordedRow>; projections: Record<string, RecordedRow> }

/** One recorded actuals row, by its key in `sleeper-league-plays.json`. */
export function recordedActual(key: string): RecordedRow {
  const row = LEAGUE_PLAYS.actuals[key]
  if (!row) throw new Error(`sleeper-league-plays.json has no actuals row "${key}"`)
  return row
}

/** One recorded weekly projections row, by its key in `sleeper-league-plays.json`. */
export function recordedProjection(key: string): RecordedRow {
  const row = LEAGUE_PLAYS.projections[key]
  if (!row) throw new Error(`sleeper-league-plays.json has no projections row "${key}"`)
  return row
}

// Real Sleeper lines, every field Sleeper sent (F870). Add new lines here: a
// trimmed line can't see a wrong map.
export const BASS_2026_WK1 = recordedActual('bass_2026_wk1').stats
export const BOSWELL_2026_WK8 = recordedActual('boswell_2026_wk8').stats
export const BOSWELL_2025_WK1 = recordedActual('boswell_2025_wk1').stats
export const AUBREY_2025_WK15 = recordedActual('aubrey_2025_wk15').stats
export const ARI_2026_WK1 = recordedActual('ari_2026_wk1').stats
export const MIN_2026_WK3 = recordedActual('min_2026_wk3').stats
export const CHI_2026_WK6 = recordedActual('chi_2026_wk6').stats
export const MARKS_2025_WK15 = recordedActual('marks_2025_wk15').stats

// K0's older real lines, trimmed to the scoring fields. Nothing new goes here.
export const RYLAND_2026_WK6 = { fga: 6, fgm: 6, fgm_20_29: 2, fgm_30_39: 3, fgm_40_49: 1 }
export const MYERS_2025_WK18 = { fga: 4, fgm: 2, fgm_30_39: 1, fgm_40_49: 1, fgmiss: 2, fgmiss_20_29: 1, fgmiss_40_49: 1, xpa: 1, xpm: 1 }
export const MCMANUS_2025_WK2 = { fga: 3, fgm: 2, fgm_20_29: 1, fgm_50_59: 1, fgm_50p: 1, fgmiss: 1, fgmiss_40_49: 1, xpa: 3, xpm: 3 }
export const SEA_2026_WK1 = { int: 3, pts_allow: 10, sack: 3, yds_allow: 277 }
export const TB_2026_WK8 = { int: 4, pts_allow_0: 1, yds_allow: 224 }
export const KC_2025_WK7 = { fum_rec: 1, pts_allow_0: 1, sack: 1, yds_allow: 95, yds_allow_0_100: 1 }
export const BUF_2025_WK2 = { fum_rec: 1, pts_allow: 10, sack: 4, yds_allow: 154 }
export const PHI_2026_WK8 = { fum_rec: 1, pts_allow: 27, sack: 2, yds_allow: 339 }
export const DAL_2026_WK5 = { pts_allow: 24, sack: 1, yds_allow: 419 }
export const DAL_2026_WK6 = { int: 1, pts_allow: 23, sack: 3, yds_allow: 318 }
export const PIT_2025_WK1 = { def_st_fum_rec: 1, pts_allow: 32, sack: 1, yds_allow: 394 }
export const PRESCOTT_2025_WK1 = { pass_yd: 188, rush_yd: 3 }
export const JEANTY_2025_WK2 = { rec: 3, rec_yd: 1, rush_yd: 43 }

/** A live kickoff row: Sleeper omits points allowed and the game has no yards
 *  yet, so it stores 0 and NULL. It must never read as a +5 shutout. */
export const KICKOFF_DST = { sack: 0 }

/** Cowboys 2026: weeks 5 and 6 final (−2, +5), week 7 a live kickoff row. */
export function cowboysThroughKickoff(playerId = 'DAL'): StoredGame[] {
  return [
    storedGame(playerId, 2026, 5, DAL_2026_WK5),
    storedGame(playerId, 2026, 6, DAL_2026_WK6),
    storedGame(playerId, 2026, 7, KICKOFF_DST, { is_live: true }),
  ]
}

/**
 * One team's 2026 schedule as `nfl_games` holds it: 17 games over weeks 1 to
 * 18 with one bye. The `final` weeks are over; the rest are still to finish.
 */
export function teamSchedule(team: string, { final, bye = 10 }: { final: readonly number[]; bye?: number }): Record<string, unknown>[] {
  if (final.includes(bye)) throw new Error(`teamSchedule: ${team} can't have played its bye, week ${bye}`)
  return weeksThrough(18)
    .filter((week) => week !== bye)
    .map((week) => ({
      id: `2026-${week}-${team}`,
      season: 2026,
      week,
      home_team: week % 2 ? team : `${team}-opponent`,
      away_team: week % 2 ? `${team}-opponent` : team,
      status: final.includes(week) ? 'final' : 'scheduled',
    }))
}

/** Weeks 1 to `last`, without the bye when one is given. */
export function weeksThrough(last: number, bye?: number): number[] {
  return Array.from({ length: last }, (_, i) => i + 1).filter((week) => week !== bye)
}

type Row = Record<string, unknown>

/** A stand-in for the Supabase client's read chain. A read gets back only the
 *  columns it selected. */
export function fakeSupabase(tables: Record<string, readonly Row[]>): SupabaseClient {
  return {
    rpc: async (name: string) => ({ data: name === 'is_league_member' ? true : null, error: null }),
    from(table: string) {
      let rows: readonly Row[] = tables[table] ?? []
      let columns: string[] | null = null
      const sorts: { column: string; sign: 1 | -1 }[] = []
      let max = Infinity
      const inOrder = () =>
        [...rows].sort((a, b) => {
          for (const { column, sign } of sorts) {
            const [x, y] = [a[column] ?? null, b[column] ?? null]
            if (x === y) continue
            // Nulls last both ways, as every read here asks.
            if (x === null) return 1
            if (y === null) return -1
            return x < y ? -sign : sign
          }
          return 0
        })
      const project = () =>
        inOrder().slice(0, max).map((row) => (columns ? Object.fromEntries(columns.filter((c) => c in row).map((c) => [c, row[c]])) : row))
      const query = {
        select(selected: string) {
          columns = selected === '*' ? null : selected.split(',').map((c) => c.trim())
          return query
        },
        eq(column: string, value: unknown) {
          rows = rows.filter((row) => row[column] === value)
          return query
        },
        neq(column: string, value: unknown) {
          rows = rows.filter((row) => row[column] !== value)
          return query
        },
        in(column: string, values: readonly unknown[]) {
          rows = rows.filter((row) => values.includes(row[column]))
          return query
        },
        not(column: string) {
          rows = rows.filter((row) => row[column] !== null && row[column] !== undefined)
          return query
        },
        is(column: string, value: null) {
          rows = rows.filter((row) => (row[column] ?? null) === value)
          return query
        },
        gte(column: string, value: number) {
          rows = rows.filter((row) => Number(row[column]) >= value)
          return query
        },
        lte(column: string, value: number) {
          rows = rows.filter((row) => row[column] !== null && row[column] !== undefined && Number(row[column]) <= value)
          return query
        },
        or(filters: string) {
          const tests = filters.split(',').map((filter) => {
            const [column, op, value] = filter.split('.') as [string, string, string]
            return (row: Row) => {
              const cell = row[column] ?? null
              if (op === 'is' && value === 'null') return cell === null
              if (op === 'neq') return cell !== null && String(cell) !== value
              if (op === 'lte') return cell !== null && Number(cell) <= Number(value)
              throw new Error(`fakeSupabase: or() can't read "${filter}"`)
            }
          })
          rows = rows.filter((row) => tests.some((test) => test(row)))
          return query
        },
        order(column: string, opts: { ascending?: boolean } = {}) {
          sorts.push({ column, sign: opts.ascending === false ? -1 : 1 })
          return query
        },
        range: () => query,
        limit(count: number) {
          max = count
          return query
        },
        maybeSingle: async () => ({ data: project()[0] ?? null, error: null }),
        then<T>(resolve: (value: { data: Row[]; error: null; count: number }) => T) {
          return Promise.resolve({ data: project(), error: null, count: rows.length }).then(resolve)
        },
      }
      return query
    },
  } as unknown as SupabaseClient
}

/** The same client with every read of one table failing. */
export function failingTable(client: SupabaseClient, table: string): SupabaseClient {
  const failed = Promise.resolve({ data: null, error: { message: 'down' }, count: null })
  const chain: object = new Proxy({}, { get: (_, key) => (key === 'then' ? failed.then.bind(failed) : () => chain) })
  return { ...client, from: (name: string) => (name === table ? chain : client.from(name)) } as unknown as SupabaseClient
}
