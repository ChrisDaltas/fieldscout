import Link from 'next/link'

import { ClipThumb } from '@/components/highlights/clip-thumb'
import { clipContext, clipLinkLabel, playerHighlightsHref, pointsLabel } from '@/components/highlights/highlights-ops'
import { MIcon } from '@/components/mobile/ui/m-icon'
import type { HighlightClip } from '@/lib/highlights/types'
import { cn } from '@/lib/utils'
import { youTubeWatchUrl } from '@/utils/youtube'

/**
 * One clip on the phone: `tile` in the hub's sideways rows, `row` (picture
 * left, words right) in a player's or team's list. The title's link covers
 * the whole card and opens YouTube; the player's name opens his highlights
 * (not on his own list, `linkPlayer={false}`).
 */
export function MClipCard({
  clip,
  layout = 'tile',
  linkPlayer = true,
}: {
  clip: HighlightClip
  layout?: 'tile' | 'row'
  linkPlayer?: boolean
}) {
  const row = layout === 'row'
  const points = pointsLabel(clip.featured?.points)
  const context = clipContext(clip)
  return (
    <article
      className={cn('relative flex active:opacity-70', row ? 'gap-3 py-2.5' : 'h-full flex-col gap-2')}
      data-clip-card={clip.youtubeId}
    >
      <ClipThumb clip={clip} className={cn('flex-none rounded-[14px] bg-m-b3', row && 'w-[150px] self-start')} />
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <h3 className="line-clamp-2 text-[14px] font-semibold leading-[18px] tracking-[-0.01em] text-m-t1">
          <a
            href={youTubeWatchUrl(clip.youtubeId)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={clipLinkLabel(clip)}
            className="after:absolute after:inset-0"
          >
            {clip.title}
          </a>
        </h3>
        {(clip.featured || context) && (
          <p className="truncate text-[12px] font-medium leading-4 text-m-t3" data-clip-meta>
            {clip.featured &&
              (linkPlayer ? (
                <Link href={playerHighlightsHref(clip.featured.id)} className="relative z-[1] font-semibold text-m-t1">
                  {clip.featured.name}
                </Link>
              ) : (
                <span className="font-semibold text-m-t1">{clip.featured.name}</span>
              ))}
            {clip.featured && context && ' · '}
            {context}
          </p>
        )}
        <p className="flex items-center gap-1 text-[12px] font-medium leading-4 text-m-t3">
          {points && <span className="fs-num flex-none font-semibold text-m-t1">{points} ·</span>}
          <span className="min-w-0 truncate">{clip.sourceLabel}</span>
          <MIcon name="external" size={11} stroke={1.8} className="flex-none" />
        </p>
      </div>
    </article>
  )
}
