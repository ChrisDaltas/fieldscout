import { LeagueShell } from '@/components/leagues/league-shell'

interface LeagueLayoutProps {
  children: React.ReactNode
  params: Promise<{ leagueId: string }>
}

/**
 * The league workspace. While you are in it the app shell shows the league's
 * own menu down the left (`league-sidebar.tsx`, Chris 2026-12-30): Home · My
 * Team · Matchup · Players · Schedule · Stats, then settings, the draft,
 * trades, members and activity. Pages title themselves (`LeaguePageTitle`)
 * and render no nav of their own.
 *
 * The sidebar reads the same league-detail query every page already reads
 * (one fetch, kept live by the league channel), so a status change (draft
 * starts, season begins) updates it without a reload. Membership is still
 * decided by each page and by the server's reads.
 *
 * The live draft room is NOT under this layout — it is chrome-free in
 * `(room)/leagues/[leagueId]/draft`.
 */
export default async function LeagueLayout({ children, params }: LeagueLayoutProps) {
  const { leagueId } = await params
  return <LeagueShell leagueId={leagueId}>{children}</LeagueShell>
}
