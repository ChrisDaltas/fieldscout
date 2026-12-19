import { RowsSkeleton } from '@/components/mobile/players/players-chrome'
import { MobileScreen } from '@/components/mobile/ui/mobile-header'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * The Players research table's outline while the server answers a click
 * (perf, 2026-12-19). A card grid would be the wrong shape here, so this
 * draws the table's own loading rows: desktop the spreadsheet's ten 36px
 * `Skeleton` bars, the phone the Players screen's `RowsSkeleton`. CSS picks
 * the layout (`mob:hidden` / `desk:hidden`), as the shell's `loading.tsx` does.
 */
export default function ResearchLoading() {
  return (
    <>
      <div className="space-y-1 mob:hidden" aria-busy="true" aria-label="Loading players">
        {Array.from({ length: 10 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </div>
      <div className="desk:hidden" data-by-layout aria-busy="true" aria-label="Loading players">
        <MobileScreen>
          <RowsSkeleton />
        </MobileScreen>
      </div>
    </>
  )
}
