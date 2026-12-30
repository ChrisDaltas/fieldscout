import { PlayerAvatarImage } from '@/components/players/player-image'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import type { HighlightPlayer } from '@/lib/highlights/types'
import { cn } from '@/lib/utils'

/** The picture on the card of a player with no clip: his photo, no play mark. Both layouts. */
export function PlayerPhoto({ player, shape = 'tall', className }: { player: HighlightPlayer; shape?: 'wide' | 'tall'; className?: string }) {
  return (
    <Avatar className={cn('h-auto w-full rounded-none bg-surface-control', shape === 'tall' ? 'aspect-[9/16]' : 'aspect-video', className)}>
      <PlayerAvatarImage
        player={{ id: player.id, position: player.position, team: player.team, headshot_url: player.headshotUrl }}
        className="object-contain object-bottom"
      />
      <AvatarFallback className="rounded-none bg-transparent text-[28px] font-semibold text-n-6">
        {player.name
          .split(/\s+/u)
          .slice(0, 2)
          .map((w) => w[0])
          .join('')}
      </AvatarFallback>
    </Avatar>
  )
}
