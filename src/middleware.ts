import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

import { phoneListIdOf } from '@/components/mobile/lists/lists-routes'
import { playerPathFor } from '@/components/players/player-routes'
import { publicPersonPath, userProfileHref } from '@/components/shared/username-link-ops'
import { signedInUser } from '@/lib/auth/signed-in-user'
import {
  classifyRateLimitedRequest,
  parseRateLimitTake,
  rateLimitedResponseParts,
  type RateLimitTarget,
} from '@/lib/rate-limit/route-limits'

const PROTECTED_PATHS = ['/app']
const AUTH_PATHS = ['/login', '/signup', '/forgot-password', '/reset-password', '/username']

/**
 * A redirect that KEEPS the auth cookies this request already produced.
 *
 * Reading who is signed in (`signedInUser` → `supabase.auth.getClaims()`, or
 * `getUser()` when that cannot answer) may rotate the session: when the access
 * token has expired it spends the refresh token, and `setAll` writes the new pair onto
 * `supabaseResponse`. A bare `NextResponse.redirect(...)` is a DIFFERENT
 * response object, so returning one throws that write away — the documented
 * `@supabase/ssr` footgun. The browser then keeps the OLD refresh token, which
 * the auth server has just rotated away, and the next request signs the user
 * out. The same applies to the failure direction: a refresh that fails makes
 * supabase-js REMOVE the cookies, and dropping that leaves dead cookies behind
 * that re-fail on every subsequent request.
 *
 * Measured on the local stack 2026-08-18 (DR.1 / D148(b)), same cookie state,
 * two branches: `GET /app/leagues/<id>/draft` with an expired access token and
 * a valid refresh token returned `200` **with** `set-cookie`; `GET
 * /login?redirect=<room>` with the identical cookie returned `307` with **no
 * `set-cookie` at all**. Pinned in `middleware.test.ts`.
 *
 * This is on the draft room's primary entry path: an anonymous cold load of
 * the room is redirected to `/login?redirect=<room>`, which is precisely the
 * auth-page branch below.
 */
function redirectPreservingAuthCookies(
  url: URL,
  supabaseResponse: NextResponse,
): NextResponse {
  const redirect = NextResponse.redirect(url)
  for (const cookie of supabaseResponse.cookies.getAll()) {
    redirect.cookies.set(cookie)
  }
  return redirect
}

/**
 * §22.5 route-layer rate limits (M7 L.F2.6; migration 209; PROGRESS D700–D706).
 * One `rate_limit_take` per league / practice-draft write, as the signed-in
 * member (the door spends only the caller's own allowance). Returns the 429
 * to send, or `null` to let the request through.
 *
 * FAILS OPEN — any limiter error (the function not pushed yet: PGRST202; a
 * database blip; a call slower than 1.5 s; a caller who is not a member of
 * the scope, 42501 — the route's own gate answers him; an answer of the
 * wrong shape) lets the request through and
 * logs it. A missing limiter is today's behaviour (tasks-M7 §7 deploy
 * safety), and a limiter fault must never stop a draft; the route's own RPC
 * is the authority either way. A refusal is never silent: 429, plain words,
 * `Retry-After`, and the auth cookies this request produced (the same
 * footgun as the redirects above).
 */
const RATE_LIMIT_TIMEOUT_MS = 1500

async function rateLimitRefusal(
  supabase: ReturnType<typeof createServerClient>,
  target: RateLimitTarget,
  supabaseResponse: NextResponse,
): Promise<NextResponse | null> {
  try {
    // R1690: a slow limiter must never hold up a pick — after 1.5 s the
    // call is abandoned and the request goes through (fail open, below).
    const { data, error } = await supabase
      .rpc('rate_limit_take', { p_bucket: target.bucket, p_scope: target.scope })
      .abortSignal(AbortSignal.timeout(RATE_LIMIT_TIMEOUT_MS))
    if (error) {
      // R1695: 42501 is the door saying "not a member of this league / draft"
      // — an expected pass-through (the route's own gate answers him), not a
      // fault, so it is not logged.
      if (error.code === '42501') return null
      console.error('[rate-limit] limiter unavailable, letting the request through:', error.code, error.message)
      return null
    }
    const take = parseRateLimitTake(data)
    if (!take) {
      console.error('[rate-limit] limiter answered an unexpected shape, letting the request through')
      return null
    }
    if (take.allowed) return null

    const { body, retryAfter } = rateLimitedResponseParts(target.bucket, take.retry_after_ms)
    const refusal = NextResponse.json(body, { status: 429, headers: { 'Retry-After': retryAfter } })
    for (const cookie of supabaseResponse.cookies.getAll()) {
      refusal.cookies.set(cookie)
    }
    return refusal
  } catch (err) {
    console.error('[rate-limit] limiter threw, letting the request through:', err)
    return null
  }
}

