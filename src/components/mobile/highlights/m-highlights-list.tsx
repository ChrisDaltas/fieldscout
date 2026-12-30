'use client'

import { HIGHLIGHTS_HREF, teamFullName } from '@/components/highlights/highlights-ops'
import { TeamLogo } from '@/components/highlights/team-logo'
import { useGoBack } from '@/components/mobile/ui/back-nav'
import { MHeadshot } from '@/components/mobile/ui/m-headshot'
import { MIcon } from '@/components/mobile/ui/m-icon'
import { posLabel } from '@/components/mobile/ui/m-pos-chip'
import { MobileScreen, MPageBar } from '@/components/mobile/ui/mobile-header'
import { useHighlightClips, type HighlightsTarget } from '@/hooks/use-highlights'
import type { HighlightPlayer } from '@/lib/highlights/types'
import { getNflTeam } from '@/lib/nfl-teams'
import { usePlayerModalStore } from '@/stores/player-modal-store'

import { MClipList } from './m-clip-list'

/** Every clip of one player or one team on the phone. */
export function MHighlightsList({ target }: { target: HighlightsTarget }) {
  const goBack = useGoBack()
  const read = useHighlightClips(target)
  const player = (read.videos.data ?? read.reels.data)?.pages[0]?.player ?? null
  const team = target.kind === 'team' ? getNflTeam(target.abbr) : null

  return (
    <MobileScreen header={<MPageBar title="Highlights" onBack={() => goBack(HIGHLIGHTS_HREF)} />}>
      <div className="px-4 pb-8 pt-3">
        {team && (
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-12 flex-none items-center justify-center rounded-2xl bg-white p-1.5 shadow-panel">
              <TeamLogo abbr={team.abbr} className="size-full object-contain" />
            </span>
            <h2 className="min-w-0 flex-1 truncate text-[20px] font-bold tracking-[-0.02em]">{teamFullName(team)}</h2>
          </div>
        )}
        {player && <PlayerHeading player={player} />}

        <MClipList read={read} linkPlayer={target.kind === 'team'} />
      </div>
    </MobileScreen>
  )
}

/** His photo and name open his profile, as a player does everywhere on the
 *  phone. */
function PlayerHeading({ player }: { player: HighlightPlayer }) {
  const openPlayerView = usePlayerModalStore((s) => s.openPlayerView)
  const team = getNflTeam(player.team)
  return (
    <h2 className="mb-3">
      <button
        type="button"
        onClick={() => openPlayerView(player.id)}
        className="flex w-full items-center gap-3 py-1 pl-1 text-left active:opacity-70"
        data-highlights-profile={player.id}
      >
        <MHeadshot
          player={{ id: player.id, full_name: player.name, position: player.position, team: player.team, headshot_url: player.headshotUrl }}
          size={48}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[20px] font-bold leading-6 tracking-[-0.02em] text-m-t1">{player.name}</span>
          <span className="truncate text-[13px] font-medium leading-4 text-m-t3">
            {[posLabel(player.position), team ? teamFullName(team) : player.team].filter(Boolean).join(' · ')}
          </span>
        </span>
        <MIcon name="chevronRight" size={14} stroke={2} className="flex-none text-m-t3" />
      </button>
    </h2>
  )
}
