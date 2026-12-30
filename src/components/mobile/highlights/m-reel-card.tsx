'use client'

import Link from 'next/link'

import { ClipCover } from '@/components/highlights/clip-cover'
import { ClipThumb } from '@/components/highlights/clip-thumb'
import { useOpenViewer } from '@/components/highlights/clip-viewer-context'
import {
  clipContext,
  clipTitle,
  NO_VIDEO_COPY,
  playerCardLine,
  playerHighlightsHref,
  playerRoll,
  pointsLabel,
  type SideKey,
  sideOf,
} from '@/components/highlights/highlights-ops'
import { PlayerPhoto } from '@/components/highlights/player-photo'
import { MIcon } from '@/components/mobile/ui/m-icon'
import type { HighlightClip, HighlightPlayerCard } from '@/lib/highlights/types'

const CARD =
  'relative flex h-full flex-col overflow-hidden rounded-2xl bg-m-b1 transition-transform duration-spring ease-spring active:scale-[0.98]'
const WORDS = 'flex flex-1 flex-col gap-0.5 px-2.5 pb-2.5 pt-2'
/** The one control that covers the whole card. */
const COVER = 'absolute inset-0 z-[1] rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent'
/** A 15px line with a taller touch area. */
const NAME = 'relative z-[2] min-w-0 truncate font-semibold text-m-t1 after:absolute after:inset-x-0 after:-inset-y-1.5'
const THUMB = 'bg-m-b3'
const EXTERNAL = <MIcon name="external" size={11} stroke={1.8} className="flex-none text-m-t3" />

/** One reel on the phone: a still. Tapping it opens the viewer, or YouTube
 *  without `onOpen`. `linkPlayer={false}` on the player's own list. */
export function MClipReel({ clip, onOpen, linkPlayer = true }: { clip: HighlightClip; onOpen?: () => void; linkPlayer?: boolean }) {
  const player = clip.featured
  return (
    <article className={CARD} data-clip-card={clip.youtubeId} data-clip-side={sideOf(clip)}>
      <ClipCover clip={clip} onOpen={onOpen} className={COVER} />
      <ClipThumb clip={clip} shape="tall" className={THUMB} />
      <div className={WORDS}>
        <h3 className="line-clamp-2 min-h-[34px] text-[13px] font-semibold leading-[17px] tracking-[-0.01em] text-m-t1">{clipTitle(clip.title)}</h3>
        {player && (
          <p className="flex text-[12px] leading-4">
            {linkPlayer ? (
              <Link href={playerHighlightsHref(player.id)} className={NAME}>
                {player.name}
              </Link>
            ) : (
              <span className="truncate font-semibold text-m-t1">{player.name}</span>
            )}
          </p>
        )}
        <Foot start={clipContext(clip) ?? clip.sourceLabel} points={pointsLabel(player?.points)} end={onOpen ? null : EXTERNAL} />
      </div>
    </article>
  )
}

/** One player: his clip on this side when he has one (the viewer, or YouTube
 *  when it only plays there), else his photo. His name opens his highlights.
 *  A video's card also gives its title and channel. */
export function MPlayerCard({
  card,
  side,
  week,
  rank,
  note,
}: {
  card: HighlightPlayerCard
  side: SideKey
  week: number | null
  rank?: number
  note?: string
}) {
  const openViewer = useOpenViewer()
  const { player, clip } = card
  const roll = playerRoll(card)
  const href = playerHighlightsHref(player.id)
  const video = side === 'videos'
  const points = pointsLabel(player.points)
  const shape = video ? 'wide' : 'tall'
  const end = clip && !roll ? EXTERNAL : null
  return (
    <article className={CARD} data-player-card={player.id} data-clip-card={clip?.youtubeId} data-clip-side={clip ? sideOf(clip) : undefined}>
      {clip ? (
        <ClipCover clip={clip} onOpen={roll ? () => openViewer(roll.clips, roll.start) : undefined} className={COVER} />
      ) : (
        <Link href={href} aria-label={`${player.name}’s highlights`} tabIndex={-1} className={COVER} />
      )}
      {clip ? <ClipThumb clip={clip} shape={shape} className={THUMB} /> : <PlayerPhoto player={player} shape={shape} className={THUMB} />}
      <div className={WORDS}>
        <p className="flex min-w-0 items-baseline gap-1.5 text-[13px] leading-[17px] tracking-[-0.01em]">
          {rank !== undefined && <span className="fs-num flex-none font-semibold text-m-t3">{rank}</span>}
          <Link href={href} className={NAME}>
            {player.name}
          </Link>
        </p>
        {video ? (
          <>
            <p className="line-clamp-2 min-h-[32px] text-[12px] font-medium leading-4 text-m-t2">{clip ? clipTitle(clip.title) : NO_VIDEO_COPY}</p>
            <p className="flex items-center gap-2 text-[12px] font-medium leading-4 text-m-t3">
              <span className="min-w-0 flex-1 truncate">{playerCardLine(card, week)}</span>
              {points && <span className="fs-num flex-none font-semibold text-m-t1">{points}</span>}
            </p>
            {clip && (
              <p className="flex items-center gap-1 text-[12px] font-medium leading-4 text-m-t3">
                <span className="min-w-0 truncate">{clip.sourceLabel}</span>
                {end}
              </p>
            )}
            {note && <p className="text-[12px] font-medium leading-4 text-m-t3">{note}</p>}
          </>
        ) : (
          <>
            <p className="truncate text-[11px] font-medium leading-4 text-m-t3">{playerCardLine(card, week)}</p>
            <Foot start={note ?? null} points={points} end={end} />
          </>
        )}
      </div>
    </article>
  )
}

function Foot({ start, points, end }: { start: string | null; points: string | null; end?: React.ReactNode }) {
  if (!start && !points && !end) return null
  return (
    <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 text-[12px] font-medium leading-4 text-m-t3">
      {points && <span className="fs-num flex-none font-semibold text-m-t1">{points}</span>}
      {start && <span className="min-w-0 truncate">{start}</span>}
      {end}
    </div>
  )
}
