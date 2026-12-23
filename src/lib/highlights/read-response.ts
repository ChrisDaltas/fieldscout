import { NextResponse } from 'next/server'

/**
 * Clips change once a week and the answer is the same for everyone, so the CDN
 * keeps it for an hour. The refresh window is short on purpose: it bounds how
 * long a clip we took down can still be shown (70 minutes). Errors are never kept.
 */
const KEEP = 'public, max-age=0, s-maxage=3600, stale-while-revalidate=600'

export function highlightsOk(body: object): NextResponse {
  return NextResponse.json(body, { headers: { 'Cache-Control': KEEP } })
}

/** One person's answer: no cache keeps it. */
export function highlightsPrivate(body: object): NextResponse {
  return NextResponse.json(body, { headers: { 'Cache-Control': 'private, no-store' } })
}

export function highlightsError(status: number, error: string): NextResponse {
  return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
}
