import { readFileSync } from 'node:fs'
import path from 'node:path'

import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  players: [] as { id: string }[],
  error: null as { message: string } | null,
  ranges: [] as number[][],
  one: null as unknown,
  flags: { highlights: true, personas: false },
}))
vi.mock('@/lib/feature-flags', () => ({ featureFlags: h.flags }))
vi.mock('@/lib/supabase/server', () => ({ createServerClient: () => Promise.reject(new Error('reads cookies')) }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => {
    const query = {
      select: () => query,
      not: () => query,
      order: () => query,
      eq: () => query,
      range: async (from: number, to: number) => {
        h.ranges.push([from, to])
        return { data: h.error ? null : h.players.slice(from, to + 1), error: h.error, count: h.players.length }
      },
      maybeSingle: async () => ({ data: h.one, error: h.error }),
    }
    return { from: () => query }
  },
}))

import sitemap from '../sitemap'

import { publicPlayerMetadata, readPublicPlayer } from './public-players'

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon')
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://example.test')
  Object.assign(h, { players: [], error: null, ranges: [], one: null })
  h.flags.highlights = true
})

describe('the sitemap', () => {
  it('lists the public page of every player, past the 1,000-row cap', async () => {
    h.players = Array.from({ length: 1201 }, (_, i) => ({ id: `p${i}` }))
    const urls = (await sitemap()).map((e) => e.url)
    expect(urls.filter((u) => u.startsWith('https://example.test/players/'))).toHaveLength(1201)
    expect(urls).toContain('https://example.test/players/p1200')
    expect(h.ranges).toEqual([[0, 999], [1000, 1999]])
  })

  it('fails, never lists none, when the players can’t be read', async () => {
    h.error = { message: 'down' }
    await expect(sitemap()).rejects.toThrow('down')
    h.error = null
    await expect(sitemap()).rejects.toThrow('No players')
  })
})

describe('who the public page is about', () => {
  it('nobody is null; a failed read throws', async () => {
    expect(await readPublicPlayer('nobody')).toBeNull()
    h.error = { message: 'down' }
    await expect(readPublicPlayer('p1')).rejects.toThrow('down')
  })

  const bijan = { id: 'a b', full_name: 'Bijan Robinson', position: 'RB', team: 'ATL' }

  it('title, description and the one address search engines keep', () => {
    expect(publicPlayerMetadata(bijan)).toMatchObject({
      title: 'Bijan Robinson stats, rankings and highlights · FieldScout',
      description: 'Career stats, weekly game log, fantasy rankings and highlights for Atlanta Falcons running back Bijan Robinson.',
      alternates: { canonical: 'https://example.test/players/a%20b' },
    })
  })

  it('a free agent, a defense, and no word of highlights while they are off', () => {
    h.flags.highlights = false
    expect(publicPlayerMetadata({ ...bijan, team: null })).toMatchObject({
      title: 'Bijan Robinson stats and rankings · FieldScout',
      description: 'Career stats, weekly game log and fantasy rankings for free agent running back Bijan Robinson.',
    })
    expect(publicPlayerMetadata({ id: 'PHI', full_name: 'Philadelphia Eagles', position: 'DEF', team: 'PHI' }).description).toMatch(
      /for the Philadelphia Eagles defense\.$/,
    )
  })
})

describe('the public page can be cached', () => {
  const source = ['[playerId]/page.tsx', 'public-players.ts'].map((f) => readFileSync(path.join(__dirname, f), 'utf8')).join('\n')
  it.each([/next\/headers/, /@\/lib\/supabase\/server/, /searchParams/i, /export\s+const\s+dynamic\b/])('it does not use %s', (pattern) => {
    expect(source).not.toMatch(pattern)
  })
  it('it is made on the first visit and kept an hour', () => {
    expect(source).toContain('export const revalidate = 3600')
    expect(source).toContain('export function generateStaticParams()')
  })
})
