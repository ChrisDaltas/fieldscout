/** Which rookies a college video is about (tasks-highlights §3b), on real titles. */
import { describe, expect, it } from 'vitest'

import fixture from './__fixtures__/college-titles.json'
import { HIGHLIGHT_CHANNELS } from './channels'
import { buildCollegeBook, isOneGame, readCollegeTitle, type Rookie, type TitleChannel } from './college'
import { COLLEGE_CHANNELS } from './college-channels'

const ROOKIES: Rookie[] = fixture.rookies.map(([name, college, team]) => ({ id: name!, name: name!, college: college!, team: team! }))
/** Other schools the real `players.college` holds. */
const SCHOOLS = [
  'Arizona', 'Arkansas State', 'Brown', 'Connecticut', 'Fordham', 'Iowa', 'Kent State', 'Kentucky', 'Maryland', 'Michigan', 'Michigan State', 'Missouri',
  'North Carolina', 'Northwestern', 'Oklahoma State', 'Oregon State', 'Pittsburgh', 'Purdue', 'Stanford', 'Tennessee', 'Texas', 'UCLA', 'Utah', 'Virginia Tech',
  'Washington State', 'Miami (OH)',
]
const CHANNELS: ReadonlyMap<string, TitleChannel> = new Map([...HIGHLIGHT_CHANNELS, ...COLLEGE_CHANNELS].map((c) => [c.key, c]))
const book = buildCollegeBook(ROOKIES, SCHOOLS)

const read = (title: string, channel: string, rookies = ROOKIES) => {
  const r = readCollegeTitle(title, CHANNELS.get(channel)!, rookies === ROOKIES ? book : buildCollegeBook(rookies, SCHOOLS))
  return r.rookies ? r.rookies.map((x) => x.name).sort() : r.refused
}
const rookie = (name: string, college: string | null, team: string | null = null): Rookie => ({ id: name, name, college, team })

describe('real titles', () => {
  it.each(fixture.titles.map((t) => [t.title, t] as const))('%s', (title, want) => {
    expect(read(title, want.channel)).toEqual(want.rookies ? [...want.rookies].sort() : want.refused)
    if (want.rookies) expect(isOneGame(title)).toBe(want.oneGame)
  })
})

