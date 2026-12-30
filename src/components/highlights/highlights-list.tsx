'use client'

import { useId } from 'react'

import { useGoBack } from '@/components/mobile/ui/back-nav'
import { PlayerFace, PlayerLink } from '@/components/players/player-link'
import { PositionBadge } from '@/components/players/position-badge'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { type HighlightClipsRead, type HighlightsTarget, useHighlightClips } from '@/hooks/use-highlights'
import type { HighlightPlayer } from '@/lib/highlights/types'
import { getNflTeam } from '@/lib/nfl-teams'

import { ClipCard } from './clip-card'
import { useRowOpener } from './clip-viewer-context'
import { type ClipGroup, clipGroups, clipsState, EMPTY_COPY, ERROR_COPY, errorMessage, HIGHLIGHTS_HREF, type SideKey, teamFullName } from './highlights-ops'
import { ClipSkeletons } from './highlights-hub'
import { HighlightsError } from './highlights-notice'
import { TeamLogo } from './team-logo'

/** 200px is YouTube's smallest player, which a reel's card holds while a mouse
 *  rests on it. A touch phone never plays one in the card, so two fit in a row. */
const GRID: Record<SideKey, string> = {
  reels: 'grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5 max-sm:[@media(hover:none)]:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]',
  videos: 'grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3',
}

/** Every clip of one player or one team on desktop: Videos and Reels, each a
 *  page at a time, with a rookie's College videos between them. */
export function HighlightsListView({ target }: { target: HighlightsTarget }) {
  const goBack = useGoBack()
  const read = useHighlightClips(target)
  const player = (read.videos.data ?? read.reels.data)?.pages[0]?.player ?? null

  return (
    <div>
      <Button size="sm" onClick={() => goBack(HIGHLIGHTS_HREF)} data-page-back>
        <Icon name="arrow-prev" /> Back
      </Button>
      <div className="mb-5 mt-4 flex min-h-14 items-center gap-3.5">
        {target.kind === 'team' ? (
          <TeamHeading abbr={target.abbr} />
        ) : player ? (
          <PlayerHeading player={player} />
        ) : clipsState(read) === 'loading' ? (
          <>
            <Skeleton className="size-14 rounded-pill bg-surface-control" />
            <Skeleton className="h-6 w-48 rounded-md bg-surface-control" />
          </>
        ) : (
          <h2 className="text-h4 text-ink">Player highlights</h2>
        )}
      </div>
      <HighlightClips read={read} linkPlayer={target.kind === 'team'} />
    </div>
  )
}

/** The clips themselves, for a page that already says whose they are. Needs a
 *  `ClipViewerProvider` above it. */
export function HighlightClips({ read, linkPlayer }: { read: HighlightClipsRead; linkPlayer: boolean }) {
  const state = clipsState(read)
  if (state === 'loading') {
    return (
      <div className={GRID.videos} aria-busy="true" aria-label="Loading highlights" data-highlights-loading>
        <ClipSkeletons side="videos" count={8} />
      </div>
    )
  }
  if (state === 'failed') {
    return (
      <HighlightsError
        title={ERROR_COPY}
        detail={errorMessage(read.videos.error)}
        retrying={read.videos.isFetching || read.reels.isFetching}
        onRetry={() => void Promise.all([read.videos.refetch(), read.reels.refetch()])}
      />
    )
  }
  const groups = clipGroups(read)
  if (groups.length === 0) {
    return (
      <p className="py-10 text-center text-[13px] font-medium text-n-3" data-highlights-empty>
        No highlights yet. {EMPTY_COPY}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-8">
      {groups.map((group) => (
        <Group key={group.group} {...group} linkPlayer={linkPlayer} />
      ))}
    </div>
  )
}

function Group({ group, side, title, read, clips, linkPlayer }: ClipGroup<HighlightClipsRead[SideKey]> & { linkPlayer: boolean }) {
  const headingId = useId()
  const opener = useRowOpener(clips)
  return (
    <section aria-labelledby={headingId} data-highlights-group={group}>
      <h3 id={headingId} className="mb-2.5 text-h5 text-ink">
        {title}
      </h3>
      {clips.length > 0 && (
        <ul className={GRID[side]}>
          {clips.map((clip) => (
            <li key={clip.youtubeId}>
              <ClipCard clip={clip} onOpen={opener(clip)} linkPlayer={linkPlayer} />
            </li>
          ))}
        </ul>
      )}
      {!read ? null : !read.data ? (
        <HighlightsError title={`Couldn’t load ${side}.`} detail={errorMessage(read.error)} retrying={read.isFetching} onRetry={() => void read.refetch()} />
      ) : read.isFetchNextPageError ? (
        <div className="mt-5">
          <HighlightsError
            title={`Couldn’t load more ${side}.`}
            detail={errorMessage(read.error)}
            retrying={read.isFetchingNextPage}
            onRetry={() => void read.fetchNextPage()}
          />
        </div>
      ) : (
        read.hasNextPage && (
          <div className="mt-5 flex justify-center">
            <Button size="md" onClick={() => void read.fetchNextPage()} disabled={read.isFetchingNextPage}>
              {read.isFetchingNextPage ? 'Loading…' : `Load more ${side}`}
            </Button>
          </div>
        )
      )}
    </section>
  )
}

/** His name and photo are the app's normal player link (the small card). */
function PlayerHeading({ player }: { player: HighlightPlayer }) {
  const team = getNflTeam(player.team)
  return (
    <>
      <PlayerFace
        playerId={player.id}
        name={player.name}
        position={player.position}
        team={player.team}
        headshotUrl={player.headshotUrl}
        size={56}
      />
      <div className="min-w-0">
        <h2 className="flex min-w-0 text-h4 text-ink">
          <PlayerLink playerId={player.id} name={player.name} />
        </h2>
        <p className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-n-3">
          <PositionBadge position={player.position} />
          {team ? teamFullName(team) : player.team}
        </p>
      </div>
    </>
  )
}

function TeamHeading({ abbr }: { abbr: string }) {
  const team = getNflTeam(abbr)
  return (
    <>
      <TeamLogo abbr={abbr} className="size-14" />
      <h2 className="text-h4 text-ink">{team ? teamFullName(team) : abbr}</h2>
    </>
  )
}
