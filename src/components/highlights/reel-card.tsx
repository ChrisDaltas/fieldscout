'use client'

import Link from 'next/link'

import { PlayerAvatarImage } from '@/components/players/player-image'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Icon } from '@/components/ui/icon'
import type { HighlightClip, HighlightPlayer, HighlightPlayerCard } from '@/lib/highlights/types'
import { cn } from '@/lib/utils'
import { youTubeWatchUrl } from '@/utils/youtube'

import { ClipThumb } from './clip-thumb'
import { useOpenViewer } from './clip-viewer-context'
import { clipContext, clipLinkLabel, clipPlayLabel, clipTitle, playerCardLine, playerHighlightsHref, playerRoll, pointsLabel } from './highlights-ops'
import { SoundButton } from './sound-button'
import { useHoverPlay } from './use-hover-play'

/** The edge is on the words, not the picture, which keeps its full width: at
 *  200px wide the player is exactly YouTube's smallest. */
const CARD =
  'relative flex h-full flex-col overflow-hidden rounded-xl bg-white transition-shadow focus-within:shadow-hard-4 hover:shadow-hard-4'
const WORDS = 'flex flex-1 flex-col gap-1 rounded-b-xl border border-t-0 border-n-4 px-[11px] pb-[9px] pt-2'
/** The one control that covers the whole card. */
const COVER =
  'absolute inset-0 z-[1] rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent'
const NAME_LINK =
  'relative z-[3] min-w-0 truncate font-semibold text-ink underline decoration-transparent underline-offset-2 transition-colors hover:decoration-current focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent'

/**
 * A 9:16 card whose clip plays here: resting on it plays it, muted; clicking
 * opens the viewer. The player sits above everything on the picture and lets
 * the click through to the button beneath, so nothing is ever drawn over it.
 */
function ReelFrame({
  clip,
  onOpen,
  children,
}: {
  clip: HighlightClip
  onOpen: () => void
  children: (sound: React.ReactNode) => React.ReactNode
}) {
  const { state, hostRef, cardProps, toggleMute } = useHoverPlay(clip.youtubeId)
  const playing = state.phase === 'playing'
  return (
    <article className={CARD} data-reel-card={clip.youtubeId} data-hover-play={state.phase} {...cardProps}>
      <button type="button" onClick={onOpen} aria-label={clipPlayLabel(clip)} className={COVER} />
      <div className="relative">
        <ClipThumb clip={clip} shape="tall" className="bg-surface-pressed" />
        <div
          ref={hostRef}
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 z-[2] transition-opacity [&>iframe]:block [&>iframe]:size-full',
            playing ? 'bg-black opacity-100' : 'opacity-0',
          )}
        />
      </div>
      <div className={WORDS}>
        {children(
          playing ? (
            <SoundButton muted={state.muted} onClick={toggleMute} size="icon-sm" className="relative z-[3] -my-1 -mr-1 shrink-0" />
          ) : null,
        )}
      </div>
    </article>
  )
}

/** One clip that plays here. `linkPlayer={false}` on the player's own list. */
export function ClipReelCard({ clip, onOpen, linkPlayer = true }: { clip: HighlightClip; onOpen: () => void; linkPlayer?: boolean }) {
  const points = pointsLabel(clip.featured?.points)
  const context = clipContext(clip)
  const title = clipTitle(clip.title)
  return (
    <ReelFrame clip={clip} onOpen={onOpen}>
      {(sound) => (
        <>
          <h3 className="line-clamp-2 min-h-8 text-[12px] font-semibold leading-4 tracking-[-0.01em] text-ink" title={title}>
            {title}
          </h3>
          {clip.featured && (
            <p className="flex text-[11px] leading-[15px]">
              {linkPlayer ? (
                <Link href={playerHighlightsHref(clip.featured.id)} className={NAME_LINK}>
                  {clip.featured.name}
                </Link>
              ) : (
                <span className="truncate font-semibold text-ink">{clip.featured.name}</span>
              )}
            </p>
          )}
          <Foot start={context ?? clip.sourceLabel} points={points} end={sound} />
        </>
      )}
    </ReelFrame>
  )
}

/**
 * One player: his clip on a 9:16 card, playing here when it can, else opening
 * YouTube; his photo when he has none. The card opens the viewer on his
 * clips; his name opens his highlights.
 */
export function PlayerReelCard({
  card,
  week,
  rank,
  note,
}: {
  card: HighlightPlayerCard
  /** The page's week. */
  week: number | null
  rank?: number
  note?: string
}) {
  const openViewer = useOpenViewer()
  const { player, clip } = card
  const roll = playerRoll(card)
  const body = (end: React.ReactNode) => <PlayerBody player={player} line={playerCardLine(card, week)} rank={rank} note={note} end={end} />

  if (clip && roll) {
    return (
      <ReelFrame clip={clip} onOpen={() => openViewer(roll.clips, roll.start)}>
        {body}
      </ReelFrame>
    )
  }
  return (
    <article className={CARD} data-player-card={player.id}>
      {clip ? (
        <a href={youTubeWatchUrl(clip.youtubeId)} target="_blank" rel="noopener noreferrer" aria-label={clipLinkLabel(clip)} className={COVER} />
      ) : (
        <Link href={playerHighlightsHref(player.id)} aria-label={`${player.name}’s highlights`} tabIndex={-1} className={COVER} />
      )}
      {clip ? <ClipThumb clip={clip} shape="tall" className="bg-surface-pressed" /> : <PlayerPhoto player={player} />}
      <div className={WORDS}>
        {body(clip ? <Icon name="arrow-up-right" size={11} className="shrink-0 text-n-6" /> : null)}
      </div>
    </article>
  )
}

function PlayerPhoto({ player }: { player: HighlightPlayer }) {
  return (
    <Avatar className="aspect-[9/16] h-auto w-full rounded-none bg-surface-control">
      <PlayerAvatarImage
        player={{ id: player.id, position: player.position, team: player.team, headshot_url: player.headshotUrl }}
        className="object-contain object-bottom"
      />
      <AvatarFallback className="rounded-none text-[28px] font-semibold text-n-6">
        {player.name
          .split(/\s+/u)
          .slice(0, 2)
          .map((w) => w[0])
          .join('')}
      </AvatarFallback>
    </Avatar>
  )
}

function PlayerBody({
  player,
  line,
  rank,
  note,
  end,
}: {
  player: HighlightPlayer
  line: string
  rank?: number
  note?: string
  end: React.ReactNode
}) {
  return (
    <>
      <p className="flex min-w-0 items-baseline gap-1.5 text-[13px] leading-[17px] tracking-[-0.01em]">
        {rank !== undefined && <span className="fs-num shrink-0 font-semibold text-n-6">{rank}</span>}
        <Link href={playerHighlightsHref(player.id)} className={NAME_LINK}>
          {player.name}
        </Link>
      </p>
      <Foot start={line} points={pointsLabel(player.points)} end={end} />
      {note && <p className="text-[10px] font-medium leading-[14px] text-n-3">{note}</p>}
    </>
  )
}

/** The card's last line; `end` is the mute button while it plays. */
function Foot({ start, points, end }: { start: string; points: string | null; end: React.ReactNode }) {
  return (
    <div className="mt-auto flex h-4 items-center gap-2 text-[10px] font-medium leading-[14px] text-n-3">
      <span className="min-w-0 flex-1 truncate">{start}</span>
      {points && <span className="fs-num shrink-0 font-semibold text-ink">{points}</span>}
      {end}
    </div>
  )
}
