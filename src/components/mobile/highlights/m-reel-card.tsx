'use client'

import Link from 'next/link'

import { ClipThumb } from '@/components/highlights/clip-thumb'
import { useOpenViewer } from '@/components/highlights/clip-viewer-context'
import {
  clipContext,
  clipLinkLabel,
  clipPlayLabel,
  clipTitle,
  playerCardLine,
  playerHighlightsHref,
  playerRoll,
  pointsLabel,
} from '@/components/highlights/highlights-ops'
import { PlayerPhoto } from '@/components/highlights/player-photo'
import { MIcon } from '@/components/mobile/ui/m-icon'
import type { HighlightClip, HighlightPlayerCard } from '@/lib/highlights/types'
import { youTubeWatchUrl } from '@/utils/youtube'

const CARD =
  'relative flex h-full flex-col overflow-hidden rounded-2xl bg-m-b1 transition-transform duration-spring ease-spring active:scale-[0.98]'
const WORDS = 'flex flex-1 flex-col gap-0.5 px-2.5 pb-2.5 pt-2'
/** The one control that covers the whole card. */
const COVER = 'absolute inset-0 z-[1] rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent'
/** A 15px line with a taller touch area. */
const NAME = 'relative z-[2] min-w-0 truncate font-semibold text-m-t1 after:absolute after:inset-x-0 after:-inset-y-1.5'
const THUMB = 'bg-m-b3'

/** One clip that plays here, on the phone: a still. Tapping it opens the
 *  viewer. `linkPlayer={false}` on the player's own list. */
export function MClipReel({ clip, onOpen, linkPlayer = true }: { clip: HighlightClip; onOpen: () => void; linkPlayer?: boolean }) {
  const player = clip.featured
  return (
    <article className={CARD} data-reel-card={clip.youtubeId}>
      <button type="button" onClick={onOpen} aria-label={clipPlayLabel(clip)} className={COVER} />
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
        <Foot start={clipContext(clip) ?? clip.sourceLabel} points={pointsLabel(player?.points)} />
      </div>
    </article>
  )
}

/** One player: his clip when he has one (the viewer, or YouTube when it only
 *  plays there), else his photo. His name opens his highlights. */
export function MPlayerReel({ card, week, rank, note }: { card: HighlightPlayerCard; week: number | null; rank?: number; note?: string }) {
  const openViewer = useOpenViewer()
  const { player, clip } = card
  const roll = playerRoll(card)
  const href = playerHighlightsHref(player.id)
  return (
    <article className={CARD} data-player-card={player.id}>
      {clip && roll ? (
        <button type="button" onClick={() => openViewer(roll.clips, roll.start)} aria-label={clipPlayLabel(clip)} className={COVER} />
      ) : clip ? (
        <a href={youTubeWatchUrl(clip.youtubeId)} target="_blank" rel="noopener noreferrer" aria-label={clipLinkLabel(clip)} className={COVER} />
      ) : (
        <Link href={href} aria-label={`${player.name}’s highlights`} tabIndex={-1} className={COVER} />
      )}
      {clip ? <ClipThumb clip={clip} shape="tall" className={THUMB} /> : <PlayerPhoto player={player} className={THUMB} />}
      <div className={WORDS}>
        <p className="flex min-w-0 items-baseline gap-1.5 text-[13px] leading-[17px] tracking-[-0.01em]">
          {rank !== undefined && <span className="fs-num flex-none font-semibold text-m-t3">{rank}</span>}
          <Link href={href} className={NAME}>
            {player.name}
          </Link>
        </p>
        <p className="truncate text-[11px] font-medium leading-4 text-m-t3">{playerCardLine(card, week)}</p>
        <Foot
          start={note ?? null}
          points={pointsLabel(player.points)}
          end={clip && !roll ? <MIcon name="external" size={11} stroke={1.8} className="flex-none text-m-t3" /> : null}
        />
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
