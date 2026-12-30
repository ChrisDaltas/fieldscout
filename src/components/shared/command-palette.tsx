'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'

import { HealthTag } from '@/components/players/health-tag'
import { PositionBadge } from '@/components/players/position-badge'
import { PlayerAvatarImage } from '@/components/players/player-image'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { Icon, type IconName } from '@/components/ui/icon'
import { inAppListHref } from '@/components/mobile/community/community-ops'
import { UserAvatar } from '@/components/ui/user-avatar'
import { communitySearchHref } from '@/lib/community/community-search'
import { featureFlags } from '@/lib/feature-flags'
import { useAuth } from '@/hooks/use-auth'
import { useLayoutModeValue } from '@/hooks/use-layout-mode'
import { openPlayer } from '@/hooks/use-open-player'
import { searchInHand } from '@/hooks/use-player-pool'
import { useUIStore } from '@/stores/ui-store'
import { profileHrefFor } from './username-link-ops'

interface PlayerHit {
  id: string
  full_name: string
  position: string
  team: string | null
  headshot_url: string | null
  status: string | null
}

interface UserHit {
  type: 'user'
  id: string
  username: string
  avatar_url: string | null
}

interface ListHit {
  type: 'list'
  id: string
  title: string
  slug: string
  owner_username: string | null
  position_filter: string | null
  player_count: number
}

interface NavTarget {
  label: string
  href: string
  icon: IconName
  keywords?: string
}

// Quick-nav targets mirror the sidebar IA (routes stay as-is during the
// reskin — docs/redesign-plan.md D1/D2). Release-gated surfaces drop out so
// the palette never offers a route that 404s.
const NAV_TARGETS: NavTarget[] = [
  { label: 'Home', href: '/app', icon: 'dashboard', keywords: 'hub feed' },
  ...(featureFlags.community
    ? [
        {
          label: 'Community',
          href: '/app/explore',
          icon: 'team',
          keywords: 'explore social feed',
        } as NavTarget,
      ]
    : []),
  ...(featureFlags.bigBoard
    ? [{ label: 'Big board', href: '/app/big-board', icon: 'level' } as NavTarget]
    : []),
  ...(featureFlags.weeklyRanks
    ? [
        {
          label: 'Weekly ranks',
          href: '/app/weekly-ranks',
          icon: 'calendar',
        } as NavTarget,
      ]
    : []),
  { label: 'My stats', href: '/app/stats', icon: 'chart', keywords: 'cred accuracy' },
  {
    label: 'Players',
    href: '/app/research',
    icon: 'table',
    keywords: 'research stats browse',
  },
  ...(featureFlags.highlights
    ? [{ label: 'Highlights', href: '/app/highlights', icon: 'play', keywords: 'video clips youtube' } as NavTarget]
    : []),
  { label: 'Lists', href: '/app/lists', icon: 'list' },
  ...(featureFlags.startOrSit
    ? [{ label: 'Start or sit', href: '/app/start-or-sit', icon: 'sort' } as NavTarget]
    : []),
  ...(featureFlags.teams
    ? [{ label: 'Teams', href: '/app/teams', icon: 'layers' } as NavTarget]
    : []),
  // Leagues are release-gated (mock UI until the league backend ships).
  ...(featureFlags.leagues
    ? [{ label: 'Leagues', href: '/app/leagues', icon: 'cup' } as NavTarget]
    : []),
  { label: 'Settings', href: '/app/settings', icon: 'setup', keywords: 'account' },
]

const PLAYER_HITS = 8
const NO_PLAYERS: { term: string; rows: PlayerHit[] } = { term: '', rows: [] }
const SEARCH_FAILED = 'Couldn’t search players. Try again.'

/**
 * The search overlay — one surface for players, lists, users, and quick nav
 * on the v7 Command primitives (white menu panel, 31px rows, sunken active
 * row, 9px grey group headings). Opens via Cmd+K (here), "/" (sidebar), and the search
 * triggers in the sidebar, top bar, and bottom tabs.
 */
