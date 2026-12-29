'use client'

import Link from 'next/link'
import { useEffect } from 'react'

import { ClipCard } from '@/components/highlights/clip-card'
import { ClipViewerProvider, useOpenViewer } from '@/components/highlights/clip-viewer-context'
import { pagedClips, playableClips, playerHighlightsHref } from '@/components/highlights/highlights-ops'
import { ClipViewer, loadClipViewer } from '@/components/highlights/lazy-clip-viewers'
import { ClipReelCard } from '@/components/highlights/reel-card'
import { ScrollRow } from '@/components/highlights/scroll-row'
import type { usePlayerClips } from '@/hooks/use-highlights'
import { usePlayerModalStore } from '@/stores/player-modal-store'

const TITLE = 'text-[14px] font-bold tracking-[-0.015em]'

/** His clips in the desktop player view: those that play here in one row,
 *  then the ones that open YouTube. Drawn only when he has some. */
export function PlayerHighlightsSection({ playerId, read }: { playerId: string; read: ReturnType<typeof usePlayerClips>['read'] }) {
  useEffect(() => void loadClipViewer().catch(() => {}), [])
  return (
    <ClipViewerProvider viewer={(list, close) => <ClipViewer list={list} onClose={close} />}>
      <Rows playerId={playerId} read={read} />
    </ClipViewerProvider>
  )
}

function Rows({ playerId, read }: { playerId: string; read: ReturnType<typeof usePlayerClips>['read'] }) {
  const openViewer = useOpenViewer()
  const clips = pagedClips(read.data?.pages ?? [])
  const reels = playableClips(clips)
  const onYouTube = clips.filter((c) => !c.playsHere)
  return (
    <div className="flex flex-col gap-5">
      {reels.length > 0 && (
        <ScrollRow rowKey="player" title="Highlights" titleClassName={TITLE}>
          {reels.map((clip, i) => (
            <li key={clip.youtubeId} className="w-[200px] shrink-0 snap-start">
              <ClipReelCard clip={clip} onOpen={() => openViewer(reels, i)} linkPlayer={false} />
            </li>
          ))}
        </ScrollRow>
      )}
      {onYouTube.length > 0 && (
        <ScrollRow rowKey="player-youtube" title={reels.length > 0 ? 'More on YouTube' : 'Highlights on YouTube'} titleClassName={TITLE}>
          {onYouTube.map((clip) => (
            <li key={clip.youtubeId} className="w-[230px] shrink-0 snap-start">
              <ClipCard clip={clip} linkPlayer={false} />
            </li>
          ))}
        </ScrollRow>
      )}
      {read.hasNextPage && (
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
