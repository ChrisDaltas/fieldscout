import { describe, expect, it } from 'vitest'

import { DEFAULT_REPLACEMENT } from '@/lib/scoring/vorp'

import {
  computeValues,
  evaluateTrade,
  isEven,
  pointsFor,
  replacementRanks,
  type TradePlayer,
  type TradePosition,
} from './values'

function player(id: string, position: TradePosition, std: number, catches = 0): TradePlayer {
  return {
    id,
    full_name: id,
    search_name: id,
    position,
    team: null,
    headshot_url: null,
    status: null,
    points: { std, half: std + catches * 0.5, ppr: std + catches },
  }
}

describe('pointsFor', () => {
  it('reads the stored presets and makes .25 PPR the no-PPR/half midpoint', () => {
    const p = player('a', 'WR', 200, 100).points
    expect(pointsFor(p, 0)).toBe(200)
    expect(pointsFor(p, 0.25)).toBe(225)
    expect(pointsFor(p, 0.5)).toBe(250)
    expect(pointsFor(p, 1)).toBe(300)
  })
})

describe('replacementRanks', () => {
  it('matches the VORP engine default for 12 teams', () => {
    const r = replacementRanks(12)
    expect(r.QB).toBe(DEFAULT_REPLACEMENT.QB)
    expect(r.RB).toBe(DEFAULT_REPLACEMENT.RB)
    expect(r.WR).toBe(DEFAULT_REPLACEMENT.WR)
    expect(r.TE).toBe(DEFAULT_REPLACEMENT.TE)
  })

  it('goes deeper as the league grows', () => {
    expect(replacementRanks(8).RB).toBe(21)
    expect(replacementRanks(16).RB).toBe(41)
    expect(replacementRanks(16).QB).toBe(17)
  })
})

describe('computeValues', () => {
  // 10 QBs scoring 300, 290, … 210: in an 8-team league the 9th (220) is waiver level.
  const qbs = Array.from({ length: 10 }, (_, i) => player(`qb${i + 1}`, 'QB', 300 - i * 10))

  it('values a player as points over the waiver-level player at his position', () => {
    const v = computeValues(qbs, { ppr: 0.5, teams: 8 })
    expect(v.get('qb1')!.overWaiver).toBe(80)
    expect(v.get('qb1')!.value).toBe(80)
  })

  it('floors below-waiver players at zero', () => {
    const v = computeValues(qbs, { ppr: 0.5, teams: 8 })
    expect(v.get('qb10')!.overWaiver).toBe(-10)
    expect(v.get('qb10')!.value).toBe(0)
  })

  it('uses 0 as waiver level when the pool is shallower than the league', () => {
    const v = computeValues(qbs, { ppr: 0.5, teams: 16 })
    expect(v.get('qb1')!.value).toBe(300)
  })

  it('re-prices catches with the PPR setting', () => {
    const pool = [player('catcher', 'WR', 100, 100), player('waiver', 'WR', 50, 0)]
    // 2 teams → WR replacement rank 6, so waiver level is 0 here; compare raw.
    expect(computeValues(pool, { ppr: 0, teams: 2 }).get('catcher')!.value).toBe(100)
    expect(computeValues(pool, { ppr: 1, teams: 2 }).get('catcher')!.value).toBe(200)
  })
})

describe('evaluateTrade', () => {
  const values = new Map([
    ['star', { points: 0, overWaiver: 100, value: 100 }],
    ['mid', { points: 0, overWaiver: 60, value: 60 }],
    ['depth', { points: 0, overWaiver: 30, value: 30 }],
  ])

  it('scores a two-team trade from both sides', () => {
    const r = evaluateTrade(
      2,
      [
        { playerId: 'star', from: 0, to: 1 },
        { playerId: 'mid', from: 1, to: 0 },
        { playerId: 'depth', from: 1, to: 0 },
      ],
      values,
    )
    expect(r[0]).toEqual({ gave: 100, got: 90, net: -10 })
    expect(r[1]).toEqual({ gave: 90, got: 100, net: 10 })
  })

  it('gives every team in a three-team trade its own result', () => {
    const r = evaluateTrade(
      3,
      [
        { playerId: 'star', from: 0, to: 1 },
        { playerId: 'mid', from: 1, to: 2 },
        { playerId: 'depth', from: 2, to: 0 },
      ],
      values,
    )
    expect(r.map((t) => t.net)).toEqual([-70, 40, 30])
    // Nets always sum to zero: every point one team gets, another gave.
    expect(r.reduce((s, t) => s + t.net, 0)).toBe(0)
  })
})

describe('isEven', () => {
  it('calls a trade even within 5% of the bigger side, at any scale', () => {
    expect(isEven({ gave: 22, got: 21, net: -1 })).toBe(true)
    expect(isEven({ gave: 300, got: 290, net: -10 })).toBe(true)
    expect(isEven({ gave: 300, got: 270, net: -30 })).toBe(false)
    expect(isEven({ gave: 22, got: 10, net: -12 })).toBe(false)
  })
})
