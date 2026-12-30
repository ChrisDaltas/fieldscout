import { afterEach, describe, expect, it, vi } from 'vitest'

import robots from './robots'

afterEach(() => vi.unstubAllEnvs())

describe('robots.txt', () => {
  it('allows the public pages, blocks the app and the API, and names the sitemap', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://example.test')
    expect(robots()).toEqual({
      rules: { userAgent: '*', allow: '/', disallow: ['/app/', '/api/'] },
      sitemap: 'https://example.test/sitemap.xml',
    })
  })

  it('blocks whole folders only: a rule is a prefix, so "/app" would also block /apple-icon.png', () => {
    const { rules } = robots()
    const blocked = [rules].flat().flatMap((rule) => rule.disallow ?? [])
    expect(blocked).not.toHaveLength(0)
    for (const path of blocked) expect(path).toMatch(/^\/.+\/$/)
  })
})
