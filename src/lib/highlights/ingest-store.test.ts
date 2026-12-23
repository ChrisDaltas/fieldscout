import { describe, expect, it } from 'vitest'

import { testChannel } from './ingest-fake'
import { type HighlightsDb, HighlightsNotReadyError, syncSources } from './ingest-store'

const failing = (error: { code: string; message: string }) =>
  ({ from: () => ({ select: async () => ({ data: null, error }) }) }) as unknown as HighlightsDb
const sync = (db: HighlightsDb) => syncSources(db, [testChannel('nfl', null, 'NFL')], '2026-12-22T15:00:00Z', false)

describe('a database without migration 232', () => {
  it('is named, on the first read, before anything is written', async () => {
    const db = failing({ code: 'PGRST205', message: "Could not find the table 'public.video_sources' in the schema cache" })
    await expect(sync(db)).rejects.toBeInstanceOf(HighlightsNotReadyError)
  })

  it('is not confused with any other failure', async () => {
    const db = failing({ code: '57014', message: 'canceling statement due to statement timeout' })
    await expect(sync(db)).rejects.toThrow('video_sources read failed: canceling statement')
  })
})
