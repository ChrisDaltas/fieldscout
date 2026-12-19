import { LeagueHomeSkeleton } from '@/components/leagues/league-home-states'
import { SkeletonBlocks } from '@/components/mobile/league/league/league-bits'
import { MobileScreen } from '@/components/mobile/ui/mobile-header'

/**
 * A league page's outline while the server answers a click (perf,
 * 2026-12-19). It sits inside the league layout, so the league header and
 * sub-nav (and the phone's league dock) stay put — only the page body waits.
 *
 * Desktop reuses League home's own skeleton; the phone reuses the league
 * screens' `SkeletonBlocks` under a matchup-card-sized block. CSS picks the
 * layout (`mob:hidden` / `desk:hidden`), as the shell's `loading.tsx` does.
 */
export default function LeagueLoading() {
  return (
    <>
      <div className="mob:hidden" aria-busy="true" aria-label="Loading">
        <LeagueHomeSkeleton />
      </div>
      <div className="desk:hidden" data-by-layout>
        <MobileScreen>
          <div className="flex flex-col gap-2.5 px-3 pt-[18px]">
            <div className="h-[132px] rounded-[18px] bg-m-b1" aria-hidden="true" />
            <SkeletonBlocks count={5} className="h-[52px]" />
          </div>
        </MobileScreen>
      </div>
    </>
  )
}
