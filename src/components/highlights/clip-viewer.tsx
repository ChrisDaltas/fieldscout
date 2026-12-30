'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { PlayerFace, PlayerLink } from '@/components/players/player-link'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Icon } from '@/components/ui/icon'
import type { HighlightClip } from '@/lib/highlights/types'
import { cn } from '@/lib/utils'
import { usePlayerModalStore } from '@/stores/player-modal-store'

import { ClipThumb } from './clip-thumb'
import type { ViewerList } from './clip-viewer-context'
import { clipContext, clipTitle, durationLabel, playerHighlightsHref, pointsLabel } from './highlights-ops'
import { returnFocus } from './hover-play'
import { SoundButton } from './sound-button'
import { useClipRoll } from './use-clip-roll'

/** The desktop viewer: the clip large on the left, who it is and what's next
 *  on the right. A modal, so it floats and keeps its shadow. */
export function ClipViewer({ list, onClose, playerLinks = true }: {
  list: ViewerList
  onClose: () => void
  /** Off on his own page, which already is where these lead, and where a
   *  signed-out visitor would only meet a sign-in. */
  playerLinks?: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  const [opener] = useState(() => (typeof document === 'undefined' ? null : document.activeElement))
  const wide = !list.clips[list.start]?.isShort
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hideClose
        className={cn('flex w-auto max-w-[calc(100vw-48px)] gap-0 overflow-hidden p-0 outline-none', !wide && 'h-[min(88vh,800px)]')}
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          root.current?.focus()
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          if (opener instanceof HTMLElement && opener.isConnected) returnFocus(opener)
        }}
        data-clip-viewer
      >
        <Viewer rootRef={root} list={list} onClose={onClose} playerLinks={playerLinks} />
      </DialogContent>
    </Dialog>
  )
}

/** `rootRef` holds everything and takes the focus, so the keys work wherever
 *  the focus is. */
function Viewer({
  rootRef: root,
  list,
  onClose,
  playerLinks,
}: {
  rootRef: React.RefObject<HTMLDivElement | null>
  list: ViewerList
  onClose: () => void
  playerLinks: boolean
}) {
  const roll = useClipRoll(list.clips, list.start)
  const { state, clip, count } = roll
  // A list is all videos or all reels, so the box keeps one shape.
  const wide = !clip.isShort

  // A click on the video puts the keyboard inside YouTube's frame, where the
  // arrows and Escape would do nothing. Take it back.
  const { hostRef } = roll
  useEffect(() => {
    const onBlur = () =>
      setTimeout(() => {
        if (hostRef.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true })
      })
    window.addEventListener('blur', onBlur)
    return () => window.removeEventListener('blur', onBlur)
  }, [hostRef, root])

  const stopped = state.status === 'paused' || state.status === 'ended'
  return (
    <div ref={root} tabIndex={-1} className="flex min-h-0 min-w-0 outline-none" onKeyDown={roll.onKeyDown} data-roll-status={state.status}>
      <div
        ref={roll.hostRef}
        className={cn(
          'shrink-0 bg-black [&>iframe]:block [&>iframe]:size-full',
          // 356px wide is 200px high, YouTube's smallest; 388px is the margins and the column beside it.
          wide ? 'aspect-video w-[min(calc(100vw-388px),calc(88vh*16/9),960px)] min-w-[356px]' : 'aspect-[9/16] h-full min-w-[200px]',
        )}
        data-viewer-player
      />
      {/* Beside a 16:9 clip the column takes the clip's height, never adds to it. */}
      <div className={cn('w-[340px] min-w-0', wide && 'relative')}>
        <div className={cn('flex flex-col', wide ? 'absolute inset-0 overflow-y-auto' : 'h-full')}>
          <div className="flex flex-col gap-3 border-b border-n-4 px-5 pb-4 pt-3">
            <div className="flex items-center justify-between">
              <p className="fs-num text-[11px] font-semibold text-n-3" aria-live="polite" data-viewer-position>
                {state.index + 1} of {count}
              </p>
              <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Close" className="-mr-1.5">
                <Icon name="close" />
              </Button>
            </div>
            <About clip={clip} onLeave={onClose} playerLinks={playerLinks} />
            <div className="flex items-center gap-1.5">
              <Button size="icon" onClick={roll.previous} disabled={!state.hasPrevious} aria-label="Previous clip">
                <Icon name="arrow-prev" />
              </Button>
              <Button size="default" onClick={roll.togglePlay} disabled={state.status === 'loading' || state.status === 'failed'} className="w-24">
                {state.status === 'ended' ? 'Play again' : stopped ? 'Play' : 'Pause'}
              </Button>
              <Button size="icon" onClick={roll.next} disabled={!state.hasNext} aria-label="Next clip">
                <Icon name="arrow-next" />
              </Button>
              <SoundButton
                muted={state.muted}
                onClick={roll.toggleMute}
                label={state.soundBlocked}
                variant={state.soundBlocked ? 'blue' : 'stroke'}
                size={state.soundBlocked ? 'default' : 'icon'}
                className="ml-auto"
              />
            </div>
            {state.status === 'failed' && (
              <p role="alert" className="flex items-center gap-2 rounded-message bg-negative-soft px-3 py-2 text-[11px] font-medium text-ink">
                <Icon name="info-circle" size={14} className="shrink-0 text-negative-strong" />
                This clip couldn’t be played.
              </p>
            )}
          </div>
          {count > 1 && <UpNext clips={list.clips} index={state.index} onGo={roll.go} />}
        </div>
      </div>
    </div>
  )
}

