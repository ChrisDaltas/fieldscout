'use client'

import * as DialogPrimitive from '@radix-ui/react-dialog'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import type { ViewerList } from '@/components/highlights/clip-viewer-context'
import { clipTitle, playerHighlightsHref, pointsLabel } from '@/components/highlights/highlights-ops'
import { returnFocus } from '@/components/highlights/hover-play'
import { SoundButton } from '@/components/highlights/sound-button'
import { useClipRoll } from '@/components/highlights/use-clip-roll'
import { MHeadshot } from '@/components/mobile/ui/m-headshot'
import { MIcon } from '@/components/mobile/ui/m-icon'
import { posLabel } from '@/components/mobile/ui/m-pos-chip'
import { Icon, type IconName } from '@/components/ui/icon'
import type { HighlightClip } from '@/lib/highlights/types'
import { cn } from '@/lib/utils'
import { usePlayerModalStore } from '@/stores/player-modal-store'

import { useBackCloses } from './viewer-back'
import { attachViewerSwipe } from './viewer-swipe'

/** A key on the black viewer: the same in light and dark. */
const KEY = 'bg-white/[.16] bg-key-fill text-white shadow-key-fill transition-[background-color,transform] active:scale-[0.97] active:bg-white/[.28] disabled:opacity-35'

/** The phone's viewer: full screen and black in both themes. */
export function MClipViewer({ list, onClose, playerLinks = true }: {
  list: ViewerList
  onClose: () => void
  /** Off on the public player page: they lead inside the app. */
  playerLinks?: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  const [opener] = useState(() => (typeof document === 'undefined' ? null : document.activeElement))
  const close = useBackCloses(onClose)
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black" />
        <DialogPrimitive.Content
          // A full-screen overlay: it needs no shadow.
          className="fixed inset-0 z-50 touch-none select-none overflow-hidden bg-black font-sans leading-[normal] text-white antialiased outline-none"
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            root.current?.focus()
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            if (opener instanceof HTMLElement && opener.isConnected) returnFocus(opener)
          }}
          aria-describedby={undefined}
          data-clip-viewer
        >
          <Viewer rootRef={root} list={list} onClose={close} onLeave={onClose} playerLinks={playerLinks} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/**
 * While a clip loads or plays, touches pass through YouTube's player to the
 * box under it, so a swipe works over the picture with nothing laid on top;
 * a tap there pauses. Stopped, the player takes its own touches.
 */
export function Viewer({
  rootRef: root,
  list,
  onClose,
  onLeave,
  playerLinks = true,
}: {
  rootRef: React.RefObject<HTMLDivElement | null>
  list: ViewerList
  onClose: () => void
  onLeave: () => void
  playerLinks?: boolean
}) {
  const roll = useClipRoll(list.clips, list.start)
  const { state, clip, count } = roll
  const stage = useRef<HTMLDivElement>(null)

  const latest = useRef({ roll, onClose })
  useEffect(() => {
    latest.current = { roll, onClose }
  })
  useEffect(() => {
    if (!root.current || !stage.current) return
    return attachViewerSwipe(
      root.current,
      stage.current,
      () => ({ first: !latest.current.roll.state.hasPrevious, last: !latest.current.roll.state.hasNext }),
      (swipe) => {
        if (swipe === 'close') latest.current.onClose()
        else latest.current.roll[swipe]()
      },
    )
  }, [root])

  const moving = state.status === 'playing' || state.status === 'loading'
  const play = state.status === 'ended' ? 'Play again' : moving ? 'Pause' : 'Play'
  return (
    <div
      ref={root}
      tabIndex={-1}
      onKeyDown={roll.onKeyDown}
      className="size-full pb-[max(12px,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] outline-none"
      data-roll-status={state.status}
    >
      <div ref={stage} className="flex size-full flex-col landscape:flex-row">
        <div
          className="flex min-h-[200px] min-w-[200px] flex-1 justify-center landscape:flex-none"
          onClick={() => state.status === 'playing' && roll.togglePlay()}
        >
          <div
            ref={roll.hostRef}
            className={cn(clip.isShort ? 'aspect-[9/16] h-full max-w-full' : 'aspect-video min-h-[200px] w-full self-center landscape:w-[54vw]', '[&>iframe]:block [&>iframe]:size-full', moving && '[&>iframe]:pointer-events-none')}
            data-viewer-player
          />
        </div>
        <div className="flex flex-none flex-col gap-2.5 px-4 pt-2.5 landscape:min-w-0 landscape:flex-1 landscape:justify-center">
          <div className="flex items-center gap-2 landscape:order-last">
            <RoundKey icon="arrow-prev" label="Previous clip" onClick={roll.previous} disabled={!state.hasPrevious} />
            <RoundKey icon={moving ? 'pause' : 'play'} label={play} onClick={roll.togglePlay} disabled={state.status === 'loading' || state.status === 'failed'} />
            <RoundKey icon="arrow-next" label="Next clip" onClick={roll.next} disabled={!state.hasNext} />
            <SoundButton
              muted={state.muted}
              onClick={roll.toggleMute}
              label={state.soundBlocked}
              variant={state.soundBlocked ? 'blue' : 'stroke'}
              size={state.soundBlocked ? 'default' : 'icon'}
              className={cn('ml-auto', state.soundBlocked ? 'h-10 text-[15px]' : cn(KEY, 'size-10 hover:bg-white/[.16]'))}
            />
            <RoundKey icon="close" label="Close" onClick={onClose} />
          </div>
          {state.status === 'failed' && (
            <p role="alert" className="rounded-message bg-white/[.12] px-3 py-2 text-[13px] font-medium">
              This clip couldn’t be played.
            </p>
          )}
          <About clip={clip} position={`${state.index + 1} of ${count}`} onClose={onClose} onLeave={onLeave} playerLinks={playerLinks} />
        </div>
      </div>
    </div>
  )
}

