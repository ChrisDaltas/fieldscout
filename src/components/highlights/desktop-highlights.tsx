'use client'

import { PageHeader } from '@/components/layout/app-header'

import { HighlightsHubView } from './highlights-hub'
import { HighlightsListView } from './highlights-list'
import { HighlightsSearch } from './highlights-search'
import { HighlightsViews } from './highlights-views'

const SEARCH = <HighlightsSearch />

export function DesktopHighlights() {
  return (
    <>
      <PageHeader title="Highlights" actions={SEARCH} />
      <HighlightsViews hub={<HighlightsHubView />} list={(target) => <HighlightsListView target={target} />} />
    </>
  )
}
