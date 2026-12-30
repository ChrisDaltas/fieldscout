'use client'

import { ClipViewerProvider } from '@/components/highlights/clip-viewer-context'
import { MClipList } from '@/components/mobile/highlights/m-clip-list'
import { MClipViewer } from '@/components/mobile/highlights/m-clip-viewer'
import type { HighlightClipsRead } from '@/hooks/use-highlights'

/** The profile's Highlights tab. The tab is there only when he has clips. */
export function MPlayerHighlights({ read }: { read: HighlightClipsRead }) {
  return (
    <ClipViewerProvider viewer={(list, close) => <MClipViewer list={list} onClose={close} />}>
      <div className="px-4 pt-[14px]" data-profile-highlights>
        <MClipList read={read} linkPlayer={false} />
      </div>
    </ClipViewerProvider>
  )
}
