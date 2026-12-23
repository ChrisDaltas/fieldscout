import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createHoverPlay, REST_MS, START_LIMIT_MS, type HoverState } from './hover-play'
import type { ClipPlayerEvents, MountClipPlayer } from './youtube-player'

interface Fake {
  id: string
  muted: boolean
  events: ClipPlayerEvents
  calls: string[]
}
let players: Fake[] = []
let scriptHere = true
const live = () => players.filter((p) => !p.calls.includes('destroy')).map((p) => p.id)
const mount: MountClipPlayer = (_host, { videoId, muted }, events) => {
  const fake: Fake = { id: videoId, muted, events, calls: [] }
  players.push(fake)
  if (scriptHere) events.onMounted()
  const log = (name: string) => () => void fake.calls.push(name)
  return { load: log('load'), play: log('play'), pause: log('pause'), mute: log('mute'), unmute: log('unmute'), destroy: log('destroy') }
}

const box = (width: number, height: number) => ({ getBoundingClientRect: () => ({ width, height }) }) as HTMLElement
function card(videoId: string, host = box(200, 356)) {
  const seen: HoverState[] = []
  const play = createHoverPlay({ videoId, host, mount, onChange: (s) => seen.push(s) })
  play.see(true)
  return { play, phase: () => seen[seen.length - 1]?.phase ?? 'still', muted: () => seen[seen.length - 1]?.muted }
}

beforeEach(() => {
  players = []
  scriptHere = true
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

describe('resting on a clip', () => {
  it('starts it, muted, after the rest and not before', () => {
    const a = card('a')
    a.play.rest(true)
    vi.advanceTimersByTime(REST_MS - 1)
    expect([players.length, a.phase()]).toEqual([0, 'still'])
    vi.advanceTimersByTime(1)
    expect([players.length, players[0]?.muted, a.phase()]).toEqual([1, true, 'loading'])
    players[0]!.events.onPlaying()
    expect(a.phase()).toBe('playing')
    vi.advanceTimersByTime(START_LIMIT_MS * 2)
    expect(a.phase()).toBe('playing')
    a.play.destroy()
  })

  it('passing over it starts nothing', () => {
    const a = card('a')
    a.play.rest(true)
    vi.advanceTimersByTime(REST_MS - 50)
    a.play.rest(false)
    vi.advanceTimersByTime(5000)
    expect(players).toEqual([])
  })

  it('leaving removes the player, and coming back starts again', () => {
    const a = card('a')
    a.play.rest(true)
    vi.advanceTimersByTime(REST_MS)
    players[0]!.events.onPlaying()
    a.play.rest(false)
    expect([live(), a.phase()]).toEqual([[], 'still'])
    a.play.rest(true)
    vi.advanceTimersByTime(REST_MS)
    expect(live()).toEqual(['a'])
    a.play.destroy()
  })

  it('needs more than half of it on screen, and stops when it scrolls away', () => {
    const a = card('a')
    a.play.see(false)
    a.play.rest(true)
    vi.advanceTimersByTime(1000)
    expect(players).toEqual([])
    a.play.see(true)
    vi.advanceTimersByTime(REST_MS)
    expect(live()).toEqual(['a'])
    a.play.see(false)
    expect(live()).toEqual([])
  })

  it('never makes a player under 200 × 200', () => {
    const a = card('a', box(199, 354))
    a.play.rest(true)
    vi.advanceTimersByTime(1000)
    expect(players).toEqual([])
  })

  it('goes round again at the end', () => {
    const a = card('a')
    a.play.rest(true)
    vi.advanceTimersByTime(REST_MS)
    players[0]!.events.onPlaying()
    players[0]!.events.onEnded()
    expect(players[0]!.calls).toEqual(['play'])
    a.play.destroy()
  })

  it('unmutes and mutes; the next time starts muted', () => {
    const a = card('a')
    a.play.toggleMute()
    a.play.rest(true)
    vi.advanceTimersByTime(REST_MS)
    players[0]!.events.onPlaying()
    a.play.toggleMute()
    expect([a.muted(), players[0]!.calls]).toEqual([false, ['unmute']])
    a.play.rest(false)
    a.play.rest(true)
    vi.advanceTimersByTime(REST_MS)
    expect([a.muted(), players[1]!.muted]).toEqual([true, true])
    a.play.destroy()
  })
})

it('a slow first load of YouTube’s script isn’t held against the clip', () => {
  scriptHere = false
  const a = card('a')
  a.play.rest(true)
  vi.advanceTimersByTime(REST_MS + START_LIMIT_MS * 2)
  expect(a.phase()).toBe('loading')
  players[0]!.events.onMounted()
  vi.advanceTimersByTime(START_LIMIT_MS)
  expect(a.phase()).toBe('still')
})

it('one plays at a time on the whole page', () => {
  const a = card('a')
  const b = card('b')
  a.play.rest(true)
  vi.advanceTimersByTime(REST_MS)
  b.play.rest(true)
  vi.advanceTimersByTime(REST_MS)
  expect([live(), a.phase(), b.phase()]).toEqual([['b'], 'still', 'loading'])
  b.play.destroy()
})

describe('a clip that won’t play', () => {
  it.each([
    ['is refused', () => players[0]!.events.onRefused('clip')],
    ['never starts', () => vi.advanceTimersByTime(START_LIMIT_MS)],
  ])('%s: back to the picture, and never tried again', (_why, fail) => {
    const a = card('a')
    a.play.rest(true)
    vi.advanceTimersByTime(REST_MS)
    fail()
    expect([live(), a.phase()]).toEqual([[], 'still'])
    a.play.rest(false)
    a.play.rest(true)
    vi.advanceTimersByTime(5000)
    expect(players).toHaveLength(1)
  })
})
