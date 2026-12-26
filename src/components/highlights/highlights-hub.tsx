'use client'

import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { useHighlightsPage, useMyHighlights } from '@/hooks/use-highlights'
import type { HighlightClip } from '@/lib/highlights/types'
import type { NflTeamInfo } from '@/lib/nfl-teams'

import { ClipCard } from './clip-card'
import { useOpenViewer } from './clip-viewer-context'
import {
  addsLabel,
  EMPTY_COPY,
  ERROR_COPY,
  errorMessage,
  pageIsEmpty,
  pageRows,
  playableClips,
  rowCells,
  teamFullName,
  teamHighlightsHref,
  type PageRow,
  type RankedGroup,
} from './highlights-ops'
import { HighlightsError } from './highlights-notice'
import { ClipReelCard, PlayerReelCard } from './reel-card'
import { ScrollRow } from './scroll-row'
import { TeamLogo } from './team-logo'

/** Five to a row at any desktop width from 1280, never under YouTube’s 200px. */
export const REEL = 'w-[clamp(200px,calc((100%_-_48px)/5),240px)] shrink-0 snap-start'
/** Two of these, one above the other, are as tall as one of those. */
const WIDE = 'flex w-[clamp(236px,calc((100%_-_48px)*0.236),284px)] shrink-0 snap-start flex-col gap-3 self-start'

/** The Highlights page on desktop (docs/specs/tasks-highlights.md §3). */
export function HighlightsHubView() {
  const page = useHighlightsPage()

  if (page.data) {
    if (pageIsEmpty(page.data)) {
      return (
        <p className="py-10 text-center text-[13px] font-medium text-n-3" data-highlights-empty>
          {EMPTY_COPY}
        </p>
      )
    }
    return (
      <div className="flex flex-col gap-8">
        {pageRows(page.data).map((row) => (
          <Row key={row.key} row={row} />
        ))}
      </div>
    )
  }
  if (page.isError) {
    return (
      <HighlightsError
        title={ERROR_COPY}
        detail={errorMessage(page.error)}
        retrying={page.isFetching}
        onRetry={() => void page.refetch()}
      />
    )
  }
  return <HubSkeleton />
}

function Row({ row }: { row: PageRow }) {
  switch (row.kind) {
    case 'ranked':
      return <PlayersOfTheWeek title={row.title} week={row.week} note={row.note} groups={row.groups} />
    case 'mine':
      return <YourPlayers />
    case 'waiver':
      return (
        <ScrollRow rowKey={row.key} title={row.title}>
          {row.players.map((card) => (
            <li key={card.player.id} className={REEL}>
              <PlayerReelCard card={card} week={row.week} note={addsLabel(card.adds)} />
            </li>
          ))}
        </ScrollRow>
      )
    case 'clips':
      return <ClipsRow row={row} />
    case 'teams':
      return <TeamsRow title={row.title} teams={row.teams} />
  }
}

function PlayersOfTheWeek({
  title,
  week,
  note,
  groups,
}: {
  title: string
  week: number | null
  note: string | null
  groups: RankedGroup[]
}) {
  return (
    <section aria-labelledby="highlights-week" className="flex flex-col gap-5" data-highlights-section="players-of-the-week">
      <div className="-mb-2 flex items-baseline gap-2">
        <h2 id="highlights-week" className="text-h4 text-ink">
          {title}
        </h2>
        {note && <p className="text-[12px] font-medium text-n-6">{note}</p>}
      </div>
      {groups.map((group) => (
        <ScrollRow key={group.position} rowKey={`week-${group.position}`} title={group.title} level={3}>
          {group.players.map((card) => (
            <li key={card.player.id} className={REEL}>
              <PlayerReelCard card={card} week={week} rank={card.rank} />
            </li>
          ))}
        </ScrollRow>
      ))}
    </section>
  )
}

/** Loads on its own: the page never waits for it, and there is no row until
 *  there is something in it. */
function YourPlayers() {
  const mine = useMyHighlights()
  if (mine.data) {
    if (mine.data.players.length === 0) return null
    return (
      <ScrollRow rowKey="mine" title="Your players">
        {mine.data.players.map((card) => (
          <li key={card.player.id} className={REEL}>
            <PlayerReelCard card={card} week={mine.data.week} />
          </li>
        ))}
      </ScrollRow>
    )
  }
  if (!mine.isError) return null
  return (
    <HighlightsError
      title="Couldn’t load your players’ highlights."
      detail={errorMessage(mine.error)}
      retrying={mine.isFetching}
      onRetry={() => void mine.refetch()}
    />
  )
}

function ClipsRow({ row }: { row: Extract<PageRow, { kind: 'clips' }> }) {
  const openViewer = useOpenViewer()
  const reels = playableClips(row.clips)
  const open = (clip: HighlightClip) => openViewer(reels, reels.indexOf(clip))
  return (
    <ScrollRow
      rowKey={row.key}
      title={row.title}
      note={row.note}
      action={
        row.playAll && reels.length > 0 ? (
          <Button size="md" variant="dark" onClick={() => openViewer(reels, 0)}>
            <Icon name="play" /> Play all
          </Button>
        ) : null
      }
    >
      {rowCells(row.clips).map((cell) =>
        cell[0]!.playsHere ? (
          <li key={cell[0]!.youtubeId} className={REEL}>
            <ClipReelCard clip={cell[0]!} onOpen={() => open(cell[0]!)} />
          </li>
        ) : (
          <li key={cell[0]!.youtubeId} className={WIDE}>
            {cell.map((clip) => (
              <div key={clip.youtubeId}>
                <ClipCard clip={clip} />
              </div>
            ))}
          </li>
        ),
      )}
    </ScrollRow>
  )
}

function TeamsRow({ title, teams }: { title: string; teams: NflTeamInfo[] }) {
  return (
    <section aria-labelledby="highlights-teams" data-highlights-row="teams">
      <h2 id="highlights-teams" className="mb-2.5 text-h5 text-ink">
        {title}
      </h2>
      <ul className="grid grid-cols-[repeat(16,minmax(0,1fr))] gap-2">
        {teams.map((team) => (
          <li key={team.abbr}>
            <Link
              href={teamHighlightsHref(team.abbr)}
              title={teamFullName(team)}
              aria-label={`${teamFullName(team)} highlights`}
              className="flex aspect-square items-center justify-center rounded-xl bg-white bg-key p-2 shadow-key transition-[background-color,transform] duration-spring ease-spring hover:bg-surface-hover active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              <TeamLogo abbr={team.abbr} className="max-h-9 max-w-9" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function HubSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading highlights" data-highlights-loading>
      <Skeleton className="h-6 w-52 rounded-md bg-surface-control" />
      {[0, 1].map((i) => (
        <div key={i}>
          <Skeleton className="mb-3 h-4 w-28 rounded-md bg-surface-control" />
          <div className="flex gap-3 overflow-hidden">
            <ReelSkeletons count={6} className={REEL} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function ReelSkeletons({ count, className }: { count: number; className?: string }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className={className}>
      <div className="overflow-hidden rounded-2xl bg-white shadow-panel">
        <Skeleton className="aspect-[9/16] rounded-none bg-surface-control" />
        <div className="flex h-[52px] flex-col gap-2 px-3 pt-2.5">
          <Skeleton className="h-3 w-9/12 rounded-md bg-surface-control" />
          <Skeleton className="h-2.5 w-1/2 rounded-md bg-surface-control" />
        </div>
      </div>
    </div>
  ))
}
