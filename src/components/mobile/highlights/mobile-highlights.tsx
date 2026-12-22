'use client'

import { HighlightsViews } from '@/components/highlights/highlights-views'

import { MHighlightsHub } from './m-highlights-hub'
import { MHighlightsList } from './m-highlights-list'

/** FieldScout Mobile — Highlights: the hub, or a player's or team's list. */
export function MobileHighlights() {
  return <HighlightsViews hub={<MHighlightsHub />} list={(target) => <MHighlightsList target={target} />} />
}
