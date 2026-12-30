'use client'

import Link from 'next/link'

import type { HighlightPlayerCard } from '@/lib/highlights/types'

import { CARD, ClipFrame, COVER, Foot, NAME_LINK, Source, WORDS } from './clip-frame'
import { useOpenViewer } from './clip-viewer-context'
import { clipTitle, NO_VIDEO_COPY, playerCardLine, playerHighlightsHref, playerRoll, pointsLabel, type SideKey } from './highlights-ops'
import { PlayerPhoto } from './player-photo'

/**
 * One player on desktop: his clip on this side, or his photo when he has none.
 * The card opens the viewer on his clips, or YouTube; his name opens his
 * highlights. A video's card also gives its title and channel.
 */
export function PlayerCard({
  card,
  side,
  week,
  rank,
  note,
}: {
  card: HighlightPlayerCard
  side: SideKey
  /** The page's week. */
  week: number | null
  rank?: number
  note?: string
}) {
  const openViewer = useOpenViewer()
  const { player, clip } = card
  const roll = playerRoll(card)
  const video = side === 'videos'
  const href = playerHighlightsHref(player.id)
  const title = clip ? clipTitle(clip.title) : NO_VIDEO_COPY

  const words = (end: React.ReactNode) => (
    <>
      <p className="flex min-w-0 items-baseline gap-1.5 text-[13px] leading-[17px] tracking-[-0.01em]">
        {rank !== undefined && <span className="fs-num shrink-0 font-semibold text-n-6">{rank}</span>}
        <Link href={href} className={NAME_LINK}>
          {player.name}
        </Link>
      </p>
      {video && (
        <p className="line-clamp-2 min-h-[30px] text-[11px] font-medium leading-[15px] text-n-2" title={title}>
          {title}
        </p>
      )}
      <Foot start={playerCardLine(card, week)} points={pointsLabel(player.points)} end={video ? null : end} />
      {video && clip && <Source label={clip.sourceLabel} end={end} />}
      {note && <p className="text-[10px] font-medium leading-[14px] text-n-3">{note}</p>}
    </>
  )

  if (clip) {
    return (
      <ClipFrame clip={clip} onOpen={roll ? () => openViewer(roll.clips, roll.start) : undefined} playerId={player.id}>
        {words}
      </ClipFrame>
    )
  }
  return (
    <article className={CARD} data-player-card={player.id}>
      <Link href={href} aria-label={`${player.name}’s highlights`} tabIndex={-1} className={COVER} />
      <PlayerPhoto player={player} shape={video ? 'wide' : 'tall'} />
      <div className={WORDS}>{words(null)}</div>
    </article>
  )
}
