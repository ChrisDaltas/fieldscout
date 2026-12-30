'use client'

import { useId } from 'react'

import { useRowOpener } from '@/components/highlights/clip-viewer-context'
import { type ClipGroup, clipGroups, clipsState, EMPTY_COPY, type SideKey } from '@/components/highlights/highlights-ops'
import { MoreFooter } from '@/components/mobile/community/community-cards'
import type { HighlightClipsRead } from '@/hooks/use-highlights'
import { cn } from '@/lib/utils'

import { MClipCard } from './m-clip-card'
import { MHighlightsError } from './m-highlights-error'
import { MClipReel } from './m-reel-card'

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3'

/** One player's or team's clips: Videos, a rookie's College videos, then Reels
 *  in a grid; Videos and Reels a page at a time. The last group loads more by itself; Videos above Reels waits for a
 *  tap, so the reels are never pushed out of reach. */
export function MClipList({ read, linkPlayer }: { read: HighlightClipsRead; linkPlayer: boolean }) {
  const state = clipsState(read)
  if (state === 'loading') return <ListSkeleton side="videos" count={4} />
  if (state === 'failed') {
    return (
      <MHighlightsError
        error={read.videos.error}
        retrying={read.videos.isFetching || read.reels.isFetching}
        onRetry={() => void Promise.all([read.videos.refetch(), read.reels.refetch()])}
      />
    )
  }
  const groups = clipGroups(read)
  if (groups.length === 0) {
    return (
      <p className="px-4 py-16 text-center text-[14px] font-medium text-m-t3" data-highlights-empty>
        No highlights yet. {EMPTY_COPY}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-7">
      {groups.map((group, i) => (
        <Group key={group.group} {...group} linkPlayer={linkPlayer} auto={i === groups.length - 1} />
      ))}
    </div>
  )
}

type GroupProps = ClipGroup<HighlightClipsRead[SideKey]> & { linkPlayer: boolean; auto: boolean }

function Group({ group, side, title, read, clips, linkPlayer, auto }: GroupProps) {
  const headingId = useId()
  const opener = useRowOpener(clips)
  const reels = side === 'reels'
  return (
    <section aria-labelledby={headingId} data-highlights-group={group}>
      <h3 id={headingId} className={cn('text-[18px] font-bold leading-[22px] tracking-[-0.02em]', reels ? 'mb-2.5' : 'mb-1')}>
        {title}
      </h3>
      <ul className={reels ? GRID : undefined}>
        {clips.map((clip) => (
          <li key={clip.youtubeId}>
            {reels ? (
              <MClipReel clip={clip} onOpen={opener(clip)} linkPlayer={linkPlayer} />
            ) : (
              <MClipCard clip={clip} onOpen={opener(clip)} layout="row" linkPlayer={linkPlayer} />
            )}
          </li>
        ))}
      </ul>
      {read && (
        <MoreFooter
          read={read}
          auto={auto}
          label={`Load more ${side}`}
          errorLabel={read.data ? `Couldn’t load more ${side}.` : `Couldn’t load ${side}.`}
          skeleton={
            <div className="mt-3">
              <ListSkeleton side={side} count={2} />
            </div>
          }
        />
      )}
    </section>
  )
}

function ListSkeleton({ side, count }: { side: SideKey; count: number }) {
  const reels = side === 'reels'
  return (
    <div className={reels ? GRID : 'flex flex-col gap-5'} aria-busy="true" aria-label="Loading highlights" data-highlights-loading>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={cn('block animate-pulse rounded-2xl bg-m-b1', reels ? 'aspect-[9/14]' : 'h-[84px]')} />
      ))}
    </div>
  )
}
