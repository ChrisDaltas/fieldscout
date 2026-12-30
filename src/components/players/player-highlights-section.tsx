'use client'

import Link from 'next/link'
import { useEffect } from 'react'

import { ClipCard } from '@/components/highlights/clip-card'
import { ClipViewerProvider, useRowOpener } from '@/components/highlights/clip-viewer-context'
import { HighlightsError } from '@/components/highlights/highlights-notice'
import { type ClipGroup, clipGroups, errorMessage, playerHighlightsHref, type SideKey } from '@/components/highlights/highlights-ops'
import { ClipViewer, loadClipViewer } from '@/components/highlights/lazy-clip-viewers'
import { ScrollRow } from '@/components/highlights/scroll-row'
import type { HighlightClipsRead } from '@/hooks/use-highlights'
import { cn } from '@/lib/utils'
import { usePlayerModalStore } from '@/stores/player-modal-store'

const TITLE = 'text-[14px] font-bold tracking-[-0.015em]'

/** His clips in the desktop player view: a row of videos, a rookie's college videos, then reels. Drawn only when he has some. */
export function PlayerHighlightsSection({ playerId, read }: { playerId: string; read: HighlightClipsRead }) {
  useEffect(() => void loadClipViewer().catch(() => {}), [])
  return (
    <ClipViewerProvider viewer={(list, close) => <ClipViewer list={list} onClose={close} />}>
      <Rows playerId={playerId} read={read} />
    </ClipViewerProvider>
  )
}

function Rows({ playerId, read }: { playerId: string; read: HighlightClipsRead }) {
  return (
    <div className="flex flex-col gap-5">
      {clipGroups(read).map((group) => (
        <GroupRow key={group.group} {...group} />
      ))}
      {(read.videos.hasNextPage || read.reels.hasNextPage) && (
        <Link
          href={playerHighlightsHref(playerId)}
          onClick={() => usePlayerModalStore.getState().leavePlayerView()}
          className="self-start text-[11px] font-semibold text-accent-strong underline decoration-transparent underline-offset-2 transition-colors hover:decoration-current"
        >
          All his highlights
        </Link>
      )}
    </div>
  )
}

function GroupRow({ group, side, title, read, clips }: ClipGroup<HighlightClipsRead[SideKey]>) {
  const opener = useRowOpener(clips)
  if (read && !read.data) {
    return (
      <HighlightsError title={`Couldn’t load his ${side}.`} detail={errorMessage(read.error)} retrying={read.isFetching} onRetry={() => void read.refetch()} />
    )
  }
  return (
    <ScrollRow rowKey={`player-${group}`} title={title} titleClassName={TITLE}>
      {clips.map((clip) => (
        <li key={clip.youtubeId} className={cn('shrink-0 snap-start', side === 'reels' ? 'w-[200px]' : 'w-[230px]')}>
          <ClipCard clip={clip} onOpen={opener(clip)} linkPlayer={false} />
        </li>
      ))}
    </ScrollRow>
  )
}
