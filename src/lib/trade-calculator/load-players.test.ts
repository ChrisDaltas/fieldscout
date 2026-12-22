import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { FANTASY_LAST_WEEK, remainingFantasyWeeks, sumWeeklyPoints } from './load-players'

describe('remainingFantasyWeeks', () => {
  it('runs from this week through the fantasy final', () => {
    expect(remainingFantasyWeeks(16)).toEqual([16, 17])
    expect(remainingFantasyWeeks(FANTASY_LAST_WEEK)).toEqual([17])
  })

  it('is empty in the offseason and after the fantasy final', () => {
    expect(remainingFantasyWeeks(0)).toEqual([])
    expect(remainingFantasyWeeks(18)).toEqual([])
  })
})

describe('sumWeeklyPoints', () => {
  it('adds each preset across weeks per player and skips rows without stats', () => {
    const totals = sumWeeklyPoints([
      [
        { player_id: 'a', stats: { pts_std: 10, pts_half_ppr: 12, pts_ppr: 14 } },
        { player_id: 'b', stats: null },
      ],
      [{ player_id: 'a', stats: { pts_std: 5, pts_half_ppr: 6, pts_ppr: 7 } }],
    ])
    expect(totals.get('a')).toEqual({ std: 15, half: 18, ppr: 21 })
    expect(totals.has('b')).toBe(false)
  })
})
