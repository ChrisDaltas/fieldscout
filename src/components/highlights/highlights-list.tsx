'use client'

import { useGoBack } from '@/components/mobile/ui/back-nav'
import { PlayerFace, PlayerLink } from '@/components/players/player-link'
import { PositionBadge } from '@/components/players/position-badge'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { useHighlightClips, type HighlightsTarget } from '@/hooks/use-highlights'
import type { HighlightPlayer } from '@/lib/highlights/types'
import { getNflTeam } from '@/lib/nfl-teams'

import { ClipCard } from './clip-card'
import { useOpenViewer } from './clip-viewer-context'
import { EMPTY_COPY, ERROR_COPY, errorMessage, HIGHLIGHTS_HREF, pagedClips, playableClips, teamFullName } from './highlights-ops'
import { ReelSkeletons } from './highlights-hub'
import { HighlightsError } from './highlights-notice'
import { ClipReelCard } from './reel-card'
import { TeamLogo } from './team-logo'

/** 200px is YouTube's smallest player, which a card holds while a mouse rests
 *  on it. A touch phone never plays one in the card, so two fit in a row. */
const REELS =
  'grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5 max-sm:[@media(hover:none)]:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]'
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3'

/** Every clip of one player or one team on desktop, a page at a time: those
 *  that play here, which the viewer rolls through, then "More on YouTube". */
export function HighlightsListView({ target }: { target: HighlightsTarget }) {
  const goBack = useGoBack()
  const read = useHighlightClips(target)
  const player = read.data?.pages[0]?.player ?? null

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
        ) : read.isPending ? (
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
export function HighlightClips({ read, linkPlayer }: { read: ReturnType<typeof useHighlightClips>; linkPlayer: boolean }) {
  const clips = read.data ? pagedClips(read.data.pages) : []
  const reels = playableClips(clips)
  const onYouTube = clips.filter((c) => !c.playsHere)
  const openViewer = useOpenViewer()

  return (
    <div>
      {!read.data ? (
        read.isError ? (
          <HighlightsError
            title={ERROR_COPY}
            detail={errorMessage(read.error)}
            retrying={read.isFetching}
            onRetry={() => void read.refetch()}
          />
        ) : (
          <div className={REELS} aria-busy="true" aria-label="Loading highlights" data-highlights-loading>
            <ReelSkeletons count={5} />
          </div>
        )
      ) : (
        <>
          {clips.length === 0 && !read.hasNextPage ? (
            <p className="py-10 text-center text-[13px] font-medium text-n-3" data-highlights-empty>
              No highlights yet. {EMPTY_COPY}
            </p>
          ) : (
            <>
              {reels.length > 0 && (
                <ul className={REELS} data-highlights-reels>
                  {reels.map((clip, i) => (
                    <li key={clip.youtubeId}>
                      <ClipReelCard clip={clip} onOpen={() => openViewer(reels, i)} linkPlayer={linkPlayer} />
                    </li>
                  ))}
                </ul>
              )}
              {onYouTube.length > 0 && (
                <section className={reels.length > 0 ? 'mt-8' : undefined} data-highlights-youtube>
                  <h3 className="mb-2.5 text-h5 text-ink">More on YouTube</h3>
                  <ul className={GRID}>
                    {onYouTube.map((clip) => (
                      <li key={clip.youtubeId}>
                        <ClipCard clip={clip} linkPlayer={linkPlayer} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
          {read.isFetchNextPageError ? (
            <div className="mt-5">
              <HighlightsError
                title="Couldn’t load more highlights."
                detail={errorMessage(read.error)}
                retrying={read.isFetchingNextPage}
                onRetry={() => void read.fetchNextPage()}
              />
            </div>
          ) : (
            read.hasNextPage && (
              <div className="mt-5 flex justify-center">
                <Button size="md" onClick={() => void read.fetchNextPage()} disabled={read.isFetchingNextPage}>
                  {read.isFetchingNextPage ? 'Loading…' : 'Load more'}
                </Button>
              </div>
            )
          )}
        </>
      )}
    </div>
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
