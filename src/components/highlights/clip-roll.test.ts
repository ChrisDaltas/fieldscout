import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createClipRoll, readMuted, ROLL_START_LIMIT_MS, rollKey, type RollState } from './clip-roll'
import type { ClipPlayerEvents, MountClipPlayer } from './youtube-player'

let events: ClipPlayerEvents
let calls: string[] = []
let mounts = 0
const mount: MountClipPlayer = (_host, { videoId, muted, controls }, on) => {
  mounts += 1
  events = on
  calls.push(`mount ${videoId}${muted ? ' muted' : ''}${controls ? ' controls' : ''}`)
  on.onMounted()
  const log = (name: string) => () => void calls.push(name)
  return { load: (id) => void calls.push(`load ${id}`), play: log('play'), pause: log('pause'), mute: log('mute'), unmute: log('unmute'), destroy: log('destroy') }
}
const clips = ['a', 'b', 'c', 'd'].map((youtubeId) => ({ youtubeId }))
function open(start = 0, list = clips) {
  let state: RollState | undefined
  const roll = createClipRoll({ clips: list, start, host: {} as HTMLElement, mount, onChange: (s) => (state = s) })
  return { roll, at: () => [state?.index, state?.status], state: () => state! }
}

const store = new Map<string, string>()
beforeEach(() => {
  calls = []
  mounts = 0
  store.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('a browser that won’t start it', () => {
  it('goes muted first; refused even then, it waits for a press instead of skipping on', () => {
    const v = open()
    events.onAutoplayBlocked?.()
    expect([calls.slice(1), v.state().soundBlocked]).toEqual([['mute', 'play'], true])
    events.onAutoplayBlocked?.()
    vi.advanceTimersByTime(ROLL_START_LIMIT_MS * 2)
    expect(v.at()).toEqual([0, 'paused'])
    v.roll.togglePlay()
    expect(calls.at(-1)).toBe('play')
    v.roll.destroy()
  })
})

it('a list of longer videos gets the seek bar', () => {
  createClipRoll({ clips, start: 0, host: {} as HTMLElement, controls: true, mount, onChange: () => {} }).destroy()
  open().roll.destroy()
  expect(calls.filter((c) => c.startsWith('mount'))).toEqual(['mount a controls', 'mount a'])
})

describe('rolling on', () => {
  it('plays the next clip at each end, in one player, and stops after the last', () => {
    const v = open(2)
    events.onPlaying()
    events.onEnded()
    expect(v.at()).toEqual([3, 'loading'])
    events.onPlaying()
    events.onEnded()
    expect(v.at()).toEqual([3, 'ended'])
    v.roll.togglePlay()
    expect([mounts, calls]).toEqual([1, ['mount c', 'load d', 'play']])
    v.roll.destroy()
  })

  it('an end that arrives after Next is pressed doesn’t skip a clip', () => {
    const v = open()
    events.onPlaying()
    v.roll.next()
    events.onEnded()
    expect(v.at()).toEqual([1, 'loading'])
    v.roll.destroy()
  })

  it('goes by button and from the list, and stays inside it', () => {
    const v = open()
    v.roll.previous()
    expect(calls).toEqual(['mount a'])
    v.roll.go(3)
    v.roll.next()
    v.roll.previous()
    expect(calls).toEqual(['mount a', 'load d', 'load c'])
    expect([v.state().hasPrevious, v.state().hasNext]).toEqual([true, true])
    v.roll.destroy()
  })
})

describe('a clip that won’t play', () => {
  it('is passed over, and not landed on again', () => {
    const v = open()
    events.onPlaying()
    v.roll.next()
    events.onRefused('clip')
    expect(v.at()).toEqual([2, 'loading'])
    events.onPlaying()
    v.roll.previous()
    expect(v.at()).toEqual([0, 'loading'])
    v.roll.destroy()
  })
  it('going back past the first one comes forward again', () => {
    const v = open(1)
    events.onPlaying()
    v.roll.previous()
    events.onRefused('clip')
    expect([v.at(), v.state().hasPrevious]).toEqual([[1, 'loading'], false])
    v.roll.destroy()
  })
  it('as the last one, says so', () => {
    const v = open(3)
    events.onRefused('clip')
    expect(v.at()).toEqual([3, 'failed'])
    v.roll.destroy()
  })
  it('one that never starts is passed over too', () => {
    const v = open()
    vi.advanceTimersByTime(ROLL_START_LIMIT_MS)
    expect(v.at()).toEqual([1, 'loading'])
    v.roll.destroy()
  })
  it('says so at once when YouTube’s player itself didn’t load', () => {
    const v = open()
    events.onRefused('player')
    vi.advanceTimersByTime(ROLL_START_LIMIT_MS * 2)
    expect(v.at()).toEqual([0, 'failed'])
    v.roll.destroy()
  })
})

describe('sound', () => {
  it('is on at first; a choice is remembered for the next time', () => {
    const v = open()
    expect(calls).toEqual(['mount a'])
    v.roll.toggleMute()
    v.roll.destroy()
    expect([calls, readMuted()]).toEqual([['mount a', 'mute', 'destroy'], true])
    calls = []
    open().roll.destroy()
    expect(calls[0]).toBe('mount a muted')
  })
  it('goes on muted when the browser refuses it, without calling that a choice', () => {
    const v = open()
    events.onAutoplayBlocked!()
    expect([calls, v.state().muted, v.state().soundBlocked, readMuted()]).toEqual([['mount a', 'mute', 'play'], true, true, false])
    v.roll.toggleMute()
    expect([v.state().muted, v.state().soundBlocked, calls[calls.length - 1]]).toEqual([false, false, 'unmute'])
    v.roll.destroy()
  })
  it('follows YouTube’s own speaker button', () => {
    const v = open()
    events.onMuted!(true)
    expect([v.state().muted, readMuted(), calls]).toEqual([true, true, ['mount a']])
    v.roll.destroy()
  })
  it('works where nothing can be stored', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    })
    const v = open()
    v.roll.toggleMute()
    expect(v.state().muted).toBe(true)
    v.roll.destroy()
  })
})

it('pauses and plays', () => {
  const v = open()
  events.onPlaying()
  v.roll.togglePlay()
  events.onPaused!()
  expect(v.at()).toEqual([0, 'paused'])
  v.roll.togglePlay()
  expect(calls).toEqual(['mount a', 'pause', 'play'])
  v.roll.destroy()
})

it('the arrow keys move, space plays or pauses except on a button', () => {
  expect(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', ' ', 'Escape', 'Tab'].map((k) => rollKey(k, false))).toEqual([
    'next',
    'next',
    'previous',
    'previous',
    'togglePlay',
    null,
    null,
  ])
  expect([rollKey(' ', true), rollKey('ArrowRight', true)]).toEqual([null, 'next'])
})
