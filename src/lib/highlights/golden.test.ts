import { describe, expect, it } from 'vitest'

import goldenJson from './__fixtures__/golden-titles.json'
import seasonJson from './__fixtures__/season-2026.json'
import { type MatchGame, readVideo } from './match'
import { buildNameBook } from './match-names'
import type { HighlightType } from './types'

/**
 * Real titles, labelled by hand: 266 from the 33 channels' feeds (2026-12-22),
 * then NFL Network's last 200 Shorts and 470 Shorts picked at random from 30
 * team channels (2026-12-23). `featured` is the player a fan would say the
 * clip is about: the scorer, not the passer; null for a defender, for two
 * players sharing it, or when the title does not say. On the Shorts a surname
 * or nickname counts, whether or not the matcher knows it.
 * season-2026.json is the real player table, schedule and who played when.
 */
interface Golden {
  id: string
  source: string
  title: string
  seconds: number | null
  short?: boolean
  published: string | null
  type: HighlightType | null
  week?: number | null
  featured?: string | null
}

const golden = goldenJson as Golden[]
const players = (seasonJson.players as unknown as Array<[string, string, Array<[number, number, string]>]>).map(([full_name, team, runs]) => ({
  id: `${team}:${full_name}`,
  full_name,
  team,
  runs,
}))
const lines = players.flatMap((p) =>
  p.runs.flatMap(([from, to, team]) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ playerId: p.id, season: 2026, week: from + i, team })),
  ),
)
const book = buildNameBook(players, lines)
const games = (seasonJson.games as unknown as Array<[string, number, string, string, string]>).map(
  ([id, week, away_team, home_team, kickoff_at]): MatchGame => ({ id, season: 2026, week, away_team, home_team, kickoff_at }),
)
const nameOf = new Map(players.map((p) => [p.id, p.full_name]))

const results = golden.map((g) => {
  const read = readVideo(
    {
      title: g.title,
      sourceTeam: g.source === 'NFL' || g.source === 'NETWORK' ? null : g.source,
      network: g.source === 'NETWORK',
      durationSeconds: g.seconds,
      publishedAt: g.published ?? '2026-12-01T12:00:00Z',
    },
    book,
    games,
  )
  const featured = read?.players.find((p) => p.role === 'featured')
  return { g, read, type: read?.type ?? null, featured: featured ? nameOf.get(featured.playerId)! : null }
})
const groups = {
  'channel videos': results.filter((r) => !r.g.short),
  'NFL Network Shorts': results.filter((r) => r.g.source === 'NETWORK'),
  'team Shorts': results.filter((r) => r.g.short && r.g.source !== 'NETWORK'),
}

function score(got: boolean[], want: boolean[]) {
  const hit = got.filter((x, i) => x && want[i]).length
  return { precision: hit / got.filter(Boolean).length, recall: hit / want.filter(Boolean).length }
}
const pct = (n: number) => `${(n * 100).toFixed(1)}%`

describe('golden titles', () => {
  it('covers the NFL channel and at least 20 teams, once each', () => {
    expect(golden.length).toBeGreaterThanOrEqual(150)
    expect(new Set(golden.map((g) => g.id)).size).toBe(golden.length)
    expect(new Set(golden.map((g) => g.source)).size).toBeGreaterThanOrEqual(21)
  })

  it.each([
    ['channel videos', { keep: [0.95, 0.9], featured: [0.97, 0.9] }],
    ['NFL Network Shorts', { keep: [0.9, 0.75], featured: [0.97, 0.75] }],
    ['team Shorts', { keep: [0.95, 0.85], featured: [0.97, 0.75] }],
  ] as const)('%s: precision and recall', (name, want) => {
    const group = groups[name]
    const keep = score(group.map((r) => r.type !== null), group.map((r) => r.g.type !== null))
    // Right means the same player, not just any player.
    const picked = group.filter((r) => r.featured !== null)
    const wanted = group.filter((r) => r.g.featured)
    const correct = picked.filter((r) => r.featured === r.g.featured).length
    const featured = { precision: correct / picked.length, recall: correct / wanted.length }
    const misses = group
      .filter((r) => r.type !== r.g.type || r.featured !== (r.g.featured ?? null))
      .map((r) => `  [${r.g.source}] ${r.g.title}\n    want ${r.g.type} / ${r.g.featured ?? '-'}; got ${r.type} / ${r.featured ?? '-'}`)
    console.log(
      `${name}: ${group.length} titles, ${wanted.length} with a featured player\n` +
        `highlight or not: precision ${pct(keep.precision)}, recall ${pct(keep.recall)}\n` +
        `featured player: precision ${pct(featured.precision)}, recall ${pct(featured.recall)}\n` +
        `misses (${misses.length}):\n${misses.join('\n')}`,
    )
    expect(keep.precision).toBeGreaterThanOrEqual(want.keep[0])
    expect(keep.recall).toBeGreaterThanOrEqual(want.keep[1])
    expect(featured.precision).toBeGreaterThanOrEqual(want.featured[0])
    expect(featured.recall).toBeGreaterThanOrEqual(want.featured[1])
  })

  it('gives a kept title its right type', () => {
    expect(results.filter((r) => r.type === r.g.type).length / results.length).toBeGreaterThanOrEqual(0.9)
  })

  it('never keeps a press conference, podcast, show, preview or mic’d-up video', () => {
    const talk = /press conf|podcast|mic.?d|preview|pregame|weekly|daily|report|drive \(|\bon\b.*\|/i
    const kept = results.filter((r) => r.g.type === null && talk.test(r.g.title) && r.type !== null)
    expect(kept.map((r) => r.g.title)).toEqual([])
  })

  it('reads the week a kept title states, and no other', () => {
    const wrong = groups['channel videos'].filter((r) => r.g.week && r.read && r.read.week !== r.g.week)
    expect(wrong.map((r) => `${r.g.title} → ${r.read?.week}`)).toEqual([])
  })
})
