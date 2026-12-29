import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { rememberAfterSignUp, takeAfterSignUp, withRedirect } from './after-sign-up'

const box = new Map<string, string>()
beforeEach(() => {
  box.clear()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => box.get(k) ?? null,
      setItem: (k: string, v: string) => void box.set(k, v),
      removeItem: (k: string) => void box.delete(k),
    },
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('after signing up', () => {
  it('goes back to where he came from, once', () => {
    rememberAfterSignUp('/players/123')
    expect(takeAfterSignUp()).toBe('/players/123')
    expect(takeAfterSignUp()).toBe('/app')
  })

  it('never leaves this site, checked again on the way out', () => {
    rememberAfterSignUp('https://evil.example')
    expect(takeAfterSignUp()).toBe('/app')
    box.set('fs.after-sign-up', JSON.stringify({ path: '//evil.example', at: Date.now() }))
    expect(takeAfterSignUp()).toBe('/app')
  })

  it('a later sign-up from nowhere, a day passing, or junk means Home', () => {
    rememberAfterSignUp('/players/123')
    rememberAfterSignUp(null)
    expect(takeAfterSignUp()).toBe('/app')
    vi.useFakeTimers()
    rememberAfterSignUp('/players/123')
    vi.advanceTimersByTime(25 * 60 * 60_000)
    expect(takeAfterSignUp()).toBe('/app')
    box.set('fs.after-sign-up', '{')
    expect(takeAfterSignUp()).toBe('/app')
  })

  it('the other form keeps the place', () => {
    expect(withRedirect('/login', '/players/123')).toBe('/login?redirect=%2Fplayers%2F123')
    expect(withRedirect('/login', null)).toBe('/login')
    expect(withRedirect('/login', '//evil.example')).toBe('/login')
  })
})
