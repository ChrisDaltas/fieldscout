'use client'

import Link from 'next/link'
import { useId, useState } from 'react'

import { useOpenViewer } from '@/components/highlights/clip-viewer-context'
import {
  addsLabel,
  EMPTY_COPY,
  pageIsEmpty,
  pageRows,
  playableClips,
  teamFullName,
  teamHighlightsHref,
  type PageRow,
} from '@/components/highlights/highlights-ops'
import { TeamLogo } from '@/components/highlights/team-logo'
import { HeaderIconButton, MobileScreen } from '@/components/mobile/ui/mobile-header'
import { Icon } from '@/components/ui/icon'
import { useHighlightsPage, useMyHighlights } from '@/hooks/use-highlights'
import type { NflTeamInfo } from '@/lib/nfl-teams'
import { cn } from '@/lib/utils'

import { MClipCard } from './m-clip-card'
import { MHighlightsError } from './m-highlights-error'
import { MHighlightsSearch } from './m-highlights-search'
import { MClipReel, MPlayerReel } from './m-reel-card'

const TITLE = 'text-[18px] font-bold leading-[22px] tracking-[-0.02em]'
/** Two and a half to a phone's width, so a row shows that it goes on. Nothing
 *  plays on the card, so YouTube's 200px doesn't apply. */
const REEL = 'w-[138px] flex-none snap-start'

/** The Highlights page on the phone (docs/specs/tasks-highlights.md §3): the
 *  desktop page's rows, drawn in the phone's own language. */
export function MHighlightsHub() {
  const page = useHighlightsPage()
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
        {page.data ? (
          pageIsEmpty(page.data) ? (
            <p className="px-4 py-16 text-center text-[14px] font-medium text-m-t3" data-highlights-empty>
              {EMPTY_COPY}
            </p>
          ) : (
            <div className="flex flex-col gap-7">
              {pageRows(page.data).map((row) => (
                <Row key={row.key} row={row} />
              ))}
            </div>
          )
        ) : page.isError ? (
          <MHighlightsError error={page.error} retrying={page.isFetching} onRetry={() => void page.refetch()} />
        ) : (
          <HubSkeleton />
        )}
      </div>
      {searching && <MHighlightsSearch onClose={() => setSearching(false)} />}
    </MobileScreen>
  )
}

function Row({ row }: { row: PageRow }) {
  switch (row.kind) {
    case 'ranked':
      return (
        <section className="flex flex-col gap-4" data-highlights-section="players-of-the-week">
          <div className="-mb-1.5 flex items-baseline gap-2">
            <h2 className={TITLE}>{row.title}</h2>
            {row.note && <p className="text-[13px] font-medium text-m-t3">{row.note}</p>}
          </div>
          {row.groups.map((group) => (
            <Shelf key={group.position} rowKey={`week-${group.position}`} title={group.title} level={3}>
              {group.players.map((card) => (
                <li key={card.player.id} className={REEL}>
                  <MPlayerReel card={card} week={row.week} rank={card.rank} />
                </li>
              ))}
            </Shelf>
          ))}
        </section>
      )
    case 'mine':
      return <YourPlayers />
    case 'waiver':
      return (
        <Shelf rowKey={row.key} title={row.title}>
          {row.players.map((card) => (
            <li key={card.player.id} className={REEL}>
              <MPlayerReel card={card} week={row.week} note={addsLabel(card.adds, true)} />
            </li>
          ))}
        </Shelf>
      )
    case 'clips':
      return <ClipsShelf row={row} />
    case 'teams':
      return <Teams title={row.title} teams={row.teams} />
  }
}

/** Loads on its own: the page never waits for it, and there is no row until
 *  there is something in it. */
