import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface Options {
  host: string
  videoId: string
  playerVars: Record<string, unknown>
  events: { onReady: () => void; onStateChange: (e: { data: number }) => void; onError: (e: { data: number }) => void; onAutoplayBlocked: () => void; onVolumeChange: (e: { data: { muted: boolean } }) => void }
}
let scripts: { src: string; onerror?: () => void }[] = []
let made: { options: Options; calls: string[] }[] = []
class Player {
  calls: string[] = []
  constructor(_el: unknown, options: Options) {
    made.push({ options, calls: this.calls })
  }
  getIframe = () => ({ tabIndex: 0 })
  playVideo = () => void this.calls.push('play')
  mute = () => void this.calls.push('mute')
  loadVideoById = (id: string) => void this.calls.push(`load ${id}`)
  destroy = () => void this.calls.push('destroy')
}
const host = { replaceChildren: () => {} } as unknown as HTMLElement
const settle = () => new Promise((r) => setTimeout(r))
const apiArrives = () => {
  window.YT = { Player } as unknown as typeof window.YT
  window.onYouTubeIframeAPIReady!()
}

let yt: typeof import('./youtube-player')
beforeEach(async () => {
  scripts = []
  made = []
  vi.stubGlobal('window', { location: { origin: 'https://fieldscout.gg' } })
  vi.stubGlobal('document', {
    createElement: () => ({ remove: () => {} }),
    head: { appendChild: (s: { src: string }) => scripts.push(s) },
  })
  vi.resetModules()
  yt = await import('./youtube-player')
})
afterEach(() => vi.unstubAllGlobals())

const events = () => ({ onMounted: vi.fn(), onPlaying: vi.fn(), onPaused: vi.fn(), onEnded: vi.fn(), onRefused: vi.fn(), onAutoplayBlocked: vi.fn(), onMuted: vi.fn() })

describe('YouTube’s script', () => {
  it('loads once, when the first player is made and not before', async () => {
    expect(scripts).toEqual([])
    yt.mountClipPlayer(host, { videoId: 'a', muted: true }, events())
    yt.mountClipPlayer(host, { videoId: 'b', muted: true }, events())
    expect(scripts.map((s) => s.src)).toEqual(['https://www.youtube.com/iframe_api'])
    apiArrives()
    await settle()
    expect(made.map((m) => m.options.videoId)).toEqual(['a', 'b'])
  })
  it('that fails is a refusal, and is tried again next time', async () => {
    const on = events()
    yt.mountClipPlayer(host, { videoId: 'a', muted: true }, on)
    scripts[0]!.onerror!()
    await settle()
    expect(on.onRefused).toHaveBeenCalledWith('player')
    yt.mountClipPlayer(host, { videoId: 'a', muted: true }, events())
    expect(scripts).toHaveLength(2)
  })
})

describe('a player', () => {
  it('is YouTube’s cookieless one; calls wait until it is ready', async () => {
    const p = yt.mountClipPlayer(host, { videoId: 'a', muted: true }, events())
    p.load('b')
    apiArrives()
    await settle()
    const { options, calls } = made[0]!
    expect([options.host, options.playerVars.mute, options.playerVars.autoplay]).toEqual(['https://www.youtube-nocookie.com', 1, 1])
    expect(calls).toEqual([])
    options.events.onReady()
    expect(calls).toEqual(['load b'])
  })
  it('has YouTube’s seek bar only when asked: a longer video needs one, a reel doesn’t', async () => {
    yt.mountClipPlayer(host, { videoId: 'a', muted: true }, events())
    yt.mountClipPlayer(host, { videoId: 'b', muted: true, controls: true }, events())
    apiArrives()
    await settle()
    expect(made.map((m) => m.options.playerVars.controls)).toEqual([0, 1])
  })
  it('passes on playing, paused, ended, blocked, and any error as a refusal', async () => {
    const on = events()
    yt.mountClipPlayer(host, { videoId: 'a', muted: false }, on)
    apiArrives()
    await settle()
    const e = made[0]!.options.events
    for (const data of [-1, 3, 1, 2, 0]) e.onStateChange({ data })
    e.onAutoplayBlocked()
    e.onVolumeChange({ data: { muted: true } })
    e.onError({ data: 150 })
    expect(Object.values(on).map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1, 1, 1, 1])
    expect(on.onRefused).toHaveBeenCalledWith('clip')
  })
  it('removed before the script arrives is never made; removed later says nothing more', async () => {
    yt.mountClipPlayer(host, { videoId: 'a', muted: true }, events()).destroy()
    const on = events()
    const p = yt.mountClipPlayer(host, { videoId: 'b', muted: true }, on)
    apiArrives()
    await settle()
    expect(made.map((m) => m.options.videoId)).toEqual(['b'])
    p.destroy()
    made[0]!.options.events.onStateChange({ data: 1 })
    expect([made[0]!.calls, on.onPlaying.mock.calls.length]).toEqual([['destroy'], 0])
  })
})
