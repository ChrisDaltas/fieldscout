/**
 * YouTube's own player, for the hover preview and the viewer on both layouts
 * (docs/specs/tasks-highlights.md §2). Its script loads the first time a clip
 * is about to play, never with the page.
 */

const API_SRC = 'https://www.youtube.com/iframe_api'
const PLAYER_HOST = 'https://www.youtube-nocookie.com'

interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  mute(): void
  unMute(): void
  loadVideoById(id: string): void
  getIframe(): HTMLIFrameElement
  destroy(): void
}

interface YTPlayerOptions {
  host: string
  videoId: string
  width: string
  height: string
  playerVars: Record<string, string | number>
  events: {
    onReady: () => void
    onStateChange: (event: { data: number }) => void
    onError: (event: { data: number }) => void
    onAutoplayBlocked: () => void
    onVolumeChange: (event: { data: { muted: boolean } }) => void
  }
}

export interface YTNamespace {
  Player: new (element: HTMLElement, options: YTPlayerOptions) => YTPlayer
}

declare global {
  interface Window {
    YT?: Partial<YTNamespace>
    onYouTubeIframeAPIReady?: () => void
  }
}

let api: Promise<YTNamespace> | null = null

/** One load for the whole page. A failed one is tried again next time. */
export function loadYouTubeApi(): Promise<YTNamespace> {
  api ??= new Promise<YTNamespace>((resolve, reject) => {
    if (window.YT?.Player) {
      resolve(window.YT as YTNamespace)
      return
    }
    window.onYouTubeIframeAPIReady = () => resolve(window.YT as YTNamespace)
    const script = document.createElement('script')
    script.src = API_SRC
    script.async = true
    script.onerror = () => {
      api = null
      script.remove()
      reject(new Error('YouTube’s player didn’t load'))
    }
    document.head.appendChild(script)
  })
  return api
}

export interface ClipPlayer {
  load(videoId: string): void
  play(): void
  pause(): void
  mute(): void
  unmute(): void
  destroy(): void
}

export interface ClipPlayerEvents {
  /** YouTube's script is here and the player is on the page. The first one can
   *  take seconds to get this far; that isn't the clip's fault, so a limit on
   *  how long a clip may take counts from here. */
  onMounted: () => void
  onPlaying: () => void
  onPaused?: () => void
  onEnded: () => void
  /** `clip`: YouTube won't play this one here. `player`: its player didn't
   *  load, so nothing will play. */
  onRefused: (what: 'clip' | 'player') => void
  /** The browser won't start a video with sound on its own. */
  onAutoplayBlocked?: () => void
  /** Also fires for YouTube's own speaker button, which it draws on a large
   *  Short. */
  onMuted?: (muted: boolean) => void
}

export type MountClipPlayer = (
  host: HTMLElement,
  /** `controls`: YouTube's own bar, drawn by its player. */
  options: { videoId: string; muted: boolean; controls?: boolean },
  events: ClipPlayerEvents,
) => ClipPlayer

const STATE = { ended: 0, playing: 1, paused: 2 } as const

/** Puts a player in `host` (which should hold nothing else) and starts it.
 *  Calls made before it is ready wait for it. */
export const mountClipPlayer: MountClipPlayer = (host, { videoId, muted, controls = false }, events) => {
  let player: YTPlayer | null = null
  let ready = false
  let gone = false
  const waiting: ((p: YTPlayer) => void)[] = []
  const run = (call: (p: YTPlayer) => void) => {
    if (gone) return
    if (ready && player) call(player)
    else waiting.push(call)
  }

  loadYouTubeApi().then(
    (YT) => {
      if (gone) return
      // YouTube swaps this element for its iframe, so it can't be React's own.
      const slot = document.createElement('div')
      host.replaceChildren(slot)
      player = new YT.Player(slot, {
        host: PLAYER_HOST,
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          mute: muted ? 1 : 0,
          playsinline: 1,
          controls: controls ? 1 : 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          iv_load_policy: 3,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (gone || !player) return
            ready = true
            // The buttons beside it are the keyboard's way in.
            player.getIframe().tabIndex = -1
            for (const call of waiting.splice(0)) call(player)
          },
          onStateChange: ({ data }) => {
            if (gone) return
            if (data === STATE.playing) events.onPlaying()
            else if (data === STATE.paused) events.onPaused?.()
            else if (data === STATE.ended) events.onEnded()
          },
          onError: () => {
            if (!gone) events.onRefused('clip')
          },
          onAutoplayBlocked: () => {
            if (!gone) events.onAutoplayBlocked?.()
          },
          onVolumeChange: ({ data }) => {
            if (!gone) events.onMuted?.(data.muted)
          },
        },
      })
      events.onMounted()
    },
    () => {
      if (!gone) events.onRefused('player')
    },
  )

  return {
    load: (id) => run((p) => p.loadVideoById(id)),
    play: () => run((p) => p.playVideo()),
    pause: () => run((p) => p.pauseVideo()),
    mute: () => run((p) => p.mute()),
    unmute: () => run((p) => p.unMute()),
    destroy: () => {
      if (gone) return
      gone = true
      player?.destroy()
      host.replaceChildren()
    },
  }
}

// ---------------------------------------------------------------------------
// One clip plays at a time, on the whole page
// ---------------------------------------------------------------------------

let playing: (() => void) | null = null

/** Stops whatever else is playing. Returns the release, for when this one
 *  stops by itself. */
export function claimPlayback(stop: () => void): () => void {
  const previous = playing
  playing = stop
  if (previous && previous !== stop) previous()
  return () => {
    if (playing === stop) playing = null
  }
}
