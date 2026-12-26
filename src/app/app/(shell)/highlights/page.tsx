import { Suspense } from 'react'

import { DesktopHighlights } from '@/components/highlights/desktop-highlights'
import { ByLayout } from '@/components/mobile/by-layout'
import { MobileHighlights } from '@/components/mobile/highlights/mobile-highlights'

export const metadata = { title: 'Highlights · FieldScout' }

/** Highlights (docs/specs/tasks-highlights.md §3): the hub, one player's
 *  clips at `?player=<id>`, or one team's at `?team=<abbr>`. */
export default function HighlightsPage() {
  return (
    <Suspense fallback={null}>
      <ByLayout desktop={<DesktopHighlights />} mobile={<MobileHighlights />} />
    </Suspense>
  )
}
