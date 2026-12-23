import { claimPlayback, mountClipPlayer, type ClipPlayer, type MountClipPlayer } from './youtube-player'

/** How long the pointer (or keyboard focus) rests on a clip before it plays. */
export const REST_MS = 350
/** A clip that hasn't started by now goes back to its picture. */
export const START_LIMIT_MS = 6000
/** YouTube's smallest allowed player. */
export const MIN_PLAYER_PX = 200

export interface HoverState {
  /** `still` = the picture, no player. */
  phase: 'still' | 'loading' | 'playing'
  muted: boolean
}

export const STILL: HoverState = { phase: 'still', muted: true }

export interface HoverPlay {
  /** The pointer or the keyboard is on the card. */
  rest(on: boolean): void
  /** More than half of the picture is on screen. */
  see(on: boolean): void
  toggleMute(): void
  destroy(): void
}

/**
 * One card's hover preview: rest → a muted player starts → leave → it is
 * removed. A clip that is refused or never starts stays a picture for good,
 * and says nothing about it.
 */
export function createHoverPlay({
  videoId,
  host,
  onChange,
  mount = mountClipPlayer,
}: {
  videoId: string
  host: HTMLElement
  onChange: (state: HoverState) => void
  mount?: MountClipPlayer
}): HoverPlay {
  let state = STILL
  let resting = false
  let seen = false
  let refused = false
  let player: ClipPlayer | null = null
  let release: (() => void) | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const set = (next: HoverState) => {
    if (next.phase === state.phase && next.muted === state.muted) return
    state = next
    onChange(state)
  }

  const stop = () => {
    clearTimeout(timer)
    timer = undefined
    player?.destroy()
    player = null
    release?.()
    release = null
    set(STILL)
  }

  const refuse = () => {
    refused = true
    stop()
  }

  const start = () => {
    timer = undefined
    const { width, height } = host.getBoundingClientRect()
    if (width < MIN_PLAYER_PX || height < MIN_PLAYER_PX) return
    release = claimPlayback(stop)
    set({ phase: 'loading', muted: true })
    player = mount(
      host,
      { videoId, muted: true },
      {
        onMounted: () => {
          timer = setTimeout(refuse, START_LIMIT_MS)
        },
        onPlaying: () => {
          clearTimeout(timer)
          set({ ...state, phase: 'playing' })
        },
        // Round again, rather than YouTube's end screen.
        onEnded: () => player?.play(),
        onRefused: refuse,
      },
    )
  }

  const update = () => {
    if (!resting || !seen) stop()
    else if (!refused && !player && timer === undefined) timer = setTimeout(start, REST_MS)
  }

  return {
    rest: (on) => {
      resting = on
      update()
    },
    see: (on) => {
      seen = on
      update()
    },
    toggleMute: () => {
      if (state.phase !== 'playing') return
      if (state.muted) player?.unmute()
      else player?.mute()
      set({ ...state, muted: !state.muted })
    },
    destroy: stop,
  }
}

/** The control the closing viewer gave the focus back to, until it leaves. */
let returned: Element | null = null

/** Gives the focus back without starting the card's clip: nobody chose to rest there. */
export function returnFocus(to: HTMLElement) {
  returned = to
  to.focus({ preventScroll: true })
}

/** What a card listens to. A touch never starts it: a tap opens the viewer. */
export function hoverCardProps(play: () => HoverPlay | null) {
  return {
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') play()?.rest(true)
    },
    onPointerLeave: () => play()?.rest(false),
    onFocus: (e: React.FocusEvent) => {
      if (e.target !== returned && e.target.matches(':focus-visible')) play()?.rest(true)
    },
    onBlur: (e: React.FocusEvent) => {
      // Still the active element when it is the window that lost the focus.
      if (e.target === returned && e.target.ownerDocument.activeElement !== returned) returned = null
      if (!e.currentTarget.contains(e.relatedTarget) && !e.currentTarget.matches(':hover')) play()?.rest(false)
    },
  }
}
