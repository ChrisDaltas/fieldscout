'use client'

import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useHighlightsPage, useMyHighlights } from '@/hooks/use-highlights'
import type { NflTeamInfo } from '@/lib/nfl-teams'
import { cn } from '@/lib/utils'

import { ClipCard } from './clip-card'
import { useOpenViewer, useRowOpener } from './clip-viewer-context'
import {
  addsLabel,
  EMPTY_COPY,
  EMPTY_SIDE,
  ERROR_COPY,
  errorMessage,
  pageIsEmpty,
  pageRows,
  playableClips,
  sideIsEmpty,
  SIDES,
  teamFullName,
  teamHighlightsHref,
  type PageRow,
  type RankedGroup,
  type SideKey,
} from './highlights-ops'
import { HighlightsError } from './highlights-notice'
import { PlayerCard } from './player-card'
import { ScrollRow } from './scroll-row'
import { TeamLogo } from './team-logo'

/** A row's cards at any desktop width from 1280: five reels, never under
 *  YouTube’s 200px, or four videos. */
export const CELL: Record<SideKey, string> = {
  reels: 'w-[clamp(200px,calc((100%_-_48px)/5),240px)] shrink-0 snap-start',
  videos: 'w-[clamp(236px,calc((100%_-_36px)/4),300px)] shrink-0 snap-start',
}

/** The Highlights page on desktop (docs/specs/tasks-highlights.md §3a). */
export function HighlightsHubView({ side, onSide }: { side: SideKey; onSide: (side: SideKey) => void }) {
  return (
    <Tabs value={side} onValueChange={(next) => onSide(next as SideKey)}>
      <TabsList aria-label="Videos or reels" data-highlights-switch>
        {SIDES.map((s) => (
          <TabsTrigger key={s.value} value={s.value}>
            {s.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {SIDES.map((s) => (
        <TabsContent key={s.value} value={s.value} className="mt-5">
          <Side side={s.value} onSide={onSide} />
        </TabsContent>
      ))}
    </Tabs>
  )
}

function Side({ side, onSide }: { side: SideKey; onSide: (side: SideKey) => void }) {
  const page = useHighlightsPage()

  if (page.data) {
    if (sideIsEmpty(page.data, side)) {
      const empty = EMPTY_SIDE[side]
      const nothing = pageIsEmpty(page.data)
      return (
        <div className="flex flex-col items-center gap-3 py-10 text-center" data-highlights-empty>
          <p className="text-[13px] font-medium text-n-3">{nothing ? EMPTY_COPY : empty.copy}</p>
          {!nothing && (
            <Button size="md" onClick={() => onSide(empty.other)}>
              {empty.go}
            </Button>
          )}
        </div>
      )
    }
    return (
      <div className="flex flex-col gap-8">
        {pageRows(page.data, side).map((row) => (
          <Row key={row.key} row={row} side={side} />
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
  return <HubSkeleton side={side} />
}

function Row({ row, side }: { row: PageRow; side: SideKey }) {
  switch (row.kind) {
    case 'ranked':
      return <PlayersOfTheWeek side={side} title={row.title} week={row.week} note={row.note} groups={row.groups} />
    case 'mine':
      return <YourPlayers side={side} />
    case 'waiver':
      return (
        <ScrollRow rowKey={row.key} title={row.title}>
          {row.players.map((card) => (
            <li key={card.player.id} className={CELL[side]}>
              <PlayerCard card={card} side={side} week={row.week} note={addsLabel(card.adds)} />
            </li>
          ))}
        </ScrollRow>
      )
    case 'clips':
      return <ClipsRow row={row} side={side} />
    case 'teams':
      return <TeamsRow title={row.title} teams={row.teams} />
  }
}

function PlayersOfTheWeek({
  side,
  title,
  week,
  note,
  groups,
}: {
  side: SideKey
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
            <li key={card.player.id} className={CELL[side]}>
              <PlayerCard card={card} side={side} week={week} rank={card.rank} />
            </li>
          ))}
        </ScrollRow>
      ))}
    </section>
  )
}

/** Loads on its own: the page never waits for it, and there is no row until
 *  there is something in it. */
function YourPlayers({ side }: { side: SideKey }) {
  const mine = useMyHighlights()
  if (mine.data) {
    if (mine.data[side].length === 0) return null
    return (
      <ScrollRow rowKey="mine" title="Your players">
        {mine.data[side].map((card) => (
          <li key={card.player.id} className={CELL[side]}>
            <PlayerCard card={card} side={side} week={mine.data.week} />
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

function ClipsRow({ row, side }: { row: Extract<PageRow, { kind: 'clips' }>; side: SideKey }) {
  const openViewer = useOpenViewer()
  const here = playableClips(row.clips)
  const opener = useRowOpener(row.clips)
  return (
    <ScrollRow
      rowKey={row.key}
      title={row.title}
      note={row.note}
      action={
        row.playAll && here.length > 0 ? (
          <Button size="md" variant="dark" onClick={() => openViewer(here, 0)}>
            <Icon name="play" /> Play all
          </Button>
        ) : null
      }
    >
      {row.clips.map((clip) => (
        <li key={clip.youtubeId} className={CELL[side]}>
          <ClipCard clip={clip} onOpen={opener(clip)} />
        </li>
      ))}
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

function HubSkeleton({ side }: { side: SideKey }) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading highlights" data-highlights-loading>
      <Skeleton className="h-6 w-52 rounded-md bg-surface-control" />
      {[0, 1].map((i) => (
        <div key={i}>
          <Skeleton className="mb-3 h-4 w-28 rounded-md bg-surface-control" />
          <div className="flex gap-3 overflow-hidden">
            <ClipSkeletons side={side} count={6} className={CELL[side]} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function ClipSkeletons({ side, count, className }: { side: SideKey; count: number; className?: string }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className={className}>
      <div className="overflow-hidden rounded-2xl bg-white shadow-panel">
        <Skeleton className={cn('rounded-none bg-surface-control', side === 'reels' ? 'aspect-[9/16]' : 'aspect-video')} />
        <div className="flex h-[52px] flex-col gap-2 px-3 pt-2.5">
          <Skeleton className="h-3 w-9/12 rounded-md bg-surface-control" />
          <Skeleton className="h-2.5 w-1/2 rounded-md bg-surface-control" />
        </div>
      </div>
    </div>
  ))
}
