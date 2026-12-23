import Link from 'next/link'

import { Icon } from '@/components/ui/icon'
import type { HighlightClip } from '@/lib/highlights/types'
import { cn } from '@/lib/utils'
import { youTubeWatchUrl } from '@/utils/youtube'

import { ClipThumb } from './clip-thumb'
import { clipContext, clipLinkLabel, playerHighlightsHref, pointsLabel } from './highlights-ops'

/**
 * One clip that opens on YouTube (its arrow says so), on a 16:9 card. One that
 * plays here is a `ClipReelCard`. The title's link covers the whole card; the player's name sits above it
 * and opens his highlights (`linkPlayer={false}` on his own list).
 */
export function ClipCard({
  clip,
  linkPlayer = true,
  className,
}: {
  clip: HighlightClip
  linkPlayer?: boolean
  className?: string
}) {
  const points = pointsLabel(clip.featured?.points)
  const context = clipContext(clip)
  return (
    <article
      className={cn(
        'relative flex h-full flex-col overflow-hidden rounded-xl border border-n-4 bg-white transition-shadow focus-within:shadow-hard-4 hover:shadow-hard-4',
        className,
      )}
      data-clip-card={clip.youtubeId}
    >
      <ClipThumb clip={clip} className="bg-surface-pressed" />
      <div className="flex flex-1 flex-col gap-1 px-[11px] pb-[9px] pt-2">
        <h3 className="line-clamp-2 min-h-8 text-[12px] font-semibold leading-4 tracking-[-0.01em] text-ink">
          <a
            href={youTubeWatchUrl(clip.youtubeId)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={clipLinkLabel(clip)}
            title={clip.title}
            className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
          >
            {clip.title}
          </a>
        </h3>
        <div className="mt-auto flex items-center gap-2 text-[10px] font-medium leading-[14px] text-n-3">
          <p className="min-w-0 flex-1 truncate" data-clip-meta>
            {clip.featured &&
              (linkPlayer ? (
                <Link
                  href={playerHighlightsHref(clip.featured.id)}
                  className="relative z-10 font-semibold text-ink underline decoration-transparent underline-offset-2 transition-colors hover:decoration-current"
                >
                  {clip.featured.name}
                </Link>
              ) : (
                <span className="font-semibold text-ink">{clip.featured.name}</span>
              ))}
            {clip.featured && context && ' · '}
            {context}
          </p>
          {points && <span className="fs-num shrink-0 font-semibold text-ink">{points}</span>}
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-medium leading-[14px] text-n-6">
          <span className="min-w-0 flex-1 truncate">{clip.sourceLabel}</span>
          <Icon name="arrow-up-right" size={11} className="shrink-0" />
        </div>
      </div>
    </article>
  )
}
