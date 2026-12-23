import { describe, expect, it } from 'vitest'

import { NFL_TEAMS } from '@/lib/nfl-teams'

import { clipPlaysHere, HIGHLIGHT_CHANNELS, shortsPlaylistId } from './channels'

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
