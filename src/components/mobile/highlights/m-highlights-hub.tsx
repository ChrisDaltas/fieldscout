'use client'

import Link from 'next/link'
import { useId, useState } from 'react'

import { ClipThumb } from '@/components/highlights/clip-thumb'
import {
  clipCountLabel,
  clipLinkLabel,
  EMPTY_COPY,
  heroHeading,
  heroMeta,
  hubIsEmpty,
  hubRows,
  playerHighlightsHref,
  pointsLabel,
  teamFullName,
  teamHighlightsHref,
  type HubRow,
} from '@/components/highlights/highlights-ops'
import { TeamLogo } from '@/components/highlights/team-logo'
import { MHeadshot } from '@/components/mobile/ui/m-headshot'
import { MIcon } from '@/components/mobile/ui/m-icon'
import { HeaderIconButton, MobileScreen } from '@/components/mobile/ui/mobile-header'
import { useHighlightsHub } from '@/hooks/use-highlights'
import type { HighlightClip, HighlightTopPlayer } from '@/lib/highlights/types'
import type { NflTeamInfo } from '@/lib/nfl-teams'
import { cn } from '@/lib/utils'
import { youTubeWatchUrl } from '@/utils/youtube'

import { MClipCard } from './m-clip-card'
import { MHighlightsError } from './m-highlights-error'
import { MHighlightsSearch } from './m-highlights-search'

/** The Highlights hub on the phone (docs/specs/tasks-highlights.md §3): the
 *  desktop hub's rows, drawn in the phone's own language. */
export function MHighlightsHub() {
  const hub = useHighlightsHub()
  const [searching, setSearching] = useState(false)
  return (
    <MobileScreen
      header={
        <div className="flex h-12 items-center gap-2 pl-4 pr-3">
          <h1 className="min-w-0 flex-1 truncate text-[28px] font-semibold tracking-[-0.03em] text-m-t1">Highlights</h1>
          <HeaderIconButton icon="search" label="Search a player’s highlights" onClick={() => setSearching(true)} stroke={1.6} />
        </div>
      }
    >
      <div className="px-4 pb-8 pt-2">
        {hub.data ? (
          hubIsEmpty(hub.data) ? (
            <p className="px-4 py-16 text-center text-[14px] font-medium text-m-t3" data-highlights-empty>
              {EMPTY_COPY}
            </p>
          ) : (
            <div className="flex flex-col gap-7">
              {hub.data.hero && <Hero clip={hub.data.hero} week={hub.data.week} />}
              {hubRows(hub.data).map((row) => (
                <Row key={row.key} row={row} />
              ))}
            </div>
          )
        ) : hub.isError ? (
          <MHighlightsError error={hub.error} retrying={hub.isFetching} onRetry={() => void hub.refetch()} />
        ) : (
          <HubSkeleton />
        )}
      </div>
      {searching && <MHighlightsSearch onClose={() => setSearching(false)} />}
    </MobileScreen>
  )
}

function Hero({ clip, week }: { clip: HighlightClip; week: number | null }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} data-highlights-row="hero">
      <h2 id={headingId} className="mb-2.5 text-[18px] font-bold tracking-[-0.02em]">
        {heroHeading(week)}
      </h2>
      <a
        href={youTubeWatchUrl(clip.youtubeId)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={clipLinkLabel(clip)}
        className="block active:opacity-70"
      >
        <ClipThumb clip={clip} hero className="rounded-[18px] bg-m-b3" />
        <span className="mt-2.5 line-clamp-2 text-[17px] font-semibold leading-[22px] tracking-[-0.01em] text-m-t1">{clip.title}</span>
        <span className="mt-1 flex items-center gap-1 text-[13px] font-medium leading-[17px] text-m-t3">
          <span className="min-w-0 truncate">{heroMeta(clip)}</span>
          <MIcon name="external" size={12} stroke={1.8} className="flex-none" />
        </span>
      </a>
    </section>
  )
}

