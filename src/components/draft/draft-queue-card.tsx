'use client'

import { HealthTag } from '@/components/players/health-tag'
import { PROJ_TEXT } from '@/components/players/projected-points'
import { cn } from '@/lib/utils'
import { PlayerAvatarImage } from '@/components/players/player-image'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import type { BuilderPlayer } from '@/components/lists/builder/types'
import { PositionBadge } from '@/components/players/position-badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { usePlayerWindowsStore } from '@/stores/player-windows-store'

interface DraftQueueCardProps {
  queue: BuilderPlayer[]
  onRemove: (playerId: string) => void
}

function initialsFor(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
}

/** Your queue — ordinal, headshot, position, name, projection. Queue order
 *  is local state owned by the room. */
// TODO(live-draft): persist the queue to the draft service so it survives
// reloads and can auto-pick when the clock runs out.
export function DraftQueueCard({ queue, onRemove }: DraftQueueCardProps) {
  const openPlayer = usePlayerWindowsStore((s) => s.open)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your Targets</CardTitle>
      </CardHeader>
      <CardContent>
        {queue.length === 0 ? (
          <p className="py-6 text-center text-[11px] font-medium text-n-6">
            Add players from best available so a plan is ready when the
            clock hits you.
          </p>
        ) : (
          <div className="flex flex-col">
            {queue.map((player, i) => (
              <div
                key={player.id}
                className="group flex h-[42px] items-center gap-2 rounded-lg px-1.5 transition-colors hover:bg-surface-sunken"
              >
                <span className="fs-num w-4 shrink-0 text-[11px] font-medium text-n-6">
                  {i + 1}
                </span>
                <Avatar className="h-6 w-6 shrink-0">
                  <PlayerAvatarImage player={player} alt={player.full_name} />
                  <AvatarFallback className="text-[9px]">
                    {initialsFor(player.full_name)}
                  </AvatarFallback>
                </Avatar>
                <PositionBadge
                  position={player.position}
                  size="sm"
                  className="shrink-0"
                />
                <HealthTag status={player.status} />
                <button
                  type="button"
                  onClick={() => openPlayer(player.id)}
                  className="min-w-0 flex-1 cursor-pointer truncate text-left text-[12px] font-semibold leading-tight hover:text-accent-strong hover:underline hover:underline-offset-2 focus:outline-none focus-visible:underline"
                >
                  {player.full_name}
                </button>
                <span className={cn('fs-num shrink-0 text-[10px] font-semibold', PROJ_TEXT)}>
                  Proj{' '}
                  {player.projected_pts != null
                    ? player.projected_pts.toFixed(1)
                    : '—'}
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(player.id)}
                  aria-label={`Remove ${player.full_name} from Targets`}
                  className="shrink-0 rounded-pill p-1 text-n-6 opacity-0 transition-all hover:bg-negative-soft hover:text-negative-strong focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Icon name="close" size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
