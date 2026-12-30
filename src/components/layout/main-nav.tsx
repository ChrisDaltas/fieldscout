'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Icon, type IconName } from '@/components/ui/icon'
import { segmentItemVariants } from '@/components/ui/tabs'
import { useLeagues } from '@/hooks/use-leagues'
import { useSlidingPill } from '@/hooks/use-sliding-pill'
import { featureFlags } from '@/lib/feature-flags'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores/ui-store'

interface NavEntry {
  href: string
  label: string
  icon: IconName
  matchPrefix?: string
}

// Primary nav per the redesign IA. Routes stay as-is during the reskin
// (docs/redesign-plan.md D1/D2): "Players" points at the research table,
// Community lives at /app/explore, My Stats at /app/stats.
// Surfaces outside the 2026 go-live scope drop out with their own release
// flag and come back as each one is reskinned.
//
// Community sits in the main menu right after Lists, behind its own switch
// (Chris, 2026-10-27; Community launch plan C7, readiness F3). It used to be
// under More, closed by default, while the phone gave it a main tab. With the
// rankings rows on, it stays right after Lists. `main-nav.render.test.ts`
// pins the order with the switch on and off.
const PRIMARY: NavEntry[] = [
  { href: '/app', label: 'Home', icon: 'dashboard' },
  { href: '/app/lists', label: 'Lists', icon: 'list', matchPrefix: '/app/lists' },
  ...(featureFlags.community
    ? [
        {
          href: '/app/explore',
          label: 'Community',
          icon: 'team',
          matchPrefix: '/app/explore',
        } as NavEntry,
      ]
    : []),
  ...(featureFlags.bigBoard
    ? [
        {
          href: '/app/big-board',
          label: 'Big Board',
          icon: 'layers',
          matchPrefix: '/app/big-board',
        } as NavEntry,
      ]
    : []),
  ...(featureFlags.weeklyRanks
    ? [
        {
          href: '/app/weekly-ranks',
          label: 'Rankings',
          icon: 'level',
          matchPrefix: '/app/weekly-ranks',
        } as NavEntry,
      ]
    : []),
  {
    href: '/app/research',
    label: 'Players',
    icon: 'table',
    matchPrefix: '/app/research',
  },
  ...(featureFlags.highlights
    ? [
        {
          href: '/app/highlights',
          label: 'Highlights',
          icon: 'play',
          matchPrefix: '/app/highlights',
        } as NavEntry,
      ]
    : []),
]

const MORE_ITEMS: NavEntry[] = [
  {
    href: '/app/stats',
    label: 'My stats',
    icon: 'chart',
    matchPrefix: '/app/stats',
  },
  {
    href: '/app/trade-calculator',
    label: 'Trade calculator',
    icon: 'transfer',
    matchPrefix: '/app/trade-calculator',
  },
  // Practice drafts (MP.9; ruling §3.7). Gated on `mockDrafts` and nothing
  // else — with `leagues` off this row still renders, which is the whole of
  // E79/D231(3). The mobile half of this row lives in `more-sheet.tsx`: the
  // two lists are deliberately separate (form factors show different
  // overflow), and `more-lists.test.ts` pins that they agree about the
  // entries they share.
  ...(featureFlags.mockDrafts
    ? [
        {
          href: '/app/mocks',
          label: 'Mock Drafts',
          icon: 'rocket',
          matchPrefix: '/app/mocks',
        } as NavEntry,
      ]
    : []),
]

const ROLE_LABEL: Record<string, string> = {
  commissioner: 'Commissioner',
  co_commissioner: 'Co-commissioner',
  manager: 'Manager',
}

/** Two-letter initials for a league crest tile. */
function leagueInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function isActive(pathname: string, item: NavEntry): boolean {
  if (item.href === '/app') return pathname === '/app'
  return Boolean(item.matchPrefix && pathname.startsWith(item.matchPrefix))
}

const navItem = cn(segmentItemVariants({ appearance: 'boxed', shape: 'label' }), 'h-btn-md shrink-0 data-[state=inactive]:text-n-3')

