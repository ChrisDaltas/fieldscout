import { describe, expect, it } from 'vitest'

import { classifyVideo, seasonOf, statedWeek } from './classify'

const classify = (title: string, sourceTeam: string | null, durationSeconds: number | null, playerNames: string[] = []) =>
  classifyVideo({ title, sourceTeam, durationSeconds, playerNames, publishedAt: '2026-12-21T12:00:00Z' })

describe('classifyVideo', () => {
  it('keeps free-form titles only when the video is short', () => {
    expect(classify('Patriots fumble the bag and Drue Tranquill capitalizes!', null, 35)).toBe('player_highlights')
    expect(classify('Patriots fumble the bag and Drue Tranquill capitalizes!', null, 900)).toBeNull()
  })

  it('lets a name alone count on the NFL channel, not on a team channel', () => {
    expect(classify("Kenneth Walker thinks he's DJ Khaled", null, 22, ['kenneth walker'])).toBe('player_highlights')
    expect(classify("Kenneth Walker thinks he's DJ Khaled", 'KC', 22, ['kenneth walker'])).toBeNull()
  })

  it('drops reaction shots and season reels, keeps a game’s worth', () => {
    expect(classify('Drake Maye was smiling ear-to-ear after that play 😌', null, 12, ['drake maye'])).toBeNull()
    expect(classify('SNF. Sunday Night Fits. #bengals #joeburrow #jamarrchase', 'CIN', 15, ['jamarr chase'])).toBeNull()
    expect(classify('Reed pick-six, Dan Miller was all of us | #DetroitLions', 'DET', 20)).toBeNull()
    expect(classify("All 19 of Chuba Hubbard's TDs 😤 | Carolina Panthers", 'CAR', 200, ['chuba hubbard'])).toBeNull()
    expect(classify("All 3 of Brock Purdy's TDs vs. Chargers", 'SF', 90, ['brock purdy'])).toBe('player_highlights')
  })

  it.each([
    ['Rattler goes deep and finds Olave!!', 'player_highlights'],
    ['Milton launches it and Smith hauls it in for another 6!! 🏈', 'player_highlights'],
    ['Monangai makes it look easy! Bears get on the Board!!', 'player_highlights'],
    ['Jacob Parrish dives for the pick!!', 'player_highlights'],
    ['SONNY SCORES WITH STYLE!!', 'player_highlights'],
    ['ANDY DALTON TALK TO ME NICEEEEEE! Falcons vs Commanders Week 15 CRAZY Ending', 'game_highlights'],
    ['TRAVIS HUNTER CALLS GAME! Jaguars vs Texans Week 15 Down To The Wire', 'game_highlights'],
    ['Brady vs. Mahomes Shootout! (Chiefs vs. Patriots Week 6 2018) | Throwback Game of the Week', null],
    ['Is Shedeur Sanders the guy?', null],
    ['George Kittle is a character 😅', null],
    ['We see you Hunter Henry 😌👏', null],
    ['cameraman understood the assignment (literally)', null],
  ])('the NFL channel: %s', (title, type) => {
    expect(classify(title, null, 40, ['george kittle', 'hunter henry', 'shedeur sanders'].filter((n) => title.toLowerCase().includes(n)))).toBe(type)
  })

  it('keeps the NFL channel’s loose play talk off team channels', () => {
    expect(classify('Rookies get on the board at the toy drive', 'BUF', 40)).toBeNull()
  })

  it('tells a team’s best plays from a player’s', () => {
    expect(classify("Rams' Top Plays In Win Over Cowboys", 'LAR', 299)).toBe('game_highlights')
    expect(classify("Dallas Goedert's Top Plays vs. Giants", 'PHI', 120, ['dallas goedert'])).toBe('player_highlights')
    expect(classify('Chase Young Highlights vs. Buccaneers | 2026 Week 15', 'NO', 163)).toBe('player_highlights')
  })

  it('reads a bare matchup by its length', () => {
    const title = 'San Francisco 49ers vs. Los Angeles Chargers | Week 15'
    expect(classify(title, 'SF', 179)).toBe('game_highlights')
    expect(classify(title, 'SF', 40)).toBeNull()
    expect(classify(title, 'SF', 3000)).toBeNull()
  })

  it.each([
    "Bijan Robinson's best plays from career day vs. Titans | Week 14",
    "Bijan Robinson's highlights in a career-best performance",
    "Bijan Robinson's best plays in 100th career game",
  ])('keeps one big game: %s', (title) => expect(classify(title, 'ATL', 120, ['bijan robinson'])).toBe('player_highlights'))

  it.each([
    'Bijan Robinson Career Highlights | Week 14',
    "Bijan Robinson's career-best plays",
    'Every Bijan Robinson career touchdown',
  ])('drops a look back: %s', (title) => expect(classify(title, 'ATL', 120, ['bijan robinson'])).toBeNull())

  it('needs more than a #highlights tag on a short clip', () => {
    expect(classify('Sheeeesh #highlights', 'DEN', 15)).toBeNull()
    expect(classify('Sheeeesh #touchdown #highlights', 'DEN', 15)).toBe('player_highlights')
    expect(classify('Bo Nix, sheeeesh #highlight', 'DEN', 15, ['bo nix'])).toBe('player_highlights')
  })

  it.each([
    ['"ICE IN THE VEINS" | Geno Smith MIC\'D UP vs. Broncos', 'NYJ', 100],
    ['A todos les encanta un strip-sack de Myles Garrett', 'LAR', 30],
    ['The 2016 Atlanta Falcons | Highlights', 'ATL', 557],
    ["Ja'Kobi Lane on His Clutch Late-Game Catch vs. Pittsburgh", 'BAL', 94],
    ['Every Single Game Recap from Sunday Afternoon | 2026 NFL Season Week 15', null, 9121],
  ])('drops %s', (title, team, seconds) => expect(classify(title, team, seconds)).toBeNull())
})

describe('statedWeek', () => {
  it.each([
    ['Every Touchdown of Week 15 | 2026 NFL Season', 15, 2026],
    ['Jets vs. Cardinals | NFL 2026 Season Week 15', 15, 2026],
    ["Mike Evans' Best Catches | Week15", 15, null],
    ['Patriots vs. Chiefs Game Highlights | 2026 NFL Season', null, 2026],
    ['Finding ways to win | Weeks 11-14', null, null],
    ['Week 14 recap, Week 15 preview', null, null],
    ['Jets vs. Giants Highlights | 2026 Preseason Week 2', null, null],
  ])('%s', (title, week, season) => expect(statedWeek(title)).toEqual({ week, season }))
})

it('puts January in the season before', () => {
  expect(seasonOf('2027-01-10T00:00:00Z')).toBe(2026)
  expect(seasonOf('2026-09-10T00:00:00Z')).toBe(2026)
})
