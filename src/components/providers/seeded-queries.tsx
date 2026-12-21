'use client'

import { useSyncExternalStore, type ReactNode } from 'react'

import { useSeedQueries } from '@/hooks/use-seed-queries'
import type { SeedEntry } from '@/hooks/use-seed-queries-ops'

const never = () => () => {}

/**
 * Renders `children` over data the server already loaded for them
 * (`entries`, written into the query cache by `useSeedQueries`) — in the
 * browser only.
 *
 * WHY THE SERVER'S HTML IS `fallback` AND NOT THE CONTENT. These pages print
 * times in the viewer's own locale and time zone, which the server does not
 * know: content rendered on the server would not match the browser's, and
 * React throws a page's HTML away when they differ. So the server renders
 * `fallback` (the page's loading outline — what these pages have always
 * rendered on the server), the browser's first render — the one that
 * attaches to that HTML — renders `fallback` too, and the content mounts on
 * the render straight after it, already holding its data.
 *
 * That holds whatever is in the cache by then. Without it, a part of the
 * page that attaches late (anything under its own Suspense boundary) could
 * find data some earlier part had already put in the cache, render content
 * where the server rendered an outline, and have its HTML thrown away.
 *
 * `fallback` must be what the children themselves render while their data is
 * loading, so nothing shifts when the content takes its place.
 */
export function SeededQueries({
  seedId,
  entries,
  fallback,
  children,
}: {
  seedId: string
  entries: readonly SeedEntry[]
  fallback: ReactNode
  children: ReactNode
}) {
  // false on the server and while attaching to its HTML; true on every
  // render that starts in the browser (moving between pages mounts the
  // content at once).
  const inBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
  if (!inBrowser) return fallback
  return (
    <Seed seedId={seedId} entries={entries}>
      {children}
    </Seed>
  )
}

function Seed({ seedId, entries, children }: { seedId: string; entries: readonly SeedEntry[]; children: ReactNode }) {
  useSeedQueries(seedId, entries)
  return children
}
