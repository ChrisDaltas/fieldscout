'use client'

/** Both clip viewers, for the player views: their code loads when a clip is
 *  about to be opened, not with the page. */
import dynamic from 'next/dynamic'

export const loadClipViewer = () => import('./clip-viewer').then((m) => m.ClipViewer)
export const loadMClipViewer = () => import('@/components/mobile/highlights/m-clip-viewer').then((m) => m.MClipViewer)

export const ClipViewer = dynamic(loadClipViewer, { ssr: false })
export const MClipViewer = dynamic(loadMClipViewer, { ssr: false })
