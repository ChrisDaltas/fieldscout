import type { HighlightClip } from '@/lib/highlights/types'

import { claimPlayback, mountClipPlayer, type ClipPlayer, type MountClipPlayer } from './youtube-player'

/** A clip that hasn't started by now is passed over. */
export const ROLL_START_LIMIT_MS = 10_000

const MUTED_KEY = 'fs-highlights-muted'

/** The viewer's sound is on until somebody turns it off. */
export function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1'
  } catch {
    return false
  }
}

function writeMuted(muted: boolean) {
  try {
    localStorage.setItem(MUTED_KEY, muted ? '1' : '0')
  } catch {
    // Private windows: the choice lasts as long as the viewer.
  }
}

export interface RollState {
  index: number
  status: 'loading' | 'playing' | 'paused' | 'ended' | 'failed'
  muted: boolean
  /** The browser refused to start with sound: show a clear Unmute. */
  soundBlocked: boolean
  hasPrevious: boolean
  hasNext: boolean
}

export interface ClipRoll {
  go(index: number): void
  next(): void
  previous(): void
  togglePlay(): void
  toggleMute(): void
  destroy(): void
}

/** The nearest clip after `from` in `step`'s direction that isn't refused;
 *  null at the end. */
export function neighbour(count: number, from: number, step: 1 | -1, refused: ReadonlySet<number>): number | null {
  for (let i = from + step; i >= 0 && i < count; i += step) if (!refused.has(i)) return i
  return null
}

export function initialRoll(start: number, count: number): RollState {
  return { index: start, status: 'loading', muted: readMuted(), soundBlocked: false, hasPrevious: start > 0, hasNext: start < count - 1 }
}

/**
 * Plays a list of clips one after another in ONE player: starts at `start`,
 * rolls on at each end, passes over a clip that is refused. No layout in
 * here, so the phone's viewer can use it as it is.
 */
export function createClipRoll({
  clips,
  start,
  host,
  onChange,
  controls = false,
  mount = mountClipPlayer,
}: {
  clips: readonly Pick<HighlightClip, 'youtubeId'>[]
  start: number
  host: HTMLElement
  onChange: (state: RollState) => void
  /** YouTube's own seek bar, for a list of longer videos. */
  controls?: boolean
  mount?: MountClipPlayer
}): ClipRoll {
  let state = initialRoll(start, clips.length)
  let step: 1 | -1 = 1
  let started = false
  let mounted = false
  let player: ClipPlayer | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  const refused = new Set<number>()

  const set = (change: Partial<RollState>) => {
    const next = { ...state, ...change }
    state = {
      ...next,
      hasPrevious: neighbour(clips.length, next.index, -1, refused) !== null,
      hasNext: neighbour(clips.length, next.index, 1, refused) !== null,
    }
    onChange(state)
  }

  const waitForStart = () => {
    clearTimeout(timer)
    timer = setTimeout(pass, ROLL_START_LIMIT_MS)
  }

  const show = (index: number) => {
    started = false
    if (mounted) waitForStart()
    set({ index, status: 'loading' })
    player?.load(clips[index]!.youtubeId)
  }

  /** On from a clip that won't play: the way the viewer was going, else (back
   *  past the first) forward again. */
  const pass = () => {
    clearTimeout(timer)
    const to =
      neighbour(clips.length, state.index, step, refused) ??
      (step === -1 ? neighbour(clips.length, state.index, 1, refused) : null)
    if (to === null) set({ status: 'failed' })
    else show(to)
  }

  const move = (direction: 1 | -1) => {
    const to = neighbour(clips.length, state.index, direction, refused)
    if (to === null) return
    step = direction
    show(to)
  }

  const release = claimPlayback(() => player?.pause())
  player = mount(
    host,
    { videoId: clips[start]!.youtubeId, muted: state.muted, controls },
    {
      onMounted: () => {
        mounted = true
        waitForStart()
      },
      onPlaying: () => {
        started = true
        clearTimeout(timer)
        set({ status: 'playing' })
      },
      onPaused: () => {
        if (started) set({ status: 'paused' })
      },
      onEnded: () => {
        // The last clip's end can still arrive after the next one is asked for.
        if (!started) return
        const to = neighbour(clips.length, state.index, 1, refused)
        step = 1
        if (to === null) set({ status: 'ended' })
        else show(to)
      },
      onRefused: (what) => {
        if (what === 'player') {
          clearTimeout(timer)
          set({ status: 'failed' })
          return
        }
        refused.add(state.index)
        pass()
      },
      onAutoplayBlocked: () => {
        if (state.muted) {
          // Not even muted (an iPhone saving power): it waits for a press.
          clearTimeout(timer)
          started = true
          set({ status: 'paused' })
          return
        }
        player?.mute()
        player?.play()
        set({ muted: true, soundBlocked: true })
      },
      // Pressed inside YouTube's own frame. Ours have already set `muted`.
      onMuted: (muted) => {
        if (muted === state.muted) return
        writeMuted(muted)
        set({ muted, soundBlocked: false })
      },
    },
  )

  return {
    go: (index) => {
      if (index === state.index || !clips[index]) return
      step = index > state.index ? 1 : -1
      show(index)
    },
    next: () => move(1),
    previous: () => move(-1),
    togglePlay: () => {
      if (state.status === 'playing') player?.pause()
      else if (state.status === 'paused' || state.status === 'ended') player?.play()
    },
    toggleMute: () => {
      const muted = !state.muted
      if (muted) player?.mute()
      else player?.unmute()
      writeMuted(muted)
      set({ muted, soundBlocked: false })
    },
    destroy: () => {
      clearTimeout(timer)
      release()
      player?.destroy()
      player = null
    },
  }
}

export type RollKey = 'next' | 'previous' | 'togglePlay'

/** What a key does in the viewer; null = leave it alone. Escape is the
 *  dialog's own. Space on a button stays that button's press. */
export function rollKey(key: string, onControl: boolean): RollKey | null {
  if (key === 'ArrowRight' || key === 'ArrowDown') return 'next'
  if (key === 'ArrowLeft' || key === 'ArrowUp') return 'previous'
  return key === ' ' && !onControl ? 'togglePlay' : null
}
