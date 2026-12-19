import { redirect } from 'next/navigation'
import { preconnect } from 'react-dom'

import { signedInUser } from '@/lib/auth/signed-in-user'
import { PLACEHOLDER_USERNAME_REGEX } from '@/lib/auth/username-contract'
import { createServerClient } from '@/lib/supabase/server'

/**
 * The signed-in gate for EVERY `/app` route — and nothing else.
 *
 * DR.1 / D147: the draft room is a full-screen, chrome-free surface
 * (spec §16.1 v2.12), so `<AppShell>` moved down into the `(shell)` route
 * group and the room lives in the sibling `(room)` group. Route groups do
 * not affect URLs, so `/app/leagues/[id]/draft` is byte-identical to what
 * shipped — no redirect, no link rewrite, no broken deep link.
 *
 * The guards deliberately did NOT move with the shell, and are deliberately
 * NOT duplicated into the two group layouts: ONE copy above both groups is
 * what keeps a cold load into the chrome-free room gated by the same code
 * path as every ordinary app route. A second copy is a second thing to
 * forget. `src/lib/route-groups.test.ts` pins that shape.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Every signed-in screen reads Supabase straight from the browser once it
  // hydrates; open that connection while the page is still loading (L.F1.4 —
  // Lighthouse put it at ~150 ms on a phone). `anonymous` because supabase-js
  // fetches cross-origin without credentials, and the browser only reuses a
  // preconnected socket for requests of the same credentials mode.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (supabaseUrl) preconnect(supabaseUrl, { crossOrigin: 'anonymous' })

  const supabase = await createServerClient()
  // From the sign-in token itself, not a trip to the Auth server on every
  // hard load (see `signedInUser`).
  const user = await signedInUser(supabase)

  if (!user) {
    redirect('/login?redirect=/app')
  }

  // Username selection is enforced HERE, not only in the email-confirmation
  // callback, because that callback is the least reliable path in the app: if
  // exchangeCodeForSession finds no code it bounces to /login, the user signs
  // in with their password instead, and a normal login goes straight to /app —
  // so they are never asked. Observed in production 2026-08-05: an account
  // reached /app and kept its generated user_xxxxxxxx handle, which is
  // permanent and is what /u/{username}/lists/{slug} share links are built
  // from. Gating every route in — however you authenticated and however many
  // times you abandon the step — leads back to choosing one.
  const { data: profile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .single()

  // No profile row. The token check above cannot tell a removed account from
  // a new one whose row is missing, so ask the Auth server before sending
  // anyone to choose a username: a removed account goes to sign in, as it did
  // when every load asked the server.
  if (!profile) {
    const {
      data: { user: live },
    } = await supabase.auth.getUser()
    if (!live) redirect('/login?redirect=/app')
  }

  if (!profile || PLACEHOLDER_USERNAME_REGEX.test(profile.username)) {
    redirect('/username')
  }

  return <>{children}</>
}
