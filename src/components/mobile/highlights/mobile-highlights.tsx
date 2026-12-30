'use client'

import { ClipViewerProvider } from '@/components/highlights/clip-viewer-context'
import { HighlightsViews } from '@/components/highlights/highlights-views'

import { MClipViewer } from './m-clip-viewer'
import { MHighlightsHub } from './m-highlights-hub'
import { MHighlightsList } from './m-highlights-list'

/** FieldScout Mobile — Highlights: the page, or a player's or team's list. */
export function MobileHighlights() {
  return (
    <ClipViewerProvider viewer={(list, close) => <MClipViewer list={list} onClose={close} />}>
      <HighlightsViews hub={(side, onSide) => <MHighlightsHub side={side} onSide={onSide} />} list={(target) => <MHighlightsList target={target} />} />
    </ClipViewerProvider>
  )
}
