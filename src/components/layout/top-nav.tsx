'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { LogoTile, Wordmark } from '@/components/landing/fieldscout-logo'
import { AccountMenu } from '@/components/layout/account-menu'
import { MainNav } from '@/components/layout/main-nav'
import { TopSearch } from '@/components/layout/top-search'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Icon } from '@/components/ui/icon'
import { useAuth } from '@/hooks/use-auth'
import { useNotifications } from '@/hooks/use-notifications'
import { featureFlags } from '@/lib/feature-flags'
import { cn } from '@/lib/utils'
import { useRailStore } from '@/stores/rail-store'
import { useUIStore } from '@/stores/ui-store'
import { signUpHref } from '@/utils/after-sign-up'

interface TopNavProps {
  variant?: 'app' | 'guest'
}

/**
 * v7 top bar — 48px, white, light hairline below; spans the whole app. Logo
 * tile + wordmark left; in the app, the main menu beside it (`MainNav` — all
 * of the main navigation lives here, Chris 2026-12-30); search,
 * notifications, Create and the account avatar on the right. Guest pages get
 * search (signed in) or sign in / sign up.
 *
 * On a phone (guest pages only: the app has its dock) the bell links to the
 * notifications page instead of opening the right-side panel.
 */
export function TopNav({ variant = 'app' }: TopNavProps) {
  const { user } = useAuth()
  const pathname = usePathname()
  const isSignedIn = Boolean(user)
  const showAppNav = isSignedIn && variant === 'app'

  return (
    <header className="sticky top-0 z-40 flex h-header shrink-0 items-center gap-[5px] border-b border-n-4 bg-white pl-[15px] pr-3.5">
      <Link
        href={isSignedIn ? '/app' : '/'}
        aria-label="FieldScout home"
        className="flex shrink-0 items-center gap-2 pr-[7px] transition-opacity hover:opacity-70"
      >
        <LogoTile size={24} />
        <Wordmark height={11} />
      </Link>

      {variant === 'app' && <MainNav />}

      <div className="flex-1" />

      {isSignedIn ? (
        <>
          <div className={cn('hidden min-w-0', variant === 'guest' ? 'block w-[220px]' : 'xl:w-[200px] desk:block')}>
            <TopSearch compact={variant === 'app'} />
          </div>
          <NotificationBell />
          {showAppNav && <CreateMenu />}
          <div className="ml-[3px]">
            <AccountMenu variant="topbar" />
          </div>
        </>
      ) : (
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="md" asChild>
            <Link href="/login">Sign in</Link>
          </Button>
          <Button variant="blue" size="md" asChild>
            <Link href={signUpHref(pathname)}>Sign up</Link>
          </Button>
        </div>
      )}
    </header>
  )
}

/**
 * Bell with v7's blue unseen-count pill. On desktop it opens the
 * notifications panel in the right-side bar; on a phone (no right-side bar)
 * it goes to the notifications page.
 */
function NotificationBell() {
  const { data } = useNotifications()
  const unread = data?.unreadCount ?? 0
  const openTool = useRailStore((s) => s.openTool)
  const toggleTool = useRailStore((s) => s.toggleTool)
  const label = unread > 0 ? `Notifications (${unread} unread)` : 'Notifications'
  const badge =
    unread > 0 ? (
      <span className="fs-num absolute -right-0.5 -top-0.5 inline-flex h-count-chip min-w-count-chip items-center justify-center rounded-pill bg-accent px-1 text-[9px] font-bold leading-none text-white">
        {unread > 9 ? '9+' : unread}
      </span>
    ) : null
  const base =
    'relative ml-[3px] inline-flex size-btn-md shrink-0 items-center justify-center rounded-pill text-ink transition-colors hover:bg-surface-hover'

  return (
    <>
      <Link href="/app/notifications" aria-label={label} className={cn(base, 'desk:hidden')}>
        <Icon name="notification" size={15} />
        {badge}
      </Link>
      <button
        type="button"
        aria-label={label}
        aria-pressed={openTool === 'notifications'}
        title="Notifications"
        onClick={() => toggleTool('notifications')}
        className={cn(base, 'hidden desk:inline-flex', openTool === 'notifications' && 'bg-surface-hover')}
      >
        <Icon name="notification" size={15} />
        {badge}
      </button>
    </>
  )
}

/**
 * v7 Create menu — a secondary "Create" button whose menu holds the things
 * you can start from anywhere. Only entries the app already supports appear:
 * a new list always; leagues and practice drafts with their release flags.
 */
function CreateMenu() {
  const setCreateListOpen = useUIStore((s) => s.setCreateListOpen)
  const setSeedPlayerId = useUIStore((s) => s.setCreateListSeedPlayerId)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="stroke" size="md" className="ml-0.5 max-sm:w-btn-md max-sm:px-0" aria-label="Create">
          <Icon name="plus" />
          <span className="max-sm:hidden">Create</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={7} className="w-[221px]">
        <DropdownMenuItem
          onSelect={() => {
            setSeedPlayerId(null)
            setCreateListOpen(true)
          }}
        >
          <Icon name="list" size={13} />
          New list
        </DropdownMenuItem>
        {featureFlags.leagues && (
          <DropdownMenuItem asChild>
            <Link href="/app/leagues">
              <Icon name="cup" size={13} />
              Create or join a league
            </Link>
          </DropdownMenuItem>
        )}
        {featureFlags.mockDrafts && (
          <DropdownMenuItem asChild>
            <Link href="/app/mocks">
              <Icon name="rocket" size={13} />
              Start a mock draft
            </Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
