import type { Tab } from '@/components/mobile/player/mobile-player-profile'

/** The phone profile's tabs as the player page's `?tab=` keys. The desktop page
 *  has no tab for the last three and opens Overview. */
export const PAGE_TAB_KEY: Record<Tab, string> = {
  summary: 'overview',
  highlights: 'highlights',
  log: 'log',
  history: 'stats',
  leagues: 'leagues',
  tx: 'transactions',
  team: 'team',
}

/** The profile's tab for a `?tab=` key; Summary for one it doesn't have. */
export function profileTabFor(key: string | null | undefined): Tab {
  return (Object.keys(PAGE_TAB_KEY) as Tab[]).find((tab) => PAGE_TAB_KEY[tab] === key) ?? 'summary'
}