function RoundKey({ icon, label, onClick, disabled }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className={cn('flex size-10 flex-none items-center justify-center rounded-full', KEY)}>
      <Icon name={icon} size={18} />
    </button>
  )
}

/** Who and what the clip is. The height is the same for every clip, so the
 *  player above keeps its size. */
function About({
  clip,
  position,
  onClose,
  onLeave,
  playerLinks,
}: {
  clip: HighlightClip
  position: string
  onClose: () => void
  onLeave: () => void
  playerLinks: boolean
}) {
  const player = clip.featured
  // Opened from his own profile: it is right underneath, clips and all.
  const here = usePlayerModalStore((s) => s.target?.playerId === player?.id)
  const week = clip.week === null ? null : `Wk ${clip.week}`
  const points = pointsLabel(clip.featured?.points)
  const openProfile = () => {
    onClose()
    if (player && !here) usePlayerModalStore.getState().openPlayerView(player.id)
  }
  return (
    <div className="flex min-h-[84px] flex-col gap-2">
      {player && !playerLinks && (
        <div className="pl-1">
          <p className="truncate text-[17px] font-bold leading-5 tracking-[-0.02em]">{player.name}</p>
          <p className="truncate text-[12px] font-medium leading-4 text-white/70">
            {[posLabel(player.position), player.team, week, points].filter(Boolean).join(' · ')}
          </p>
        </div>
      )}
      {player && playerLinks && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openProfile}
            aria-label={`${player.name}’s profile`}
            className="flex min-w-0 flex-1 items-center gap-3 pl-1 text-left active:opacity-70"
            data-viewer-profile={player.id}
          >
            <MHeadshot
              player={{ id: player.id, full_name: player.name, position: player.position, team: player.team, headshot_url: player.headshotUrl }}
              size={36}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-1">
                <span className="truncate text-[17px] font-bold leading-5 tracking-[-0.02em]">{player.name}</span>
                <MIcon name="chevronRight" size={11} stroke={2.2} className="flex-none text-white/70" />
              </span>
              <span className="flex whitespace-pre text-[12px] font-medium leading-4 text-white/70">
                <span className="truncate">{[posLabel(player.position), player.team, week].filter(Boolean).join(' · ')}</span>
                {/* Never the part that is cut. */}
                {points && <span className="flex-none" data-viewer-points>{` · ${points}`}</span>}
              </span>
            </span>
          </button>
          {!here && (
            <Link
              href={playerHighlightsHref(player.id)}
              // Takes the viewer's own place in the history, so Back is the page.
              replace
              onClick={() => {
                usePlayerModalStore.getState().leavePlayerView()
                onLeave()
              }}
              className={cn('flex h-9 flex-none items-center rounded-pill px-3.5 text-[13px] font-semibold', KEY)}
            >
              His highlights
            </Link>
          )}
        </div>
      )}
      <div className="flex items-start gap-3">
        <DialogPrimitive.Title className="line-clamp-2 min-w-0 flex-1 text-[14px] font-medium leading-[18px] tracking-[-0.01em]">{clipTitle(clip.title)}</DialogPrimitive.Title>
        {/* Here, not among the buttons: Unmute needs that room. */}
        <p className="fs-num flex-none whitespace-nowrap text-[13px] font-semibold leading-[18px] text-white/70" aria-live="polite" data-viewer-position>
          {position}
        </p>
      </div>
      {!player && <p className="text-[12px] font-medium text-white/70">{[clip.sourceLabel, week].filter(Boolean).join(' · ')}</p>}
    </div>
  )
}
