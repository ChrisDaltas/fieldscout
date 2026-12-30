import Link from 'next/link'

import type { HighlightClip } from '@/lib/highlights/types'

import { ClipFrame, Foot, NAME_LINK, Source } from './clip-frame'
import { clipContext, clipTitle, playerHighlightsHref, pointsLabel } from './highlights-ops'

/** One clip on desktop, video or reel. The player's name opens his highlights
 *  (`linkPlayer={false}` on his own list). */
export function ClipCard({ clip, onOpen, linkPlayer = true }: { clip: HighlightClip; onOpen?: () => void; linkPlayer?: boolean }) {
  const { featured } = clip
  const points = pointsLabel(featured?.points)
  const context = clipContext(clip)
  const title = clipTitle(clip.title)
  const name =
    featured &&
    (linkPlayer ? (
      <Link href={playerHighlightsHref(featured.id)} className={NAME_LINK}>
        {featured.name}
      </Link>
    ) : (
      <span className="truncate font-semibold text-ink">{featured.name}</span>
    ))
  return (
    <ClipFrame clip={clip} onOpen={onOpen}>
      {(end) => (
        <>
          <h3 className="line-clamp-2 min-h-8 text-[12px] font-semibold leading-4 tracking-[-0.01em] text-ink" title={title}>
            {title}
          </h3>
          {clip.isShort ? (
            <>
              {name && <p className="flex text-[11px] leading-[15px]">{name}</p>}
              <Foot start={context ?? clip.sourceLabel} points={points} end={end} />
            </>
          ) : (
            <>
              <Foot
                start={
                  <>
                    {name}
                    {name && context && ' · '}
                    {context}
                  </>
                }
                points={points}
              />
              <Source label={clip.sourceLabel} end={end} />
            </>
          )}
        </>
      )}
    </ClipFrame>
  )
}
