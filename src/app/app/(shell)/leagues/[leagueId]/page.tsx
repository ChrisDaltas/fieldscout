import { LeagueHomeSkeleton, LeagueHomeStates } from '@/components/leagues/league-home-states'
import { LeagueHomeSeed } from '@/components/leagues/league-seed'
import { ByLayout } from '@/components/mobile/by-layout'
import { MobileLeagueTab } from '@/components/mobile/league/league/league-tab'
import { loadLeagueHomeBundle } from '@/lib/league-prefetch/load-league-bundle'

export const metadata = { title: 'League · FieldScout' }

interface LeagueDetailPageProps {
  params: Promise<{ leagueId: string }>
}

/**
 * League home — the §16.5.1 status state machine (M1 task L.A2.7). Reads the
 * real league row and renders the hero for its status: setup checklist →
 * draft countdown → a clearly-marked "not yet" placeholder for later
 * statuses. Server shell; the state machine is a client component (`useLeague`).
 *
 * Everything the page reads on its first render is loaded HERE, once, on the
 * server (`loadLeagueHomeBundle`) and handed to the page's hooks — the
 * browser used to make 26 requests in four chained rounds for it. While it
 * loads, `loading.tsx` shows the page's outline.
 *
 * Mobile (FieldScout Mobile handoff): the league tab bar's "League" tab —
 * the Matchups segment (or the segment last open in this league).
 */
export default async function LeagueDetailPage({ params }: LeagueDetailPageProps) {
  const { leagueId } = await params
  const bundle = await loadLeagueHomeBundle(leagueId)
  return (
    <ByLayout
      desktop={
        // The server renders the outline, exactly as before; the content
        // mounts in the browser over the loaded data (`SeededQueries`).
        <LeagueHomeSeed bundle={bundle} fallback={<LeagueHomeSkeleton />}>
          <LeagueHomeStates leagueId={leagueId} />
        </LeagueHomeSeed>
      }
      mobile={
        // Never rendered on the server (`ByLayout`): no outline to match.
        <LeagueHomeSeed bundle={bundle} fallback={null}>
          <MobileLeagueTab leagueId={leagueId} segment={null} />
        </LeagueHomeSeed>
      }
    />
  )
}
