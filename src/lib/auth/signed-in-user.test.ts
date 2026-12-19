// @vitest-environment node
import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { signedInUser } from './signed-in-user'

/**
 * `signedInUser` — who is signed in, read from the sign-in token instead of
 * asking the Auth server on every request (perf, 2026-12-19).
 *
 * Two halves:
 *  1. The decision table, against a fake auth client: which answers are taken
 *     from the local check, and which send it to the Auth server.
 *  2. The real supabase-js client with real ES256 keys and a fake network:
 *     a genuine token is accepted with NO call to the Auth server, and a
 *     token signed by somebody else's key is NOT accepted on the local
 *     check's say-so.
 */

type Claims = Awaited<ReturnType<ReturnType<typeof createClient>['auth']['getClaims']>>
type UserAnswer = Awaited<ReturnType<ReturnType<typeof createClient>['auth']['getUser']>>

function fakeAuth(opts: {
  claims: () => Promise<unknown>
  user?: { id: string; email?: string } | null
}) {
  const getUser = vi.fn(async () => ({ data: { user: opts.user ?? null }, error: null }) as unknown as UserAnswer)
  const getClaims = vi.fn(opts.claims as () => Promise<Claims>)
  return { client: { auth: { getClaims, getUser } }, getUser, getClaims }
}

let warn: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  warn.mockRestore()
})

describe('what the local check is trusted to answer', () => {
  it('a verified token → signed in, and the Auth server is not asked', async () => {
    const { client, getUser } = fakeAuth({
      claims: async () => ({ data: { claims: { sub: 'user-1', email: 'a@example.com' } }, error: null }),
    })
    expect(await signedInUser(client)).toEqual({ id: 'user-1', email: 'a@example.com' })
    expect(getUser).not.toHaveBeenCalled()
  })

  it('a token with no email → the id, email null', async () => {
    const { client } = fakeAuth({ claims: async () => ({ data: { claims: { sub: 'user-1' } }, error: null }) })
    expect(await signedInUser(client)).toEqual({ id: 'user-1', email: null })
  })

  it('no session at all → signed out, and the Auth server is not asked', async () => {
    const { client, getUser } = fakeAuth({ claims: async () => ({ data: null, error: null }) })
    expect(await signedInUser(client)).toBeNull()
    expect(getUser).not.toHaveBeenCalled()
  })
})

describe('anything else is never taken for an answer — the Auth server decides', () => {
  it('the local check reports an error → the Auth server is asked, and it says who', async () => {
    const { client, getUser } = fakeAuth({
      claims: async () => ({ data: null, error: { name: 'AuthInvalidJwtError', message: 'Invalid JWT signature' } }),
      user: { id: 'user-1', email: 'a@example.com' },
    })
    expect(await signedInUser(client)).toEqual({ id: 'user-1', email: 'a@example.com' })
    expect(getUser).toHaveBeenCalledTimes(1)
  })

  it('…and when the Auth server says nobody, nobody is signed in', async () => {
    const { client, getUser } = fakeAuth({
      claims: async () => ({ data: null, error: { name: 'AuthInvalidJwtError', message: 'Invalid JWT signature' } }),
      user: null,
    })
    expect(await signedInUser(client)).toBeNull()
    expect(getUser).toHaveBeenCalledTimes(1)
  })

  it('the local check throws → the Auth server is asked', async () => {
    const { client, getUser } = fakeAuth({
      claims: async () => {
        throw new Error('crypto unavailable')
      },
      user: { id: 'user-1' },
    })
    expect(await signedInUser(client)).toEqual({ id: 'user-1', email: null })
    expect(getUser).toHaveBeenCalledTimes(1)
  })

  it('a verified token with no subject → the Auth server is asked', async () => {
    const { client, getUser } = fakeAuth({
      claims: async () => ({ data: { claims: { role: 'authenticated' } }, error: null }),
      user: null,
    })
    expect(await signedInUser(client)).toBeNull()
    expect(getUser).toHaveBeenCalledTimes(1)
  })

  it('the log carries the error name only — never a token or a message', async () => {
    const { client } = fakeAuth({
      claims: async () => ({ data: null, error: { name: 'AuthInvalidJwtError', message: 'secret-looking detail' } }),
    })
    await signedInUser(client)
    const logged = warn.mock.calls.flat().join(' ')
    expect(logged).toContain('AuthInvalidJwtError')
    expect(logged).not.toContain('secret-looking detail')
  })
})

