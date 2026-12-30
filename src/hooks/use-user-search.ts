'use client'

import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { createBrowserClient } from '@/lib/supabase/client'

/** The people search behind the league's "add a manager" pickers. */
export interface FoundUser {
  id: string
  username: string
  avatar_url: string | null
}

/** Rows shown; one more is read, to know whether there are others. */
export const USER_SEARCH_LIMIT = 8
export const USER_SEARCH_MIN = 2

/**
 * Profiles that aren't someone you could add: an account that hasn't picked a
 * username yet (`user_1a2b3c4d` — nobody could tell whose it is), and the AI
 * accounts (`…-ai` — nobody signs in to them, so the team would sit unmanaged).
 * Only those two shapes are reserved (`profiles_username_format_check`, 050).
 */
export const NOT_A_PERSON = '^(user_[0-9a-f]{8}|.*-ai)$'

/** A handle as typed: no leading "@", lowercase, trimmed. */
export function userSearchTerm(raw: string): string {
  return raw.trim().replace(/^@+/, '').trim().toLowerCase()
}

/** `_` is common in usernames and a wildcard to LIKE: match it literally. */
export function likeLiteral(term: string): string {
  return term.replace(/[\\%_]/g, (m) => `\\${m}`)
}

/**
 * Usernames that START with the term, then ones that contain it. Alphabetical
 * within each, so the exact username is always first: a common word can never
 * push the person you typed in full off the list.
 */
export function rankFoundUsers(
  starts: FoundUser[],
  contains: FoundUser[],
): { users: FoundUser[]; more: boolean } {
  const seen = new Set<string>()
  const all = [...starts, ...contains].filter((u) => !seen.has(u.id) && seen.add(u.id))
  return { users: all.slice(0, USER_SEARCH_LIMIT), more: all.length > USER_SEARCH_LIMIT }
}

/**
 * People by part of their username. A failed read throws, so the picker never shows it as "no one".
 */
export function useUserSearch(term: string) {
  return useQuery({
    queryKey: ['user-search', term],
    enabled: term.length >= USER_SEARCH_MIN,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    queryFn: async () => {
      const supabase = createBrowserClient()
      const read = async (pattern: string): Promise<FoundUser[]> => {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, username, avatar_url')
          .ilike('username', pattern)
          .not('username', 'match', NOT_A_PERSON)
          .order('username')
          .limit(USER_SEARCH_LIMIT + 1)
        if (error) throw error
        return data ?? []
      }
      const literal = likeLiteral(term)
      const [starts, contains] = await Promise.all([read(`${literal}%`), read(`%${literal}%`)])
      return rankFoundUsers(starts, contains)
    },
  })
}
