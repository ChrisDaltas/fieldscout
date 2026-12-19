import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Who is signed in — answered from the sign-in token itself, without a trip
 * to Supabase Auth, whenever that is possible.
 *
 * `supabase.auth.getUser()` asks the Auth server on every call. Measured on
 * production 2026-12-18 (database request log): ~90 ms per call from the
 * request gate, on every page, navigation, link preload and API request.
 * `getClaims()` instead checks the token's signature against the project's
 * published public key (fetched once, then cached ~10 minutes per server
 * instance) and its expiry — the same check Postgres row-level security
 * makes on every query. An expired token is still refreshed first, exactly
 * as `getUser()` does, so the cookies it rotates still flow through the
 * caller's `setAll`.
 *
 * WHAT CHANGES: a token is honoured until it expires (Supabase's default is
 * one hour). A session that was ended elsewhere — signed out on another
 * device, or the account removed — keeps passing THIS check until then;
 * `getUser()` would have refused it at once. Row-level security never
 * refused it earlier either. Use `getUser()` directly where an answer from
 * the Auth server itself is wanted.
 *
 * NEVER "nothing happened, so it worked": only two answers are taken from
 * the local check — a verified token (signed in) and no session at all
 * (signed out). Anything else — a signature that does not verify, a key that
 * could not be fetched, a token with no subject, a thrown error — is not
 * taken as either: the Auth server is asked, as before this existed. The
 * worst case is therefore the old behaviour, never a wrong answer.
 *
 * Runs in the request gate (edge) and in server components / routes alike:
 * it takes the client it is given and imports nothing server-only.
 */

export interface SignedInUser {
  id: string
  email: string | null
}

type AuthClient = Pick<SupabaseClient['auth'], 'getClaims' | 'getUser'>

export async function signedInUser(supabase: { auth: AuthClient }): Promise<SignedInUser | null> {
  try {
    const { data, error } = await supabase.auth.getClaims()
    if (!error) {
      // No session at all: signed out. There is no token to ask anyone about.
      if (!data) return null
      const { sub, email } = data.claims
      if (typeof sub === 'string' && sub.length > 0) {
        return { id: sub, email: typeof email === 'string' ? email : null }
      }
    } else {
      // The name only — never the token or the message (public logs).
      console.warn('[auth] local sign-in check did not answer, asking Supabase:', error.name)
    }
  } catch (err) {
    console.warn(
      '[auth] local sign-in check threw, asking Supabase:',
      err instanceof Error ? err.name : typeof err,
    )
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user ? { id: user.id, email: user.email ?? null } : null
}
