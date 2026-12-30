'use client'

import { PageHeader } from '@/components/layout/app-header'

import { ClipViewer } from './clip-viewer'
import { ClipViewerProvider } from './clip-viewer-context'
import { HighlightsHubView } from './highlights-hub'
import { HighlightsListView } from './highlights-list'
import { HighlightsSearch } from './highlights-search'
import { HighlightsViews } from './highlights-views'

const SEARCH = <HighlightsSearch />

export function DesktopHighlights() {
  return (
    <ClipViewerProvider viewer={(list, close) => <ClipViewer list={list} onClose={close} />}>
      <PageHeader title="Highlights" actions={SEARCH} />
      <HighlightsViews hub={(side, onSide) => <HighlightsHubView side={side} onSide={onSide} />} list={(target) => <HighlightsListView target={target} />} />
    </ClipViewerProvider>
  )
}