function YourPlayers() {
  const mine = useMyHighlights()
  if (mine.data) {
    if (mine.data.players.length === 0) return null
    return (
      <Shelf rowKey="mine" title="Your players">
        {mine.data.players.map((card) => (
          <li key={card.player.id} className={REEL}>
            <MPlayerReel card={card} week={mine.data.week} />
          </li>
        ))}
      </Shelf>
    )
  }
  if (!mine.isError) return null
  return (
    <MHighlightsError
      title="Couldn’t load your players’ highlights."
      error={mine.error}
      retrying={mine.isFetching}
      onRetry={() => void mine.refetch()}
    />
  )
}

function ClipsShelf({ row }: { row: Extract<PageRow, { kind: 'clips' }> }) {
  const openViewer = useOpenViewer()
  const reels = playableClips(row.clips)
  return (
    <Shelf
      rowKey={row.key}
      title={row.title}
      note={row.note}
      action={
        row.playAll && reels.length > 0 ? (
          <button
            type="button"
            onClick={() => openViewer(reels, 0)}
            className="flex h-8 flex-none items-center gap-1.5 rounded-pill bg-m-ink pl-3 pr-3.5 text-[13px] font-semibold text-white active:bg-m-ink/70"
          >
            <Icon name="play" size={13} /> Play all
          </button>
        ) : null
      }
    >
      {row.clips.map((clip) => (
        <li key={clip.youtubeId} className={clip.playsHere ? REEL : 'w-[230px] flex-none snap-start'}>
          {clip.playsHere ? <MClipReel clip={clip} onOpen={() => openViewer(reels, reels.indexOf(clip))} /> : <MClipCard clip={clip} />}
        </li>
      ))}
    </Shelf>
  )
}

/** A titled row that scrolls sideways, edge to edge. */
function Shelf({
  rowKey,
  title,
  note,
  action,
  level = 2,
  children,
}: {
  rowKey: string
  title: string
  note?: string | null
  /** A button at the title's end. */
  action?: React.ReactNode
  /** 3 = one of several rows under a section's own title. */
  level?: 2 | 3
  children: React.ReactNode
}) {
  const headingId = useId()
  const Heading = level === 2 ? 'h2' : 'h3'
  return (
    <section aria-labelledby={headingId} data-highlights-row={rowKey}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <Heading id={headingId} className={level === 2 ? TITLE : 'text-[14px] font-semibold leading-[18px] tracking-[-0.01em] text-m-t3'}>
            {title}
          </Heading>
          {note && <p className="mt-0.5 text-[13px] font-medium text-m-t3">{note}</p>}
        </div>
        {action}
      </div>
      {/* Padding inside the scroller, so a card's edge isn't cut off. */}
      <ul className="-mx-4 -mb-3.5 flex snap-x scroll-px-4 items-stretch gap-2.5 overflow-x-auto px-4 pb-3.5 pt-2.5 scrollbar-none">{children}</ul>
    </section>
  )
}

/** Logos sit on white in both themes: several are dark marks that would
 *  vanish on the dark page. */
function Teams({ title, teams }: { title: string; teams: NflTeamInfo[] }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} data-highlights-row="teams">
      <h2 id={headingId} className={cn(TITLE, 'mb-2.5')}>
        {title}
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-2">
        {teams.map((team) => (
          <li key={team.abbr}>
            <Link
              href={teamHighlightsHref(team.abbr)}
              aria-label={`${teamFullName(team)} highlights`}
              className="flex aspect-square items-center justify-center rounded-xl bg-white bg-key-fill p-1.5 shadow-key-fill transition-transform duration-spring ease-spring active:scale-[0.97]"
            >
              <TeamLogo abbr={team.abbr} className="size-full object-contain" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const BLOCK = 'block animate-pulse rounded-2xl bg-m-b1'

function HubSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading highlights" data-highlights-loading>
      <span className={cn(BLOCK, 'mt-1 h-5 w-44')} />
      {[0, 1].map((i) => (
        <div key={i} className="mt-5">
          <span className={cn(BLOCK, 'h-4 w-28')} />
          <div className="mt-2.5 flex gap-2.5 overflow-hidden">
            {[0, 1, 2].map((j) => (
              <span key={j} className={cn(BLOCK, 'aspect-[9/20] w-[138px] flex-none')} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