/**
 * A list's public page (`/u/<owner>/lists/<slug>`) — the address a phone's
 * `/app/lists?list=<id>` or `/app/explore?list=<id>` stands for when someone
 * who isn't signed in opens it (audit lists-2). Only a public, undeleted list
 * has one; anyone can read those (RLS), so this reads as the visitor. `null`
 * when there's none — a private, deleted or unknown list, an owner with no
 * username yet, or a failed or slow read (logged) — and the visitor is asked
 * to sign in, as before.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PUBLIC_LIST_TIMEOUT_MS = 1500

async function publicListPath(
  supabase: ReturnType<typeof createServerClient>,
  listId: string,
): Promise<string | null> {
  if (!UUID.test(listId)) return null
  try {
    const { data, error } = await supabase
      .from('lists')
      .select('slug, owner:profiles!lists_owner_id_fkey(username)')
      .eq('id', listId)
      .eq('is_private', false)
      .is('deleted_at', null)
      .abortSignal(AbortSignal.timeout(PUBLIC_LIST_TIMEOUT_MS))
      .maybeSingle()
    if (error) {
      console.error('[middleware] could not read a shared list, asking the visitor to sign in:', error.code, error.message)
      return null
    }
    const row = data as { slug: string | null; owner: { username: string | null } | { username: string | null }[] | null } | null
    const owner = Array.isArray(row?.owner) ? row.owner[0] : row?.owner
    if (!row?.slug || !owner?.username) return null
    return `${userProfileHref(owner.username)}/lists/${encodeURIComponent(row.slug)}`
  } catch (err) {
    console.error('[middleware] reading a shared list threw, asking the visitor to sign in:', err)
    return null
  }
}

/** R1688: classify what the router will route — `%xx` escapes decoded
 *  (an encoded id must not slip past the UUID match); a malformed escape
 *  falls back to the raw path. */
function decodedPathname(pathname: string): string {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return pathname
  }
}

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Read from the sign-in token itself (signature + expiry), refreshing it
  // first when it has expired — not a trip to the Auth server on every page,
  // navigation, link preload and API request. See `signedInUser`.
  const user = await signedInUser(supabase)

  const { pathname } = request.nextUrl

  const rateLimitTarget = user ? classifyRateLimitedRequest(request.method, decodedPathname(pathname)) : null
  if (rateLimitTarget) {
    const refusal = await rateLimitRefusal(supabase, rateLimitTarget, supabaseResponse)
    if (refusal) return refusal
  }

  // A person's phone screen (`/app/u/…`) is the public profile in the app's
  // phone layout, and its address gets shared from a phone. Signed out, it
  // opens the public page itself instead of asking you to sign in.
  const publicPerson = user ? null : publicPersonPath(pathname)
  if (publicPerson) {
    const publicUrl = request.nextUrl.clone()
    publicUrl.pathname = publicPerson
    publicUrl.search = ''
    return redirectPreservingAuthCookies(publicUrl, supabaseResponse)
  }

  // A player has a page inside the app and a public one: signed out, the
  // app's opens the public page; signed in, the public one opens the app's.
  // Only the open tab travels (`?league=` means nothing to a stranger).
  const playerPath = playerPathFor(pathname, Boolean(user))
  if (playerPath) {
    const playerUrl = request.nextUrl.clone()
    const tab = request.nextUrl.searchParams.get('tab')
    playerUrl.pathname = playerPath
    playerUrl.search = ''
    if (tab) playerUrl.searchParams.set('tab', tab)
    return redirectPreservingAuthCookies(playerUrl, supabaseResponse)
  }

  // A list on the phone (`/app/lists?list=<id>`, Community's
  // `/app/explore?list=<id>`) gets shared from a phone's address bar too.
  // Signed out, a public list opens its public page instead.
  const phoneListId = user ? null : phoneListIdOf(pathname, request.nextUrl.searchParams)
  if (phoneListId) {
    const publicList = await publicListPath(supabase, phoneListId)
    if (publicList) {
      const publicUrl = request.nextUrl.clone()
      publicUrl.pathname = publicList
      publicUrl.search = ''
      return redirectPreservingAuthCookies(publicUrl, supabaseResponse)
    }
  }

  // Redirect unauthenticated users away from protected routes. `redirect`
  // carries the query string too, so signing in lands on what was opened
  // (`/app/lists?list=<id>` opens that list, not the Lists grid).
  const isProtected = PROTECTED_PATHS.some((p) => pathname.startsWith(p))
  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = '/login'
    loginUrl.search = ''
    loginUrl.searchParams.set('redirect', pathname + request.nextUrl.search)
    return redirectPreservingAuthCookies(loginUrl, supabaseResponse)
  }

  // Redirect authenticated users away from auth pages (except username selection)
  const isAuthPage = AUTH_PATHS.some((p) => pathname.startsWith(p))
  if (isAuthPage && user && !pathname.startsWith('/username') && !pathname.startsWith('/reset-password')) {
    const appUrl = request.nextUrl.clone()
    appUrl.pathname = '/app'
    return redirectPreservingAuthCookies(appUrl, supabaseResponse)
  }

  // The public trade calculator reads no cookies so it can be a cached page;
  // signed-in visitors get the same calculator inside the app instead.
  if (pathname === '/trade-calculator' && user) {
    const appUrl = request.nextUrl.clone()
    appUrl.pathname = '/app/trade-calculator'
    return redirectPreservingAuthCookies(appUrl, supabaseResponse)
  }

  // Signed-in visitors skip the public landing page and go to the app (F744).
  // This lives here, not in `src/app/page.tsx`, so the landing page reads no
  // cookies and builds as a static page — a page that renders per request has
  // its <title> and meta description streamed into <body>, after </head>.
  if (pathname === '/' && user) {
    const appUrl = request.nextUrl.clone()
    appUrl.pathname = '/app'
    appUrl.search = ''
    return redirectPreservingAuthCookies(appUrl, supabaseResponse)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
