import { describe, expect, it } from 'vitest'

import { NFL_TEAMS } from '@/lib/nfl-teams'

import { clipPlaysHere, HIGHLIGHT_CHANNELS, longVideosPlaylistId, shortsPlaylistId } from './channels'
import { COLLEGE_CHANNELS } from './college-channels'

describe('HIGHLIGHT_CHANNELS', () => {
  it('is the NFL, NFL Network and all 32 teams, each with its own channel', () => {
    expect(HIGHLIGHT_CHANNELS).toHaveLength(34)
    expect(new Set(HIGHLIGHT_CHANNELS.map((c) => c.channelId)).size).toBe(34)
    expect(new Set(HIGHLIGHT_CHANNELS.map((c) => c.key)).size).toBe(34)
    const teams = HIGHLIGHT_CHANNELS.flatMap((c) => (c.team ? [c.team] : []))
    expect(teams.sort()).toEqual(Object.keys(NFL_TEAMS).sort())
  })

  it('marks NFL Network, whose Shorts play here', () => {
    expect(HIGHLIGHT_CHANNELS.filter((c) => c.kind !== 'team').map((c) => [c.key, c.kind, c.team])).toEqual([['nfl', 'nfl', null], ['nfl-network', 'network', null]])
    expect(clipPlaysHere('nfl-network', true)).toBe(true)
  })

  it('derives the playlists from the channel id', () => {
    for (const c of HIGHLIGHT_CHANNELS) {
      expect(c.channelId).toMatch(/^UC[\w-]{22}$/)
      expect(c.uploadsPlaylistId).toBe(c.channelId.replace(/^UC/, 'UU'))
      expect(shortsPlaylistId(c.channelId)).toBe(c.channelId.replace(/^UC/, 'UUSH'))
    }
  })

  it('does not use the two look-alike accounts', () => {
    const ids = HIGHLIGHT_CHANNELS.map((c) => c.channelId)
    expect(ids).not.toContain('UCR2d39iN1i83fRT6m_u0QaA') // @denverbroncos
    expect(ids).not.toContain('UCpn2WAITh-6SP4PHBzj3seg') // @minnesotavikings
  })

  it('a Short plays here unless the NFL, the Seahawks or the 49ers posted it; longer videos never do', () => {
    expect(HIGHLIGHT_CHANNELS.filter((c) => !clipPlaysHere(c.key, true)).map((c) => c.key).sort()).toEqual(['nfl', 'sea', 'sf'])
    expect(HIGHLIGHT_CHANNELS.some((c) => clipPlaysHere(c.key, false))).toBe(false)
  })
})

describe('COLLEGE_CHANNELS', () => {
  it('is 20 more channels, none of them an NFL one', () => {
    const all = [...HIGHLIGHT_CHANNELS, ...COLLEGE_CHANNELS]
    expect(COLLEGE_CHANNELS).toHaveLength(20)
    expect(new Set(all.map((c) => c.key)).size).toBe(54)
    expect(new Set(all.map((c) => c.channelId)).size).toBe(54)
    for (const c of COLLEGE_CHANNELS) {
      expect(c.channelId).toMatch(/^UC[\w-]{22}$/)
      expect(c.uploadsPlaylistId).toBe(c.channelId.replace(/^UC/, 'UU'))
      expect(longVideosPlaylistId(c.channelId)).toBe(c.channelId.replace(/^UC/, 'UULF'))
      expect([c.kind, c.team]).toEqual(['college', null])
    }
  })

  it('a college video plays here from every one of them, and from ten NFL teams', () => {
    expect(COLLEGE_CHANNELS.every((c) => clipPlaysHere(c.key, false, true))).toBe(true)
    expect(HIGHLIGHT_CHANNELS.filter((c) => clipPlaysHere(c.key, false, true)).map((c) => c.key).sort()).toEqual(
      ['atl', 'chi', 'hou', 'ind', 'jax', 'lar', 'ne', 'nyj', 'tb', 'ten'],
    )
  })
})
