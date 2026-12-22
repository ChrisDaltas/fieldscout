'use client'

import { useState } from 'react'

import { YouTubeBadge } from '@/components/mobile/lists/lists-parts'
import type { HighlightClip } from '@/lib/highlights/types'
import { cn } from '@/lib/utils'

import { durationLabel } from './highlights-ops'

/** YouTube answers a missing thumbnail with a 120px-wide grey picture. */
const MISSING_THUMB_WIDTH = 120

/**
 * A clip's picture on both layouts: a 16:9 box that holds its size while the
 * image loads, the white play mark, and the video's length. A picture that
 * fails leaves the box's own neutral fill (`className` gives it, per theme).
 *
 * A plain lazy `<img>` straight from YouTube, never Vercel's image optimiser.
 */
export function ClipThumb({
  clip,
  className,
  hero = false,
}: {
  clip: Pick<HighlightClip, 'thumbnailUrl' | 'durationSeconds'>
  className?: string
  /** The hub's large picture: bigger mark, loaded at once. */
  hero?: boolean
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const duration = durationLabel(clip.durationSeconds)
  const showImage = clip.thumbnailUrl !== '' && failed !== clip.thumbnailUrl
  return (
    <span className={cn('relative block aspect-video overflow-hidden', className)} data-clip-thumb={showImage ? 'image' : 'fallback'}>
      {showImage && (
        // eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail; not sent through image optimisation
        <img
          src={clip.thumbnailUrl}
          alt=""
          loading={hero ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onError={() => setFailed(clip.thumbnailUrl)}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= MISSING_THUMB_WIDTH) setFailed(clip.thumbnailUrl)
          }}
          className="absolute inset-0 size-full object-cover"
        />
      )}
      <YouTubeBadge
        size="lg"
        on="media"
        className={cn(
          'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2',
          hero && 'h-11 w-16 rounded-xl [&_svg]:size-5',
        )}
      />
      {duration && (
        <span className="absolute bottom-1.5 right-1.5 rounded-sm bg-black/75 px-[5px] py-[2px] text-[10px] font-semibold leading-[13px] text-white">
          {duration}
        </span>
      )}
    </span>
  )
}