describe('whose video it is', () => {
  it('needs a sign besides the name, and says which', () => {
    const rule = (title: string, channel: string) => readCollegeTitle(title, CHANNELS.get(channel)!, book).rookies?.map((r) => r.rule)
    expect(rule('Jordyn Tyson Highlights', 'big12')).toBeUndefined()
    expect(rule('Jordyn Tyson Highlights', 'cfb-on-fox')).toEqual(['football'])
    expect(rule('Jordyn Tyson Highlights | Arizona State', 'big12')).toEqual(['college_name'])
    expect(rule('Newest Saint Jordyn Tyson Highlights | New Orleans Saints', 'big12')).toEqual(['nfl'])
    expect(rule('Jordyn Tyson Highlights', 'no')).toEqual(['nfl'])
    expect(rule('Jordyn Tyson Highlights', 'chi')).toBeUndefined()
    expect(rule('Josh Cameron Highlights', 'baylor')).toEqual(['own_channel'])
    expect(rule('Josh Cameron Highlights', 'byu')).toBeUndefined()
  })

  it('another college’s player with his name is refused, unless that college is the opponent', () => {
    expect(read('Kansas WR Jordyn Tyson Highlights | Big 12 Football', 'big12')).toBe('other_college')
    expect(read('Jordyn Tyson Highlights vs. Kansas | Big 12 Football', 'big12')).toEqual(['Jordyn Tyson'])
    expect(read('Jordyn Tyson Highlights at No. 5 Utah | Big 12 Football', 'big12')).toEqual(['Jordyn Tyson'])
    // His college here is only who the other one played.
    expect(read("Cal's Chris Bell Highlights vs. Louisville", 'acc')).toBe('other_college')
    expect(read('Cal WR Chris Bell Highlights vs. Louisville', 'acc')).toBe('other_college')
    // The game's name, his college second.
    expect(read('Chris Bell Highlights | Pitt vs. Louisville', 'acc')).toEqual(['Chris Bell'])
  })

  it('does not take one school for another whose name holds it', () => {
    const at = (college: string, title: string) => read(`Sam Example Highlights | ${title}`, 'big12', [rookie('Sam Example', college)])
    const his = ['Sam Example']
    expect([at('Texas', 'Texas Tech'), at('Texas', 'Texas A&M'), at('Texas A&M', 'Texas'), at('Texas A&M', 'Texas A&M')]).toEqual(['other_college', 'other_college', 'other_college', his])
    expect([at('Miami (FL)', 'Miami'), at('Miami (OH)', 'Miami'), at('Miami (OH)', 'Miami (OH)'), at('Miami (FL)', 'Miami Ohio')]).toEqual([his, 'other_college', his, 'other_college'])
    expect([at('Washington', 'Washington State'), at('Michigan', 'Michigan St.'), at('Iowa', 'Northern Iowa')]).toEqual(['other_college', 'other_college', 'other_college'])
    expect([at('Pittsburgh', 'Pitt'), at('BYU', 'Brigham Young'), at('Brigham Young', 'BYU'), at('Ole Miss', 'Mississippi State')]).toEqual([his, his, his, 'other_college'])
  })

  it('an NFL team is not a school, and a rookie’s own name is not one either', () => {
    expect(read('Carnell Tate Highlights | Tennessee Titans', 'ten')).toEqual(['Carnell Tate'])
    expect(read('Mike Washington Highlights | Big Ten Football', 'b1g-football')).toEqual(['Mike Washington Jr.'])
  })

  it('a name two rookies share names nobody; a missing Jr. is fine; no rookie is no rookie', () => {
    const two = [rookie('Sam Example', 'Utah'), { ...rookie('Sam Example Jr.', 'Iowa'), id: 'other' }]
    expect(read('Utah WR Sam Example Highlights', 'big12', two)).toBe('shared_name')
    expect(read('Omar Cooper Highlights | Indiana Football', 'b1g-football')).toEqual(['Omar Cooper Jr.'])
    expect(read('Sam Leavitt Highlights | Arizona State Football', 'big12')).toBe('no_rookie')
  })

  it('knows him by the other form of his first name, once', () => {
    const penn = [rookie('Nicholas Singleton', 'Penn State', 'TEN')]
    expect(read('Nick Singleton Penn State Highlights | Drafted No. 165 overall to the Titans', 'cbs-sports', penn)).toEqual(['Nicholas Singleton'])
    expect(read('Nick Singleton Highlights | Penn State RB Nicholas Singleton', 'cbs-sports', penn)).toEqual(['Nicholas Singleton'])
    expect(read('Matthew Hibner 2026 Highlights | SMU Football', 'smu', [rookie('Matt Hibner', 'SMU')])).toEqual(['Matt Hibner'])
    expect(read('Matthew Hibner 2026 Highlights | SMU Football', 'smu', [rookie('Matt Hibner', 'SMU'), rookie('Matthew Hibner', 'Utah')])).toBe('shared_name')
  })

  it('a rookie with no college on file still counts by another sign', () => {
    expect(read('Sam Example Highlights | Big 12 Football', 'big12', [rookie('Sam Example', null)])).toEqual(['Sam Example'])
    expect(read('Utah WR Sam Example Highlights | Big 12 Football', 'big12', [rookie('Sam Example', null)])).toBe('other_college')
  })

  it.each([
    ['preseason', 'Carnell Tate Preseason Highlights | Titans', 'practice'],
    ['minicamp', 'Carnell Tate Minicamp Highlights', 'practice'],
    ['a watch-along', 'Carnell Tate Highlights Watch Along | Titans', 'show'],
    ['an award show', 'Carnell Tate Highlights | Award Show', 'show'],
  ])('refuses %s', (_, title, why) => expect(read(title, 'ten')).toBe(why))
})
