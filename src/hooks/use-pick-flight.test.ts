import { describe, expect, it } from 'vitest'

import { MAX_ANIMATED_PICKS, newlyLanded, scrollToReveal } from './use-pick-flight'

const pick = (n: number, player = `p${n}`) => ({ pick_number: n, player_id: player })
const known = (...picks: ReturnType<typeof pick>[]) =>
  new Set(picks.map((p) => `${p.pick_number}:${p.player_id}`))

describe('newlyLanded', () => {
  it('opening the room mid-draft animates nothing', () => {
    expect(newlyLanded(null, [pick(1), pick(2)])).toEqual([])
  })

  it('a pick that just landed is the only one that moves', () => {
    expect(newlyLanded(known(pick(1)), [pick(1), pick(2)])).toEqual([pick(2)])
    expect(newlyLanded(known(pick(1), pick(2)), [pick(1), pick(2)])).toEqual([])
  })

  it('an undone pick remade with another player moves again', () => {
    expect(newlyLanded(known(pick(1, 'a')), [pick(1, 'b')])).toEqual([pick(1, 'b')])
  })

  it('catching up after a dropped connection just shows the board', () => {
    const many = Array.from({ length: MAX_ANIMATED_PICKS + 1 }, (_, i) => pick(i + 1))
    expect(newlyLanded(new Set(), many)).toEqual([])
    expect(newlyLanded(new Set(), many.slice(1))).toHaveLength(MAX_ANIMATED_PICKS)
  })
})

describe('scrollToReveal', () => {
  const view = { top: 100, bottom: 300 }
  it('leaves a square you can already see where it is', () => {
    expect(scrollToReveal({ top: 150, bottom: 192 }, view)).toBe(0)
  })
  it('brings a square up from behind the open player list', () => {
    expect(scrollToReveal({ top: 400, bottom: 442 }, view)).toBe(154)
  })
  it('brings back a square scrolled off the top', () => {
    expect(scrollToReveal({ top: 40, bottom: 82 }, view)).toBe(-72)
  })
})