/**
 * The main menu, in the top bar (Chris, 2026-12-30: "remove the left hand
 * sidebar so that we have more room for the main app on the page and have all
 * of the navigation in the top bar"). The current page is a raised key, as in
 * every tab row, and it slides to the next one. Leagues and More open menus;
 * a league's own pages are in the left sidebar while you're in it
 * (`leagues/league-sidebar.tsx`). Desktop only: the phone has its dock.
 */
export function MainNav() {
  const pathname = usePathname() ?? ''
  const setPaletteOpen = useUIStore((s) => s.setCommandPaletteOpen)
  const slidingRef = useSlidingPill<HTMLElement>(null)

  // "/" opens search from anywhere (Cmd+K stays wired in command-palette).
  useEffect(() => {
    const onSlash = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const typing =
        t &&
        (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
      if (e.key === '/' && !typing) {
        e.preventDefault()
        setPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', onSlash)
    return () => window.removeEventListener('keydown', onSlash)
  }, [setPaletteOpen])

  return (
    <nav ref={slidingRef} aria-label="Main navigation" className="ml-1 hidden shrink-0 items-center gap-0.5 desk:flex">
      {PRIMARY.map((item) => {
        const active = isActive(pathname, item)
        return (
          <Link
            key={item.href}
            href={item.href}
            data-state={active ? 'active' : 'inactive'}
            aria-current={active ? 'page' : undefined}
            className={navItem}
          >
            <span>{item.label}</span>
          </Link>
        )
      })}
      {featureFlags.leagues && <LeaguesMenu pathname={pathname} />}
      <MoreMenu pathname={pathname} />
    </nav>
  )
}

/** The viewer's real leagues; in none yet, the way into one. Always in the bar
 *  (not only once the leagues have loaded), so nothing beside it shifts. */
function LeaguesMenu({ pathname }: { pathname: string }) {
  const { data: leagues } = useLeagues({ enabled: featureFlags.leagues })
  const mine = leagues ?? []

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={navItem} data-state={pathname.startsWith('/app/leagues') ? 'active' : 'inactive'}>
          Leagues
          <Icon name="arrow-bottom" size={10} className="text-n-6" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={7} className="w-[247px]">
        {mine.length > 0 && <DropdownMenuLabel>Your leagues</DropdownMenuLabel>}
        {mine.map((lg) => (
          <DropdownMenuItem key={lg.id} asChild>
            <Link href={`/app/leagues/${lg.id}`} className="gap-[9px]">
              <Crest name={lg.name} avatarUrl={lg.avatar_url} />
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <span className="truncate">{lg.name}</span>
                <span className="truncate text-[10px] font-medium text-n-6">
                  {ROLE_LABEL[lg.my_role] ?? lg.my_role}
                </span>
              </span>
              {pathname.startsWith(`/app/leagues/${lg.id}`) && <Icon name="check" size={11} className="text-accent" />}
            </Link>
          </DropdownMenuItem>
        ))}
        {mine.length > 0 && <DropdownMenuSeparator />}
        <DropdownMenuItem asChild>
          <Link href="/app/leagues">{leagues?.length === 0 ? 'Create or join a league' : 'All leagues'}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MoreMenu({ pathname }: { pathname: string }) {
  const inMore = MORE_ITEMS.some((i) => isActive(pathname, i))
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={navItem} data-state={inMore ? 'active' : 'inactive'}>
          More
          <Icon name="arrow-bottom" size={10} className="text-n-6" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={7} className="w-[190px]">
        {MORE_ITEMS.map((item) => (
          <DropdownMenuItem key={item.href} asChild>
            <Link href={item.href}>
              <Icon name={item.icon} size={13} />
              <span className="flex-1">{item.label}</span>
              {isActive(pathname, item) && <Icon name="check" size={11} className="text-accent" />}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** League crest, or its initials. */
function Crest({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  if (avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- tiny crest; next/image is overkill
    return <img src={avatarUrl} alt="" className="size-[26px] shrink-0 rounded-md object-cover" />
  }
  return (
    <span className="flex size-[26px] shrink-0 items-center justify-center rounded-md bg-ink text-[9px] font-bold text-white">
      {leagueInitials(name)}
    </span>
  )
}
