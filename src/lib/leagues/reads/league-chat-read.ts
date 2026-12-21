import type { SupabaseClient } from '@supabase/supabase-js'

import type { DraftChatRow } from '@/hooks/use-draft-chat-ops'
import type { Database } from '@/types/database'

/**
 * The league message board's read — the part of `use-league-chat.ts` that
 * talks to the database, taking the client it is given so the league pages'
 * server load (`src/lib/league-prefetch/`) runs the SAME function the hook
 * does. The hook's header carries the rules these constants serve.
 */

/** Latest-N window the board renders (ascending). A window, not the table. */
export const LEAGUE_CHAT_WINDOW = 30

/**
 * The most a `from` read takes. PostgREST would cut a bigger read silently,
 * so this read is bounded on purpose and a full one is recognised: it is
 * read newest-first, and once it no longer reaches `from` the board starts
 * over from the latest window (`boardMeetsFrom`) — never a silent hole.
 */
export const LEAGUE_CHAT_SINCE_MAX = 200

/** The columns a board read takes (the D109(2) broadcast payload). */
export const LEAGUE_CHAT_COLUMNS = 'id, user_id, message, context, is_system, created_at'

/** A place in the board: a post's instant and id — the read's total order
 *  (`created_at`, then `id`), so posts sharing an instant are never skipped. */
export interface LeagueChatCursor {
  at: string
  id: string
}

/**
 * `(created_at, id) >= from`, as PostgREST spells it — the exact inverse of
 * the older pages' `activityCursorFilter` boundary, so the post AT `from`
 * belongs to this read and every older one to the pages. Values are
 * double-quoted: a timestamptz carries `.`, `:` and `+`.
 */
export function chatSinceFilter(from: LeagueChatCursor): string {
  return `created_at.gt."${from.at}",and(created_at.eq."${from.at}",id.gte."${from.id}")`
}

/** A league's member board posts, before any order or bound. */
export function boardPosts(supabase: SupabaseClient<Database>, leagueId: string) {
  return supabase
    .from('league_chat')
    .select(LEAGUE_CHAT_COLUMNS)
    .eq('league_id', leagueId)
    .eq('context', 'league')
    .eq('is_system', false)
}

/** The live read, ascending: the latest window, or every post from `from`. */
export async function readLeagueChatWith(
  supabase: SupabaseClient<Database>,
  leagueId: string,
  from: LeagueChatCursor | null,
): Promise<DraftChatRow[]> {
  const base = boardPosts(supabase, leagueId)
  const { data, error } = await (from ? base.or(chatSinceFilter(from)) : base)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(from ? LEAGUE_CHAT_SINCE_MAX : LEAGUE_CHAT_WINDOW)
  if (error) throw error
  return ((data ?? []) as DraftChatRow[]).reverse()
}