// ---------------------------------------------------------------------------
// The real client, real keys, a fake network.
// ---------------------------------------------------------------------------

const PROJECT = 'http://127.0.0.1:54321'
const b64url = (bytes: Uint8Array | string) =>
  Buffer.from(bytes).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

async function keyPair() {
  return crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
}

async function signToken(privateKey: CryptoKey, kid: string, sub: string) {
  const now = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid }))
  const payload = b64url(
    JSON.stringify({ sub, email: 'a@example.com', role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600 }),
  )
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    new TextEncoder().encode(`${header}.${payload}`),
  )
  return `${header}.${payload}.${b64url(new Uint8Array(signature))}`
}

/** A supabase-js client whose stored session holds `token`, on a fake network
 *  that publishes `publicKey` as the project's key and counts Auth calls. */
async function realClient(opts: { token: string; publicKey: CryptoKey; kid: string; storageKey: string }) {
  const jwk = await crypto.subtle.exportKey('jwk', opts.publicKey)
  const calls = { jwks: 0, user: 0 }
  const fakeFetch: typeof fetch = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.endsWith('/auth/v1/.well-known/jwks.json')) {
      calls.jwks += 1
      return Response.json({ keys: [{ ...jwk, kid: opts.kid, alg: 'ES256', use: 'sig' }] })
    }
    if (url.endsWith('/auth/v1/user')) {
      calls.user += 1
      // The Auth server does not know this token.
      return Response.json({ code: 403, error_code: 'bad_jwt', msg: 'invalid JWT' }, { status: 403 })
    }
    throw new Error(`unexpected request in test: ${url}`)
  }
  const now = Math.floor(Date.now() / 1000)
  const session = {
    access_token: opts.token,
    refresh_token: 'refresh',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: now + 3600,
    user: { id: 'from-storage-not-trusted' },
  }
  const store = new Map<string, string>([[opts.storageKey, JSON.stringify(session)]])
  const client = createClient(PROJECT, 'anon', {
    global: { fetch: fakeFetch },
    auth: {
      storageKey: opts.storageKey,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: true,
      storage: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => void store.set(k, v),
        removeItem: (k) => void store.delete(k),
      },
    },
  })
  return { client, calls }
}

describe('against the real client: the signature is what is trusted', () => {
  it('a token signed by the project’s key → signed in, with NO call to the Auth server', async () => {
    const project = await keyPair()
    const token = await signToken(project.privateKey, 'key-1', 'user-1')
    const { client, calls } = await realClient({
      token,
      publicKey: project.publicKey,
      kid: 'key-1',
      storageKey: 'signed-in-user-test-genuine',
    })

    expect(await signedInUser(client)).toEqual({ id: 'user-1', email: 'a@example.com' })
    expect(calls.user).toBe(0)

    // The published key is fetched once, then remembered.
    expect(await signedInUser(client)).toEqual({ id: 'user-1', email: 'a@example.com' })
    expect(calls).toEqual({ jwks: 1, user: 0 })
  })

  it('a token signed by SOMEBODY ELSE’s key → not accepted: the Auth server is asked, and refuses', async () => {
    const project = await keyPair()
    const attacker = await keyPair()
    // Same key id as the project's, a different private key.
    const forged = await signToken(attacker.privateKey, 'key-1', 'someone-elses-id')
    const { client, calls } = await realClient({
      token: forged,
      publicKey: project.publicKey,
      kid: 'key-1',
      storageKey: 'signed-in-user-test-forged',
    })

    expect(await signedInUser(client)).toBeNull()
    expect(calls.user).toBe(1)
  })
})
