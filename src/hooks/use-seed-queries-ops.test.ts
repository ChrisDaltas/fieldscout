/**
 * use-seed-queries-ops.test.ts — the rules for putting server-loaded data
 * into the query cache: a head start only, never over something newer.
 */
import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it } from 'vitest'

import { resetSeedInstants, seedInstant, seedQueryCache } from './use-seed-queries-ops'

const KEY = ['league', 'l1', 'thing'] as const
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

beforeEach(() => resetSeedInstants())

describe('seedInstant — a load is fresh once', () => {
  it('a load keeps the instant this tab first saw it, however late it is mounted again', () => {
    expect(seedInstant('l1@a', 1_000)).toBe(1_000)
    expect(seedInstant('l1@a', 900_000)).toBe(1_000)
    expect(seedInstant('l1@b', 900_000)).toBe(900_000)
  })

  it('forgets the oldest load past its cap, not the newest', () => {
    for (let i = 0; i < 64; i += 1) seedInstant(`load-${i}`, i)
    seedInstant('load-64', 64)
    expect(seedInstant('load-63', 5_000)).toBe(63)
    expect(seedInstant('load-0', 5_000)).toBe(5_000)
  })
})

describe('seedQueryCache', () => {
  it('fills an empty cache and stamps the data with the load instant', () => {
    const qc = client()
    expect(seedQueryCache(qc, [{ queryKey: KEY, data: { n: 1 } }], 5_000)).toBe(1)
    expect(qc.getQueryData(KEY)).toEqual({ n: 1 })
    expect(qc.getQueryState(KEY)?.dataUpdatedAt).toBe(5_000)
  })

  it('a real null is data (no lineup set); undefined is not an entry', () => {
    const qc = client()
    expect(seedQueryCache(qc, [{ queryKey: KEY, data: null }, { queryKey: ['other'], data: undefined }], 5_000)).toBe(1)
    expect(qc.getQueryState(KEY)?.status).toBe('success')
    expect(qc.getQueryState(['other'])).toBeUndefined()
  })

  it('never replaces data at least as new as the load', () => {
    const qc = client()
    qc.setQueryData(KEY, { n: 'newer' }, { updatedAt: 6_000 })
    expect(seedQueryCache(qc, [{ queryKey: KEY, data: { n: 'load' } }], 5_000)).toBe(0)
    expect(qc.getQueryData(KEY)).toEqual({ n: 'newer' })
  })

  it('replaces older data', () => {
    const qc = client()
    qc.setQueryData(KEY, { n: 'older' }, { updatedAt: 4_000 })
    expect(seedQueryCache(qc, [{ queryKey: KEY, data: { n: 'load' } }], 5_000)).toBe(1)
    expect(qc.getQueryData(KEY)).toEqual({ n: 'load' })
  })

  it('leaves older data alone while a re-read is owed (a live update invalidated it)', async () => {
    const qc = client()
    qc.setQueryData(KEY, { n: 'older' }, { updatedAt: 4_000 })
    await qc.invalidateQueries({ queryKey: KEY })
    expect(seedQueryCache(qc, [{ queryKey: KEY, data: { n: 'load' } }], 5_000)).toBe(0)
    expect(qc.getQueryData(KEY)).toEqual({ n: 'older' })
  })

  it('leaves older data alone while a read is in flight, and that read still lands', async () => {
    const qc = client()
    qc.setQueryData(KEY, { n: 'older' }, { updatedAt: 4_000 })
    let land: (v: { n: string }) => void = () => {}
    const read = qc.fetchQuery({ queryKey: KEY, queryFn: () => new Promise<{ n: string }>((r) => (land = r)), staleTime: 0 })
    await Promise.resolve()
    expect(qc.getQueryState(KEY)?.fetchStatus).toBe('fetching')
    expect(seedQueryCache(qc, [{ queryKey: KEY, data: { n: 'load' } }], 5_000)).toBe(0)
    land({ n: 'read' })
    await read
    expect(qc.getQueryData(KEY)).toEqual({ n: 'read' })
  })

  it('a query with nothing to show takes the load even mid-read, and the read replaces it', async () => {
    const qc = client()
    let land: (v: { n: string }) => void = () => {}
    const read = qc.fetchQuery({ queryKey: KEY, queryFn: () => new Promise<{ n: string }>((r) => (land = r)) })
    await Promise.resolve()
    expect(seedQueryCache(qc, [{ queryKey: KEY, data: { n: 'load' } }], 5_000)).toBe(1)
    expect(qc.getQueryData(KEY)).toEqual({ n: 'load' })
    land({ n: 'read' })
    await read
    expect(qc.getQueryData(KEY)).toEqual({ n: 'read' })
  })

  it('unobservedOnly skips a query a mounted component is reading, and only that one', () => {
    const qc = client()
    const query = qc.getQueryCache().build(qc, { queryKey: KEY })
    query.addObserver({ onQueryUpdate: () => {}, shouldFetchOnWindowFocus: () => false } as never)
    const entries = [
      { queryKey: KEY, data: { n: 'load' } },
      { queryKey: ['free'], data: 1 },
    ]
    expect(seedQueryCache(qc, entries, 5_000, { unobservedOnly: true })).toBe(1)
    expect(qc.getQueryData(KEY)).toBeUndefined()
    expect(qc.getQueryData(['free'])).toBe(1)
  })
})