/** Who and what the clip is. Both links close the viewer. The player's name
 *  keeps its click to itself, so it is caught on the way down, and the close
 *  waits until his card has opened. The height holds the buttons below still
 *  as the clips change. */
function About({ clip, onLeave, playerLinks }: { clip: HighlightClip; onLeave: () => void; playerLinks: boolean }) {
  const player = clip.featured
  const facts = [
    player ? [player.position, player.team].filter(Boolean).join(' · ') : null,
    clip.week === null ? null : `Week ${clip.week}`,
    pointsLabel(player?.points),
  ].filter(Boolean)
  const title = clipTitle(clip.title)
  return (
    <div className="flex min-h-[110px] flex-col gap-2.5">
      {player && !playerLinks && (
        <div>
          <p className="truncate text-[15px] font-bold leading-[19px] tracking-[-0.02em] text-ink">{player.name}</p>
          <p className="fs-num truncate text-[11px] font-medium leading-4 text-n-3">{facts.join(' · ')}</p>
        </div>
      )}
      {player && playerLinks && (
        <div className="flex items-center gap-2.5" onClickCapture={() => setTimeout(onLeave)}>
          <PlayerFace playerId={player.id} name={player.name} position={player.position} team={player.team} headshotUrl={player.headshotUrl} size={40} />
          <div className="min-w-0 flex-1">
            <p className="flex text-[15px] font-bold leading-[19px] tracking-[-0.02em] text-ink">
              <PlayerLink playerId={player.id} name={player.name} />
            </p>
            <p className="fs-num truncate text-[11px] font-medium leading-4 text-n-3">{facts.join(' · ')}</p>
          </div>
        </div>
      )}
      <DialogTitle className="line-clamp-2 min-h-[34px] text-[13px] font-semibold leading-[17px] tracking-[-0.01em]">{title}</DialogTitle>
      <DialogDescription className="flex items-center gap-2 text-[11px] leading-4">
        <span className="min-w-0 truncate">{player ? clip.sourceLabel : [clip.sourceLabel, ...facts].join(' · ')}</span>
        {player && playerLinks && (
          <Link
            href={playerHighlightsHref(player.id)}
            onClick={() => {
              usePlayerModalStore.getState().leavePlayerView()
              onLeave()
            }}
            className="ml-auto shrink-0 font-semibold text-accent-strong underline decoration-transparent underline-offset-2 transition-colors hover:decoration-current"
          >
            All his highlights
          </Link>
        )}
      </DialogDescription>
    </div>
  )
}

function UpNext({ clips, index, onGo }: { clips: readonly HighlightClip[]; index: number; onGo: (index: number) => void }) {
  const listRef = useRef<HTMLOListElement>(null)
  useEffect(() => {
    listRef.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index])
  return (
    <ol ref={listRef} aria-label="Clips in this row" className="min-h-0 flex-1 overflow-y-auto p-2" data-viewer-list>
      {clips.map((clip, i) => {
        const current = i === index
        const line = [clip.featured?.name, clipContext(clip)].filter(Boolean).join(' · ') || clip.sourceLabel
        return (
          <li key={clip.youtubeId}>
            <button
              type="button"
              onClick={() => onGo(i)}
              aria-current={current ? 'true' : undefined}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
                current ? 'bg-accent-soft' : 'hover:bg-surface-hover',
              )}
            >
              <ClipThumb clip={{ ...clip, durationSeconds: null }} shape={clip.isShort ? 'tall' : 'wide'} mark={false} className={cn('shrink-0 rounded bg-surface-pressed', clip.isShort ? 'w-9' : 'w-16')} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[11px] font-semibold leading-[15px] text-ink">{clipTitle(clip.title)}</span>
                <span className="block truncate text-[10px] font-medium leading-[14px] text-n-3">{line}</span>
              </span>
              <span className="fs-num shrink-0 text-[10px] font-medium text-n-6">{durationLabel(clip.durationSeconds)}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
