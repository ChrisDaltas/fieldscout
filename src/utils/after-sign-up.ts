import { parsePlayerPath } from '@/components/players/player-routes'

import { DEFAULT_POST_SIGN_IN_PATH, safeRedirectPath } from './safe-redirect-path'

/**
 * Where someone goes once they have signed up. The confirmation email's link is
 * fixed, so the place they came from waits in this browser meanwhile; confirmed
 * in another one, they land on Home.
 */
const KEY = 'fs.after-sign-up'
/** An abandoned sign-up must not steer one made much later. */
const KEEP_MS = 24 * 60 * 60_000

/** Every sign-up replaces what an earlier one left. */
export function rememberAfterSignUp(redirect: string | null) {
  const path = safeRedirectPath(redirect)
  try {
    if (path === DEFAULT_POST_SIGN_IN_PATH) window.localStorage.removeItem(KEY)
    else window.localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }))
  } catch {
    // Blocked storage: they land on Home.
  }
}

export function takeAfterSignUp(): string {
  try {
    const raw = window.localStorage.getItem(KEY)
    window.localStorage.removeItem(KEY)
    const saved = JSON.parse(raw ?? 'null') as { path?: unknown; at?: unknown } | null
    const fresh = typeof saved?.at === 'number' && Date.now() - saved.at < KEEP_MS
    return fresh && typeof saved?.path === 'string' ? safeRedirectPath(saved.path) : DEFAULT_POST_SIGN_IN_PATH
  } catch {
    return DEFAULT_POST_SIGN_IN_PATH
  }
}

/** The other sign-in form's address, keeping the place to come back to. */
export function withRedirect(href: string, redirect: string | null): string {
  const path = safeRedirectPath(redirect)
  return path === DEFAULT_POST_SIGN_IN_PATH ? href : `${href}?redirect=${encodeURIComponent(path)}`
}

/** Sign-up, coming back to a player's public page when started from one. */
export function signUpHref(pathname: string): string {
  return withRedirect('/signup', parsePlayerPath(pathname)?.surface === 'public' ? pathname : null)
}
