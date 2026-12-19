import { MobileScreen } from '@/components/mobile/ui/mobile-header'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * The outline every signed-in page shows the moment a link is clicked, while
 * the server answers (perf, 2026-12-19). It renders inside the app shell, so
 * the sidebar, top bar and dock stay put; the page then swaps in and shows
 * its own loading blocks in the same shapes until its data lands.
 *
 * Both layouts are drawn and CSS picks one (`mob:hidden` / `desk:hidden`):
 * `data-layout` is set by the head script before paint, so this works on a
 * cold load too, not only after hydration.
 *
 * - Desktop: the Leagues index's card row (three 104px cards) over one tall
 *   card — the same flat `Skeleton` blocks the pages use.
 * - Phone: a `MobileScreen` with Home's matchup-card rhythm in `m-b1`.
 *   `data-by-layout` lets phone dark mode apply, as on the real screens.
 *
 * Placeholders are not content: `aria-busy` + a label, like the pages' own.
 */
export default function AppLoading() {
  return (
    <>
      <div className="flex flex-col gap-4 mob:hidden" aria-busy="true" aria-label="Loading">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-[104px] rounded-2xl" />
          <Skeleton className="h-[104px] rounded-2xl" />
          <Skeleton className="h-[104px] rounded-2xl" />
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
      <div className="desk:hidden" data-by-layout>
        <MobileScreen>
          <div className="flex flex-col gap-[10px] px-4 pt-[18px]" aria-busy="true" aria-label="Loading">
            <span className="block h-[141px] rounded-[18px] bg-m-b1" />
            <span className="block h-16 rounded-[18px] bg-m-b1" />
            <span className="block h-12 rounded-[14px] bg-m-b1" />
            <span className="block h-12 rounded-[14px] bg-m-b1" />
          </div>
        </MobileScreen>
      </div>
    </>
  )
}
