import { describe, expect, it } from 'vitest'

import { adpText, fantasyPlayersLabel, rosterNumber, teamMetaLine } from './nfl-ops'

describe('NFL team pages on the phone — labels (gap list §4 item 103)', () => {
  it('the header line names the division, and the bye when the roster carries one', () => {
    expect(teamMetaLine('AFC East', 7)).toBe('AFC East · Bye week 7')
    expect(teamMetaLine('NFC West', null)).toBe('NFC West')
  })

  it('counts the fantasy players as desktop does', () => {
    expect(fantasyPlayersLabel(24)).toBe('24 fantasy players')
    expect(fantasyPlayersLabel(1)).toBe('1 fantasy player')
    expect(fantasyPlayersLabel(0)).toBe('0 fantasy players')
  })

  it('ADP to one decimal; a dash when there is none', () => {
    expect(adpText(8.8)).toBe('8.8')
    expect(adpText(20)).toBe('20.0')
    expect(adpText(151.66)).toBe('151.7')
    expect(adpText(null)).toBe('–')
  })

  it('the second line: the jersey number; a defense has none', () => {
    expect(rosterNumber({ jersey_number: 17, position: 'QB' })).toBe('#17')
    expect(rosterNumber({ jersey_number: 0, position: 'WR' })).toBe('#0')
    expect(rosterNumber({ jersey_number: null, position: 'RB' })).toBeNull()
    expect(rosterNumber({ jersey_number: 3, position: 'DEF' })).toBeNull()
  })
})
