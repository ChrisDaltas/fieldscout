'use client'

import { useOpenViewer } from '@/components/highlights/clip-viewer-context'
import { EMPTY_COPY, pagedClips, playableClips } from '@/components/highlights/highlights-ops'
import { MoreFooter } from '@/components/mobile/community/community-cards'
import type { useHighlightClips } from '@/hooks/use-highlights'

import { MClipCard } from './m-clip-card'
import { MHighlightsError } from './m-highlights-error'
import { MClipReel } from './m-reel-card'

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3'

/** One player's or team's clips: those that play here in a grid, then "More
 *  on YouTube". More load as the end comes near. */
export function MClipList({ read, linkPlayer }: { read: ReturnType<typeof useHighlightClips>; linkPlayer: boolean }) {
  const openViewer = useOpenViewer()
  if (!read.data) {
    return read.isError ? (
      <MHighlightsError error={read.error} retrying={read.isFetching} onRetry={() => void read.refetch()} />
    ) : (
      <GridSkeleton count={4} />
    )
  }
  const clips = pagedClips(read.data.pages)
  const reels = playableClips(clips)
  const onYouTube = clips.filter((c) => !c.playsHere)
  if (clips.length === 0 && !read.hasNextPage) {
    return (
      <p className="px-4 py-16 text-center text-[14px] font-medium text-m-t3" data-highlights-empty>
        No highlights yet. {EMPTY_COPY}
      </p>
    )
  }
  return (
    <>
      {reels.length > 0 && (
        <ul className={GRID} data-highlights-reels>
          {reels.map((clip, i) => (
            <li key={clip.youtubeId}>
              <MClipReel clip={clip} onOpen={() => openViewer(reels, i)} linkPlayer={linkPlayer} />
            </li>
          ))}
        </ul>
      )}
      {onYouTube.length > 0 && (
        <section className={reels.length > 0 ? 'mt-7' : undefined} data-highlights-youtube>
          <h3 className="mb-1 text-[18px] font-bold leading-[22px] tracking-[-0.02em]">More on YouTube</h3>
          <ul>
            {onYouTube.map((clip) => (
              <li key={clip.youtubeId}>
                <MClipCard clip={clip} layout="row" linkPlayer={linkPlayer} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <MoreFooter
        read={read}
        auto
        errorLabel="Couldn’t load more highlights."
        nothingShown={clips.length === 0}
        skeleton={
          <div className="mt-3">
            <GridSkeleton count={2} />
          </div>
        }
      />
    </>
  )
}

function GridSkeleton({ count }: { count: number }) {
  return (
    <div className={GRID} aria-busy="true" aria-label="Loading highlights" data-highlights-loading>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="block aspect-[9/14] animate-pulse rounded-2xl bg-m-b1" />
      ))}
    </div>
  )
}