function Row({ row }: { row: HubRow }) {
  switch (row.kind) {
    case 'clips':
      return (
        <Shelf rowKey={row.key} title={row.title} note={row.note}>
          {row.clips.map((clip) => (
            <li key={clip.youtubeId} className="w-[230px] flex-none snap-start">
              <MClipCard clip={clip} />
            </li>
          ))}
        </Shelf>
      )
    case 'players':
      return (
        <Shelf rowKey={row.key} title={row.title}>
          {row.players.map((player) => (
            <li key={player.id} className="w-[92px] flex-none snap-start">
              <PlayerTile player={player} />
            </li>
          ))}
        </Shelf>
      )
    case 'teams':
      return <Teams title={row.title} teams={row.teams} />
  }
}

/** A titled row that scrolls sideways, edge to edge. */
function Shelf({
  rowKey,
  title,
  note,
  children,
}: {
  rowKey: string
  title: string
  note?: string | null
  children: React.ReactNode
}) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} data-highlights-row={rowKey}>
      <h2 id={headingId} className="text-[18px] font-bold leading-[22px] tracking-[-0.02em]">
        {title}
      </h2>
      {note && <p className="mt-0.5 text-[13px] font-medium text-m-t3">{note}</p>}
      {/* Padding inside the scroller, so a headshot's ring isn't cut off. */}
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pt-2.5 scrollbar-none">{children}</ul>
    </section>
  )
}

function PlayerTile({ player }: { player: HighlightTopPlayer }) {
  const points = pointsLabel(player.points)
  return (
    <Link
      href={playerHighlightsHref(player.id)}
      className="flex flex-col items-center pt-1 text-center active:opacity-70"
      data-highlights-player={player.id}
    >
      <MHeadshot
        player={{ id: player.id, full_name: player.name, position: player.position, team: player.team, headshot_url: player.headshotUrl }}
        size={64}
      />
      <span className="mt-2.5 line-clamp-2 text-[13px] font-semibold leading-4 text-m-t1">{player.name}</span>
      <span className="mt-0.5 text-[11px] font-medium leading-[14px] text-m-t3">
        {[player.position, player.team].filter(Boolean).join(' · ')}
      </span>
      {points && <span className="fs-num text-[11px] font-semibold leading-[14px] text-m-t1">{points}</span>}
      <span className="text-[11px] font-medium leading-[14px] text-m-t3">{clipCountLabel(player.clipCount)}</span>
    </Link>
  )
}

/** Logos sit on white in both themes: several are dark marks that would
 *  vanish on the dark page. */
function Teams({ title, teams }: { title: string; teams: NflTeamInfo[] }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} data-highlights-row="teams">
      <h2 id={headingId} className="mb-2.5 text-[18px] font-bold leading-[22px] tracking-[-0.02em]">
        {title}
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-2">
        {teams.map((team) => (
          <li key={team.abbr}>
            <Link
              href={teamHighlightsHref(team.abbr)}
              aria-label={`${teamFullName(team)} highlights`}
              className="flex aspect-square items-center justify-center rounded-[14px] bg-white p-1.5 shadow-m-outline active:opacity-70"
            >
              <TeamLogo abbr={team.abbr} className="size-full object-contain" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const BLOCK = 'block animate-pulse rounded-[14px] bg-m-b1'

function HubSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading highlights" data-highlights-loading>
      <span className={cn(BLOCK, 'mt-1 h-5 w-52')} />
      <span className={cn(BLOCK, 'mt-3 aspect-video rounded-[18px]')} />
      <span className={cn(BLOCK, 'mt-3 h-5 w-4/5')} />
      {[0, 1].map((i) => (
        <div key={i} className="mt-8">
          <span className={cn(BLOCK, 'h-5 w-28')} />
          <div className="mt-3 flex gap-3 overflow-hidden">
            {[0, 1].map((j) => (
              <span key={j} className={cn(BLOCK, 'aspect-video w-[230px] flex-none')} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