export function CommandPalette() {
  const router = useRouter()
  const isOpen = useUIStore((s) => s.isCommandPaletteOpen)
  const setOpen = useUIStore((s) => s.setCommandPaletteOpen)
  const toggle = useUIStore((s) => s.toggleCommandPalette)
  // A person opens inside the app in the phone layout (an iPad with a
  // keyboard), and on desktop while Community is on (plan C6); their public
  // page otherwise (`profileHrefFor`).
  const layout = useLayoutModeValue()
  // Whose lists are yours: they open on your Lists, someone else's on
  // Community's list page (plan C5, `inAppListHref`).
  const { profile } = useAuth()

  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const queryClient = useQueryClient()
  // What's typed, matched against the players already in this browser: shown
  // on every keystroke, until the server has answered that same term.
  const typed = query.trim()
  const inHand = useMemo(
    () => (isOpen && typed ? searchInHand(queryClient, typed, { limit: PLAYER_HITS }) : undefined),
    [isOpen, typed, queryClient],
  )
  // The server's players, with the term they answer.
  const [found, setFound] = useState<{ term: string; rows: PlayerHit[] }>(NO_PLAYERS)
  const [lists, setLists] = useState<ListHit[]>([])
  const [users, setUsers] = useState<UserHit[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [failed, setFailed] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  // Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [toggle])

  // Debounce query
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 300)
    return () => clearTimeout(id)
  }, [query])

  // Reset query when closed
  useEffect(() => {
    if (!isOpen) {
      setQuery('')
      setFound(NO_PLAYERS)
      setLists([])
      setUsers([])
    }
  }, [isOpen])

  // Live search: players + community (lists, users)
  useEffect(() => {
    if (!debounced) {
      setFound(NO_PLAYERS)
      setLists([])
      setUsers([])
      setIsSearching(false)
      return
    }
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setIsSearching(true)
    setFailed(false)

    const params = new URLSearchParams({ q: debounced, limit: String(PLAYER_HITS) })
    const playersReq = fetch(`/api/players/search?${params}`, {
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw new Error(`Player search failed (${r.status})`)
        return r.json()
      })
      .then((data: { results?: PlayerHit[] }) => setFound({ term: debounced, rows: data.results ?? [] }))
      .catch(() => {
        // A failed search leaves the matches in hand, and with none it says
        // so — it never answers "No matches".
        if (controller.signal.aborted) return
        setFound(NO_PLAYERS)
        setFailed(true)
      })
    const communityReq = fetch(communitySearchHref(debounced, 8), {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((data: { lists?: ListHit[]; users?: UserHit[] }) => {
        setLists(data.lists ?? [])
        setUsers(data.users ?? [])
      })

    Promise.allSettled([playersReq, communityReq]).then(() => {
      if (!controller.signal.aborted) setIsSearching(false)
    })

    return () => controller.abort()
  }, [debounced])

  const navigate = (href: string) => {
    setOpen(false)
    router.push(href)
  }

  const players: PlayerHit[] = !typed ? [] : found.term === typed ? found.rows : (inHand ?? found.rows)
  const hasHits = players.length + lists.length + users.length > 0

  return (
    <CommandDialog open={isOpen} onOpenChange={setOpen}>
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search players, lists, users…"
      />
      <CommandList>
        <CommandEmpty>{isSearching ? 'Searching…' : failed ? SEARCH_FAILED : 'No matches'}</CommandEmpty>

        {players.length > 0 && (
          <CommandGroup heading="Players">
            {players.map((player) => (
              <CommandItem
                key={player.id}
                data-warm-player={player.id}
                value={`${player.full_name} ${player.id}`}
                onSelect={() => {
                  // D494 (R1530): the pick opens the mini card first, like every
                  // player click. Open after the palette's own Dialog has closed
                  // so focus lands on the card, not on a dead element (R1510).
                  setOpen(false)
                  requestAnimationFrame(() => openPlayer(player.id))
                }}
              >
                <Avatar className="h-6 w-6">
                  <PlayerAvatarImage player={player} alt={player.full_name} />
                  <AvatarFallback className="text-[9px]">
                    {initialsOf(player.full_name)}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 truncate">
                  {player.full_name}
                </span>
                <PositionBadge position={player.position} size="sm" />
                <HealthTag status={player.status} />
                {player.team && (
                  <span className="text-[10px] font-medium text-n-6">
                    {player.team}
                  </span>
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {lists.length > 0 && (
          <CommandGroup heading="Lists & rankings">
            {lists.map((list) => (
              <CommandItem
                key={list.id}
                value={`${list.title} ${list.id}`}
                onSelect={() =>
                  // While Community is on: someone else's list inside the app
                  // on Community's list page, your own on your Lists (plan
                  // C5). Off, Lists as before.
                  navigate(
                    inAppListHref(list.id, featureFlags.community, {
                      own: Boolean(profile?.username) && list.owner_username === profile?.username,
                      otherwise: `/app/lists/${list.id}`,
                    }),
                  )
                }
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-control text-ink">
                  <Icon name="list" size={12} className="!size-3" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span className="truncate">{list.title}</span>
                  <span className="truncate text-[10px] font-medium text-n-6">
                    {list.owner_username ? `by @${list.owner_username}` : 'List'}
                    {list.player_count > 0 && (
                      <>
                        {' · '}
                        <span className="fs-num">{list.player_count}</span> players
                      </>
                    )}
                  </span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {users.length > 0 && (
          <CommandGroup heading="Users">
            {users.map((u) => (
              <CommandItem
                key={u.id}
                value={`${u.username} ${u.id}`}
                onSelect={() => navigate(profileHrefFor(u.username, layout, featureFlags.community))}
              >
                <UserAvatar
                  src={u.avatar_url}
                  name={u.username}
                  className="h-6 w-6 shrink-0"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">@{u.username}</span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {hasHits && <CommandSeparator />}

        <CommandGroup heading="Go to">
          {NAV_TARGETS.map((target) => (
            <CommandItem
              key={target.href}
              value={`${target.label} ${target.keywords ?? ''} ${target.href}`}
              onSelect={() => navigate(target.href)}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-control text-ink">
                <Icon name={target.icon} size={12} className="!size-3" />
              </span>
              <span>{target.label}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}

function initialsOf(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
}
