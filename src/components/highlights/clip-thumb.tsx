'use client'

import { useState } from 'react'

import { YouTubeBadge } from '@/components/mobile/lists/lists-parts'
import { Icon } from '@/components/ui/icon'
import type { HighlightClip } from '@/lib/highlights/types'
import { cn } from '@/lib/utils'

import { durationLabel } from './highlights-ops'

/** YouTube answers a missing thumbnail with a 120px-wide grey picture. */
const MISSING_THUMB_WIDTH = 120

/** A Short's true upright picture. Not every Short has one. */
const uprightThumb = (id: string) => `https://i.ytimg.com/vi/${id}/oardefault.jpg`

/**
 * A clip's picture on both layouts: a box that holds its size while the image
 * loads, a white play mark, and the video's length. A picture that fails
 * leaves the box's own neutral fill (`className` gives it, per theme).
 *
 * `shape="tall"` is the 9:16 card: the upright picture when there is one,
 * else the middle of the stored wide one, which is where YouTube puts it.
 *
 * A plain lazy `<img>` straight from YouTube, never Vercel's image optimiser.
 */
export function ClipThumb({
  clip,
  className,
  hero = false,
  shape = 'wide',
  mark = true,
}: {
  clip: Pick<HighlightClip, 'thumbnailUrl' | 'durationSeconds'> & Partial<Pick<HighlightClip, 'youtubeId' | 'playsHere'>>
  shape?: 'wide' | 'tall'
  className?: string
  /** The hub's large picture: bigger mark, loaded at once. */
  hero?: boolean
  /** false = the picture alone, for a small one in a list. */
  mark?: boolean
}) {
  const [failed, setFailed] = useState<readonly string[]>([])
  const duration = durationLabel(clip.durationSeconds)
  const src = [shape === 'tall' && clip.playsHere && clip.youtubeId ? uprightThumb(clip.youtubeId) : '', clip.thumbnailUrl].find(
    (url) => url !== '' && !failed.includes(url),
  )
  const fail = (url: string) => setFailed((f) => (f.includes(url) ? f : [...f, url]))
  return (
    <span
      className={cn('relative block overflow-hidden', shape === 'tall' ? 'aspect-[9/16]' : 'aspect-video', className)}
      data-clip-thumb={src ? 'image' : 'fallback'}
    >
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail; not sent through image optimisation
        <img
          src={src}
          alt=""
          loading={hero ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onError={() => fail(src)}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= MISSING_THUMB_WIDTH) fail(src)
          }}
          className="absolute inset-0 size-full object-cover"
        />
      )}
      {!mark ? null : clip.playsHere ? (
        <span className="absolute left-1/2 top-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-pill bg-white text-black shadow-m-on-media">
          <Icon name="play" size={16} />
        </span>
      ) : (
        <YouTubeBadge
          size="lg"
          on="media"
          className={cn(
            'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2',
            hero && 'h-11 w-16 rounded-xl [&_svg]:size-5',
          )}
        />
      )}
      {duration && (
        <span className="absolute bottom-1.5 right-1.5 rounded-sm bg-black/75 px-[5px] py-[2px] text-[10px] font-semibold leading-[13px] text-white">
          {duration}
        </span>
      )}
    </span>
  )
}
