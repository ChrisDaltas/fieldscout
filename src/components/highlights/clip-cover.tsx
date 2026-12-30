import type { HighlightClip } from '@/lib/highlights/types'
import { youTubeWatchUrl } from '@/utils/youtube'

import { clipLinkLabel, clipPlayLabel } from './highlights-ops'

/** The one control that covers a clip's whole card, on both layouts: a button
 *  that opens the viewer, or without `onOpen` a link to YouTube. */
export function ClipCover({ clip, onOpen, className }: { clip: HighlightClip; onOpen?: () => void; className: string }) {
  return onOpen ? (
    <button type="button" onClick={onOpen} aria-label={clipPlayLabel(clip)} className={className} />
  ) : (
    <a href={youTubeWatchUrl(clip.youtubeId)} target="_blank" rel="noopener noreferrer" aria-label={clipLinkLabel(clip)} className={className} />
  )
}
