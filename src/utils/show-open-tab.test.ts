import { describe, expect, it } from 'vitest'

import { showOpenTab } from './show-open-tab'

const strip = (left: number, right: number, scrollLeft = 0) => {
  const box = (l: number, r: number) => ({ getBoundingClientRect: () => ({ left: l, right: r }) })
  return { ...box(0, 375), scrollLeft, querySelector: () => box(left, right) } as unknown as HTMLElement
}
const after = (el: HTMLElement) => {
  showOpenTab(el)
  return el.scrollLeft
}

describe('showOpenTab', () => {
  it('scrolls the strip to a tab past either edge, and leaves one in view alone', () => {
    expect(after(strip(400, 470))).toBe(119)
    expect(after(strip(-50, 20, 100))).toBe(26)
    expect(after(strip(100, 170, 7))).toBe(7)
    expect(() => showOpenTab(null)).not.toThrow()
  })
})
