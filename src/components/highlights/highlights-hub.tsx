'use client'

import Link from 'next/link'

import { headshotInitials } from '@/components/mobile/ui/m-headshot'
import { PlayerAvatarImage } from '@/components/players/player-image'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { buttonVariants } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { useHighlightsHub } from '@/hooks/use-highlights'
import type { HighlightClip, HighlightTopPlayer } from '@/lib/highlights/types'
import type { NflTeamInfo } from '@/lib/nfl-teams'
import { youTubeWatchUrl } from '@/utils/youtube'

import { ClipCard } from './clip-card'
import { ClipThumb } from './clip-thumb'
import {
  clipCountLabel,
  clipLinkLabel,
  EMPTY_COPY,
  ERROR_COPY,
  errorMessage,
  heroHeading,
  heroMeta,
  hubIsEmpty,
  hubRows,
  playerHighlightsHref,
  pointsLabel,
  teamFullName,
  teamHighlightsHref,
  type HubRow,
} from './highlights-ops'
import { HighlightsError } from './highlights-notice'
import { ScrollRow } from './scroll-row'
import { TeamLogo } from './team-logo'

/** The Highlights hub on desktop (docs/specs/tasks-highlights.md §3). */
export function HighlightsHubView() {
  const hub = useHighlightsHub()

  if (hub.data) {
    if (hubIsEmpty(hub.data)) {
      return (
        <p className="py-10 text-center text-[13px] font-medium text-n-3" data-highlights-empty>
          {EMPTY_COPY}
        </p>
      )
    }
    return (
      <div className="flex flex-col gap-7">
        {hub.data.hero && <Hero clip={hub.data.hero} week={hub.data.week} />}
        {hubRows(hub.data).map((row) => (
          <Row key={row.key} row={row} />
        ))}
      </div>
    )
  }
  if (hub.isError) {
    return (
      <HighlightsError
        title={ERROR_COPY}
        detail={errorMessage(hub.error)}
        retrying={hub.isFetching}
        onRetry={() => void hub.refetch()}
      />
    )
  }
  return <HubSkeleton />
}

function Row({ row }: { row: HubRow }) {
  switch (row.kind) {
    case 'clips':
      return (
        <ScrollRow rowKey={row.key} title={row.title} note={row.note}>
          {row.clips.map((clip) => (
            <li key={clip.youtubeId} className="w-[236px] shrink-0 snap-start">
              <ClipCard clip={clip} />
            </li>
          ))}
        </ScrollRow>
      )
    case 'players':
      return (
        <ScrollRow rowKey={row.key} title={row.title}>
          {row.players.map((player) => (
            <li key={player.id} className="w-[132px] shrink-0 snap-start">
              <PlayerTile player={player} />
            </li>
          ))}
        </ScrollRow>
      )
    case 'teams':
      return <TeamsRow title={row.title} teams={row.teams} />
  }
}

function Hero({ clip, week }: { clip: HighlightClip; week: number | null }) {
  return (
    <section aria-label={heroHeading(week)} data-highlights-row="hero">
      <a
        href={youTubeWatchUrl(clip.youtubeId)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={clipLinkLabel(clip)}
        className="group grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] overflow-hidden rounded-3xl border border-n-4 bg-white transition-shadow hover:shadow-hard-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ClipThumb clip={clip} hero className="bg-surface-pressed" />
        <div className="flex min-w-0 flex-col justify-center gap-2.5 px-7 py-5">
          <p className="text-[12px] font-semibold text-n-3">{heroHeading(week)}</p>
          <h2 className="line-clamp-3 text-h2 text-ink">{clip.title}</h2>
          <p className="text-[11px] font-medium text-n-6">{heroMeta(clip)}</p>
          {/* The whole card is the link; this only looks like its button. */}
          <span className={buttonVariants({ variant: 'dark', className: 'mt-1.5 self-start group-hover:bg-ink-2' })}>
            Watch on YouTube
            <Icon name="arrow-up-right" />
          </span>
        </div>
      </a>
    </section>
  )
}

function PlayerTile({ player }: { player: HighlightTopPlayer }) {
  const points = pointsLabel(player.points)
  return (
    <Link
      href={playerHighlightsHref(player.id)}
      className="flex h-full flex-col items-center rounded-xl border border-n-4 bg-white px-2 pb-2.5 pt-3 text-center transition-shadow hover:shadow-hard-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      data-highlights-player={player.id}
    >
      <Avatar className="size-16 rounded-pill bg-surface-control">
        <PlayerAvatarImage
          player={{ id: player.id, position: player.position, team: player.team, headshot_url: player.headshotUrl }}
        />
        <AvatarFallback className="text-[17px] font-semibold">{headshotInitials(player.name)}</AvatarFallback>
      </Avatar>
      <span className="mt-2 w-full truncate text-[12px] font-semibold text-ink">{player.name}</span>
      <span className="text-[10px] font-medium leading-[14px] text-n-6">
        {[player.position, player.team].filter(Boolean).join(' · ')}
      </span>
      <span className="mt-1.5 text-[10px] font-medium leading-[14px] text-n-3">
        {points && <span className="fs-num font-semibold text-ink">{points} · </span>}
        {clipCountLabel(player.clipCount)}
      </span>
    </Link>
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
              className="flex aspect-square items-center justify-center rounded-xl border border-n-4 bg-white p-2 transition-shadow hover:shadow-hard-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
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
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] overflow-hidden rounded-3xl border border-n-4">
        <Skeleton className="aspect-video rounded-none bg-surface-control" />
        <div className="flex flex-col justify-center gap-3 px-7">
          <Skeleton className="h-3 w-1/3 rounded-md bg-surface-control" />
          <Skeleton className="h-7 w-5/6 rounded-md bg-surface-control" />
          <Skeleton className="h-7 w-2/3 rounded-md bg-surface-control" />
        </div>
      </div>
      {[0, 1].map((i) => (
        <div key={i}>
          <Skeleton className="mb-3 h-4 w-28 rounded-md bg-surface-control" />
          <div className="flex gap-3 overflow-hidden">
            <ClipCardSkeletons count={6} className="w-[236px] shrink-0" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function ClipCardSkeletons({ count, className }: { count: number; className?: string }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className={className}>
      <div className="overflow-hidden rounded-xl border border-n-4">
        <Skeleton className="aspect-video rounded-none bg-surface-control" />
        <div className="flex h-[88px] flex-col gap-2 px-[11px] pt-2.5">
          <Skeleton className="h-3 w-11/12 rounded-md bg-surface-control" />
          <Skeleton className="h-3 w-2/3 rounded-md bg-surface-control" />
          <Skeleton className="mt-auto mb-3 h-2.5 w-1/2 rounded-md bg-surface-control" />
        </div>
      </div>
    </div>
  ))
}
