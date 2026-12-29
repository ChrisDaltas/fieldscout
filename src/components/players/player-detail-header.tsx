'use client'

import Link from 'next/link'

import { PositionBadge } from '@/components/players/position-badge'
import { PlayerAvatarImage } from '@/components/players/player-image'
import { identityParts } from '@/components/players/player-page-ops'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import type { PlayerStatsPlayer } from '@/hooks/use-player-stats'
import { NFL_TEAM_COLORS } from '@/lib/nfl-team-colors'
import { getNflTeam } from '@/lib/nfl-teams'
import { cn } from '@/lib/utils'

/** Who he is. The rest is there once his own row has been read. */
type HeaderPlayer = Pick<PlayerStatsPlayer, 'id' | 'full_name' | 'position' | 'team' | 'headshot_url' | 'status'> & Partial<PlayerStatsPlayer>

interface PlayerDetailHeaderProps {
  player: HeaderPlayer
  /** Larger headshot/type scale for the full page ('expanded'). */
  size?: 'compact' | 'expanded'
  /** Set on his own page, where his name is the `h1`, the team is spelled out
   *  and his age, size and bye week are left to the page's profile. On the
   *  public one the team is not a link: it would ask a visitor to sign in. */
  page?: 'app' | 'public'
}

/** Status designation chip (Q / D / O / IR …) after the name, kit-style. */
const STATUS_CHIPS: Record<string, { label: string; tone: 'caution' | 'negative' }> = {
  Questionable: { label: 'Q', tone: 'caution' },
  Doubtful: { label: 'D', tone: 'caution' },
  Out: { label: 'O', tone: 'negative' },
  IR: { label: 'IR', tone: 'negative' },
  PUP: { label: 'PUP', tone: 'negative' },
  Suspended: { label: 'SUS', tone: 'negative' },
  injured: { label: 'IR', tone: 'negative' },
}
/** Undefined: the header says nothing about this status. */
export const statusChip = (status: string | null) => (status ? STATUS_CHIPS[status] : undefined)

/**
 * Identity block for the full player page (D486(12)), v7 look: a round
 * headshot ringed in the team colour (FSHeadshot7), the name at 26px with
 * its status tag, then position pill · team · Bye Wk N in grey, and age ·
 * height · weight on a smaller line. Every fact appears once on the page; a
 * part with no source is omitted.
 */
export function PlayerDetailHeader({
  player,
  size = 'expanded',
  page,
}: PlayerDetailHeaderProps) {
  const initials = player.full_name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const teamInfo = getNflTeam(player.team)
  const expanded = size === 'expanded'
  const status = statusChip(player.status)

  // Identity line — only fields that exist in the payload.
  const parts = page ? { primary: [], secondary: [] } : identityParts(player, new Date())
  const Heading = page ? 'h1' : 'h2'
  const teamName = teamInfo ? `${teamInfo.city} ${teamInfo.name}` : player.team
  const teamText = page ? (teamName ?? 'Free agent') : player.team
  // A defense on its own page is already named after its team.
  const showTeam = !(page && (player.position === 'DEF' || player.position === 'DST'))

  // Injury context (Sleeper roster feed): "Hamstring · limited practice".
  const injuryParts: string[] = []
  if (player.injury_body_part) injuryParts.push(player.injury_body_part)
  if (player.practice_participation) {
    injuryParts.push(`${player.practice_participation.toLowerCase()} practice`)
  }
  const injuryDetail = injuryParts.join(' · ')

  // v7 headshot ring: a white gap, then the team colour (data, not a token).
  const teamColor = player.team ? NFL_TEAM_COLORS[player.team]?.primary : undefined
  const ring = teamColor
    ? `0 0 0 1px #fff, 0 0 0 ${expanded ? 3 : 2.5}px ${teamColor}`
    : undefined

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-[15px]">
        {/* Headshot — v7 FSHeadshot7: circle, team-colour ring */}
        <Avatar
          className={cn('shrink-0', expanded ? 'size-[65px]' : 'size-10')}
          style={ring ? { boxShadow: ring } : undefined}
        >
          <PlayerAvatarImage player={player} alt={player.full_name} />
          <AvatarFallback className={cn('text-n-3', expanded ? 'text-[23px]' : 'text-[14px]')}>
            {initials}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <Heading
            className={cn(
              'flex flex-wrap items-center gap-2',
              expanded ? 'text-h2' : 'text-h5',
            )}
          >
            <span className="min-w-0 break-words">{player.full_name}</span>
            {status && (
              <span
                title={player.injury_notes ?? undefined}
                className={cn(
                  'inline-flex h-[18px] shrink-0 items-center rounded-pill px-[7px] text-[10px] font-semibold leading-none tracking-normal',
                  status.tone === 'caution'
                    ? 'bg-caution-soft text-caution-strong'
                    : 'bg-negative-soft text-negative-strong',
                )}
              >
                {status.label}
                {injuryDetail && (
                  <span className="ml-1 font-medium normal-case opacity-80">
                    — {injuryDetail}
                  </span>
                )}
              </span>
            )}
          </Heading>

          <div className="mt-[5px] flex flex-wrap items-center gap-x-[7px] gap-y-1 text-[11px] font-semibold text-n-3" data-player-identity>
            <PositionBadge position={player.position} size="sm" />
            {!showTeam ? null : player.team && page !== 'public' ? (
              <Link href={`/app/nfl/${player.team}`} title={teamName ?? undefined} className="transition-colors hover:text-accent">
                {teamText}
              </Link>
            ) : (
              teamText && <span>{teamText}</span>
            )}
            {parts.primary.map((p) => (
              <span key={p.key} className="flex items-center gap-[7px]" data-identity={p.key}>
                <span aria-hidden className="text-n-7">·</span>
                <span className="fs-num">{p.text}</span>
              </span>
            ))}
          </div>
          {parts.secondary.length > 0 && (
            <p className="fs-num mt-1 text-[10px] font-medium text-n-6" data-player-vitals-line>
              {parts.secondary.map((p, i) => (
                <span key={p.key} data-identity={p.key}>
                  {i > 0 && ' · '}
                  {p.text}
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
