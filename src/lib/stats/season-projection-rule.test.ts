import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * One season projection: the formula lives in `season-projection.ts` and
 * nowhere else. It used to be written out in four places, all of which gave a
 * player back the games he had missed.
 *
 * A source pin in the style of `one-scorer-rule.test.ts`: comments stripped,
 * tests skipped, exact lists.
 */

const ROOT = process.cwd()
const HOME = 'src/lib/stats/season-projection.ts'

/** The full-season game count: the old formula's other half. */
const SEASON_GAMES = /\bASSUMED_TOTAL_GAMES\b/g
/** `17 - games`, `17 - (p.games ?? 0)`. */
const SEVENTEEN_MINUS = /(?<![\w.-])17\s*-\s*\(*\s*[A-Za-z_$]/g
/** `(pts / games) * left`, `(pts / season.games) * x`: a per-game rate carried on. */
const PACE_TIMES = /\/\s*[\w$.]*games\w*\s*\)\s*\*(?!\s*10)/gi
/** `perGame * left`, `left * perGame`. */
const PER_GAME_TIMES = /\bper_?game\b\s*\*|\*\s*per_?game\b/gi

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) return entry === 'node_modules' ? [] : sourceFiles(full)
    return /\.(tsx?|mjs|cjs|js)$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [full] : []
  })
}

const stripComments = (source: string) => source.replace(/\/\*[\s*!][\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

const files = ['src', 'scripts'].flatMap((root) => sourceFiles(path.join(ROOT, root))).map((file) => ({
  path: path.relative(ROOT, file).split(path.sep).join('/'),
  source: stripComments(readFileSync(file, 'utf8')),
}))
const filesWith = (pattern: RegExp) => files.filter((file) => file.source.match(pattern)).map((file) => file.path).sort()

describe('one season projection', () => {
  it('walks the real tree', () => {
    expect(files.length).toBeGreaterThan(1000)
    expect(files.some((file) => file.path === HOME)).toBe(true)
  })

  it('the full-season game count is used only by the rule', () => {
    expect(filesWith(SEASON_GAMES)).toEqual([HOME, 'src/lib/stats/seasons.ts'])
  })

  it('nothing else paces a season', () => {
    expect(filesWith(SEVENTEEN_MINUS)).toEqual([])
    expect(filesWith(PACE_TIMES)).toEqual([HOME])
    expect(filesWith(PER_GAME_TIMES)).toEqual([])
  })

  it('all four places that show it use the rule', () => {
    expect(filesWith(/\bprojectedSeasonPoints\b/g)).toEqual([
      'src/components/mobile/lists/lists-stats.ts',
      'src/lib/players/player-pool.ts',
      'src/lib/players/player-stats-service.ts',
      'src/lib/stats/aggregate-fantasy.ts',
      HOME,
    ])
  })

  it.each([
    'round1(pts + (pts / season.games) * Math.max(0, x))',
    'livePts + perGame * Math.max(0, left)',
    'points + (points / liveGames) * remainingGames',
    'Math.max(0, 17 - games)',
  ])('catches the old formula: %s', (text) => {
    expect([SEVENTEEN_MINUS, PACE_TIMES, PER_GAME_TIMES].some((pattern) => text.match(pattern))).toBe(true)
  })

  it.each(['Math.round((pts / games) * 10) / 10', "'2026-10-17 - Chris'", '(points / games).toFixed(1)'])('leaves an average or a date alone: %s', (text) => {
    expect([SEVENTEEN_MINUS, PACE_TIMES, PER_GAME_TIMES].some((pattern) => text.match(pattern))).toBe(false)
  })
})

describe('the rule stays light in the browser', () => {
  it.each([HOME, 'src/lib/stats/season-schedule.ts'])('%s loads no scoring engine and nothing server-only', (file) => {
    const source = files.find((f) => f.path === file)?.source ?? ''
    const loaded = [...source.matchAll(/^import\s+(?!type\b)[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1])
    expect(loaded.length).toBeGreaterThan(0)
    expect(loaded.filter((name) => !['@/lib/stats/seasons', '@/lib/supabase/page-all'].includes(name ?? ''))).toEqual([])
  })
})
