'use client'

import { useState } from 'react'

import { M_TEXT_FIELD } from '@/components/mobile/ui/m-form'
import { UsernameLink } from '@/components/shared/username-link'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { UserAvatar } from '@/components/ui/user-avatar'
import { useDebounced } from '@/hooks/use-debounced'
import { USER_SEARCH_MIN, userSearchTerm, useUserSearch, type FoundUser } from '@/hooks/use-user-search'
import { cn } from '@/lib/utils'

/**
 * Find a person on FieldScout by part of their username, and pick them — how
 * a commissioner puts someone on a team (League Import stage 2, Chris
 * 2026-12-29). One picker for both layouts: `phone` only swaps the classes.
 *
 * It never picks for you: a name from another app may be somebody else here,
 * so each row shows the photo and opens the profile beside this page, and
 * only its button picks. Someone who already has a team in the league can't
 * be picked, and says so (prevent, don't refuse).
 */
const LOOK = {
  desktop: {
    list: 'flex flex-col',
    row: 'flex items-center gap-2 py-1',
    avatar: 'size-6',
    name: 'text-[12px] font-semibold text-ink',
    note: 'text-[10px] font-medium text-n-6',
    link: 'text-[10px] font-semibold text-accent-deep underline',
  },
  phone: {
    list: 'flex flex-col',
    row: 'flex min-h-[52px] items-center gap-3 px-1 py-1.5',
    avatar: 'size-9',
    name: 'text-[15px] font-semibold text-m-t1',
    note: 'text-[12px] font-medium leading-[1.35] text-m-t3',
    link: 'text-[13px] font-semibold text-m-t1 underline',
  },
} as const

export interface UserPickerProps {
  look: keyof typeof LOOK
  /** The field's name for a screen reader. */
  label: string
  /** The row button's word ("Add", "Choose"). */
  action: string
  /** Members who already have a team in this league. */
  takenUserIds: ReadonlySet<string>
  busy?: boolean
  onPick: (user: FoundUser) => void
}

export function UserPicker({ look, label, action, takenUserIds, busy = false, onPick }: UserPickerProps) {
  const [value, setValue] = useState('')
  const typed = userSearchTerm(value)
  const term = useDebounced(typed, 200)
  const search = useUserSearch(term)
  const field = {
    type: 'text',
    value,
    placeholder: 'Search by username',
    'aria-label': label,
    autoCapitalize: 'none',
    autoComplete: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValue(e.target.value),
  } as const

  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-user-picker>
      {look === 'desktop' ? <Input {...field} /> : <input {...field} className={M_TEXT_FIELD} />}
      {typed.length >= USER_SEARCH_MIN && (
        <UserPickerResults
          look={look}
          action={action}
          takenUserIds={takenUserIds}
          busy={busy}
          onPick={onPick}
          term={typed}
          // Rows for an older term stay up while the next ones load, but
          // "no one" is only ever said about what is in the field now.
          settled={typed === term && !search.isPlaceholderData}
          users={search.data?.users}
          more={search.data?.more ?? false}
          failed={search.isError}
          onRetry={() => void search.refetch()}
        />
      )}
    </div>
  )
}

/** What came back: people, no one, still looking, or a failed search. */
export function UserPickerResults({
  look,
  action,
  takenUserIds,
  busy,
  onPick,
  term,
  settled,
  users,
  more,
  failed,
  onRetry,
}: Omit<UserPickerProps, 'label' | 'busy'> & {
  busy: boolean
  term: string
  settled: boolean
  users: FoundUser[] | undefined
  more: boolean
  failed: boolean
  onRetry: () => void
}) {
  const css = LOOK[look]
  if (failed && settled) {
    return (
      <p className={css.note} role="alert">
        The search didn’t work.{' '}
        <button type="button" onClick={onRetry} className={css.link} data-flat>
          Try again
        </button>
      </p>
    )
  }
  if (!users || (users.length === 0 && !settled)) return <p className={css.note}>Searching…</p>
  if (users.length === 0) {
    return <p className={css.note}>No one on FieldScout has a username like “{term}”.</p>
  }
  return (
    <>
      <ul className={css.list}>
        {users.map((user) => {
          const taken = takenUserIds.has(user.id)
          return (
            <li key={user.id} className={css.row}>
              <UserAvatar src={user.avatar_url} name={user.username} className={cn('flex-none', css.avatar)} />
              <span className="min-w-0 flex-1 truncate">
                <UsernameLink username={user.username} newTab className={css.name} />
              </span>
              {taken ? (
                <span className={cn('flex-none', css.note)}>Already in this league</span>
              ) : (
                <PickButton look={look} disabled={busy} onClick={() => onPick(user)} label={`${action} @${user.username}`}>
                  {action}
                </PickButton>
              )}
            </li>
          )
        })}
      </ul>
      {more && <p className={css.note}>More people match. Keep typing to narrow it down.</p>}
    </>
  )
}

function PickButton({
  look,
  label,
  disabled,
  onClick,
  children,
}: {
  look: keyof typeof LOOK
  label: string
  disabled: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  if (look === 'desktop') {
    return (
      <Button type="button" variant="blue" size="sm" disabled={disabled} onClick={onClick} aria-label={label}>
        {children}
      </Button>
    )
  }
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className="flex h-9 flex-none items-center rounded-pill bg-accent px-4 text-[13px] font-semibold text-white active:bg-accent-strong disabled:bg-m-b3s disabled:text-m-t3"
    >
      {children}
    </button>
  )
}

/** The person chosen, with a way to choose again (the takeover form). */
export function PickedUser({ look, user, onClear }: { look: keyof typeof LOOK; user: FoundUser; onClear: () => void }) {
  const css = LOOK[look]
  return (
    <div className={css.row} data-picked-user={user.id}>
      <UserAvatar src={user.avatar_url} name={user.username} className={cn('flex-none', css.avatar)} />
      <span className="min-w-0 flex-1 truncate">
        <UsernameLink username={user.username} newTab className={css.name} />
      </span>
      <Icon name="check-circle" size={14} className="flex-none text-positive-strong" />
      <button type="button" onClick={onClear} className={css.link} data-flat>
        Change
      </button>
    </div>
  )
}
