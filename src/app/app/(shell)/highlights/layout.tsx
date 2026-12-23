import { redirect } from 'next/navigation'

import { featureFlags } from '@/lib/feature-flags'

/** Release gate: Highlights is unreachable, even by direct URL, until the
 *  `highlights` flag is on. */
export default function HighlightsGate({ children }: { children: React.ReactNode }) {
  if (!featureFlags.highlights) redirect('/app')
  return <>{children}</>
}
