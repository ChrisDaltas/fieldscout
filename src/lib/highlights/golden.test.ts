import { describe, expect, it } from 'vitest'

import { buildIndex } from '@/lib/news/match'

import goldenJson from './__fixtures__/golden-titles.json'
import { FIXTURE_PLAYERS } from './__fixtures__/players'
import { readVideo } from './match'
import type { HighlightType } from './types'

/**
 * Real titles from the 33 channels (public feeds, 2026-12-22), labelled by
 * hand. `featured` is null when the title is about a defender, or gives only
 * a surname or nickname: the matcher is not meant to guess those.
 */
interface Golden {
  id: string
  source: string
  title: string
  seconds: number | null
  published: string | null
  type: HighlightType | null
  week?: number | null
  featured?: string | null
}

const golden = goldenJson as Golden[]
const index = buildIndex(FIXTURE_PLAYERS)
const nameOf = new Map(FIXTURE_PLAYERS.map((p) => [p.id, p.full_name]))

const results = golden.map((g) => {
  const read = readVideo(
    {
      title: g.title,
      sourceTeam: g.source === 'NFL' ? null : g.source,
      durationSeconds: g.seconds,
      publishedAt: g.published ?? '2026-12-01T12:00:00Z',
    },
    index,
    [],
  )
  const featured = read?.players.find((p) => p.role === 'featured')
  return { g, read, type: read?.type ?? null, featured: featured ? nameOf.get(featured.playerId)! : null }
})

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

  it('meets the precision and recall targets', () => {
    const keep = score(results.map((r) => r.type !== null), results.map((r) => r.g.type !== null))
    const right = results.filter((r) => r.type === r.g.type).length / results.length
    // Right means the same player, not just any player.
    const picked = results.filter((r) => r.featured !== null)
    const wanted = results.filter((r) => r.g.featured)
    const correct = picked.filter((r) => r.featured === r.g.featured).length
    const featured = { precision: correct / picked.length, recall: correct / wanted.length }
    const misses = results
      .filter((r) => r.type !== r.g.type || r.featured !== (r.g.featured ?? null))
      .map((r) => `  [${r.g.source}] ${r.g.title}\n    want ${r.g.type} / ${r.g.featured ?? '-'}; got ${r.type} / ${r.featured ?? '-'}`)
    console.log(
      `${golden.length} titles, ${wanted.length} with a featured player\n` +
        `highlight or not: precision ${pct(keep.precision)}, recall ${pct(keep.recall)}\n` +
        `exact type: ${pct(right)}\n` +
        `featured player: precision ${pct(featured.precision)}, recall ${pct(featured.recall)}\n` +
        `misses (${misses.length}):\n${misses.join('\n')}`,
    )
    expect(featured.precision).toBeGreaterThanOrEqual(0.95)
    expect(featured.recall).toBeGreaterThanOrEqual(0.9)
    expect(keep.precision).toBeGreaterThanOrEqual(0.95)
    expect(keep.recall).toBeGreaterThanOrEqual(0.9)
    expect(right).toBeGreaterThanOrEqual(0.9)
  })

  it('never keeps a press conference, podcast, show, preview or mic’d-up video', () => {
    const talk = /press conf|podcast|mic.?d|preview|pregame|weekly|daily|report|drive \(|\bon\b.*\|/i
    const kept = results.filter((r) => r.g.type === null && talk.test(r.g.title) && r.type !== null)
    expect(kept.map((r) => r.g.title)).toEqual([])
  })

  it('reads the week a kept title states, and no other', () => {
    const wrong = results.filter((r) => r.g.type !== null && r.read && r.read.week !== r.g.week)
    expect(wrong.map((r) => `${r.g.title} → ${r.read?.week}`)).toEqual([])
  })
})
