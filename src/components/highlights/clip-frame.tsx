'use client'

import { Icon } from '@/components/ui/icon'
import type { HighlightClip } from '@/lib/highlights/types'
import { cn } from '@/lib/utils'

import { ClipCover } from './clip-cover'
import { ClipThumb } from './clip-thumb'
import { sideOf } from './highlights-ops'
import { SoundButton } from './sound-button'
import { useHoverPlay } from './use-hover-play'

/** No border: the picture keeps the card's full width, and at 200px wide a
 *  reel's player is exactly YouTube's smallest. */
export const CARD =
  'relative flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-panel transition-shadow focus-within:shadow-hard-4 hover:shadow-hard-4'
export const WORDS = 'flex flex-1 flex-col gap-1 px-3 pb-2.5 pt-2'
export const COVER =
  'absolute inset-0 z-[1] rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent'
export const NAME_LINK =
  'relative z-[3] min-w-0 truncate font-semibold text-ink underline decoration-transparent underline-offset-2 transition-colors hover:decoration-current focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent'

/**
 * A desktop card around one clip: 9:16 for a reel, 16:9 for a video. With
 * `onOpen` the clip plays here: clicking opens the viewer, and resting on it
 * plays it, muted, where its picture is at least YouTube's 200 × 200 (a reel's
 * is; a video's is wide enough but not high enough). Without, it opens YouTube.
 *
 * The player sits above everything on the picture and lets the click through
 * to the button beneath, so nothing is ever drawn over it.
 */
export function ClipFrame({
  clip,
  onOpen,
  playerId,
  children,
}: {
  clip: HighlightClip
  onOpen?: () => void
  /** Whose card it is, on a player's card. */
  playerId?: string
  /** `end` is the YouTube arrow, or the mute button while it plays. */
  children: (end: React.ReactNode) => React.ReactNode
}) {
  const { state, hostRef, cardProps, toggleMute } = useHoverPlay(onOpen ? clip.youtubeId : null)
  const playing = state.phase === 'playing'
  return (
    <article
      className={CARD}
      data-clip-card={clip.youtubeId}
      data-clip-side={sideOf(clip)}
      data-player-card={playerId}
      data-hover-play={onOpen && state.phase}
      {...cardProps}
    >
      <ClipCover clip={clip} onOpen={onOpen} className={COVER} />
      <div className="relative">
        <ClipThumb clip={clip} shape={clip.isShort ? 'tall' : 'wide'} className="bg-surface-pressed" />
        {onOpen && (
          <div
            ref={hostRef}
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-0 z-[2] transition-opacity [&>iframe]:block [&>iframe]:size-full',
              playing ? 'bg-black opacity-100' : 'opacity-0',
            )}
          />
        )}
      </div>
      <div className={WORDS}>
        {children(
          !onOpen ? (
            <Icon name="arrow-up-right" size={11} className="shrink-0 text-n-6" />
          ) : playing ? (
            <SoundButton muted={state.muted} onClick={toggleMute} size="icon-sm" className="relative z-[3] -my-1 -mr-1 shrink-0" />
          ) : null,
        )}
      </div>
    </article>
  )
}

/** The card's facts. */
export function Foot({ start, points, end }: { start: React.ReactNode; points: string | null; end?: React.ReactNode }) {
  return (
    <div className="mt-auto flex h-4 items-center gap-2 text-[10px] font-medium leading-[14px] text-n-3">
      <span className="min-w-0 flex-1 truncate">{start}</span>
      {points && <span className="fs-num shrink-0 font-semibold text-ink">{points}</span>}
      {end}
    </div>
  )
}

/** A video's last line: the channel it came from. */
export function Source({ label, end }: { label: string; end: React.ReactNode }) {
  return (
    <div className="flex h-3.5 items-center gap-1.5 text-[10px] font-medium leading-[14px] text-n-6">
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {end}
    </div>
  )
}
