/**
 * Every sync that writes a player fact the shared stats read must move the
 * player's `updated_at`: that time is how a finished copy learns it is old
 * (`src/lib/players/stats-cache.ts`). Without it a new projection or bye week
 * would stay unseen for up to a day.
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { mapSleeperPlayerToDb } from '@/lib/sports-data/sleeper'

/** The object each `.from('players').update({ … })` in the file sends. */
function playerUpdates(file: string): string[] {
  const text = readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '')
  return [...text.matchAll(/\.from\('players'\)\s*\.update\(\s*\{([\s\S]*?)\}/g)].map((m) => m[1] ?? '')
}

describe('player writes the shared stats read', () => {
  it.each(['projections', 'bye-weeks', 'weekly-projections'])('%s moves updated_at', (sync) => {
    const updates = playerUpdates(`src/lib/sync/${sync}.ts`)
    expect(updates).toHaveLength(1)
    expect(updates[0]).toMatch(/\bupdated_at\b/)
  })

  it('the daily roster sync stamps every row', () => {
    const row = mapSleeperPlayerToDb({ player_id: '1', full_name: 'A B', first_name: 'A', last_name: 'B', position: 'WR', team: 'BUF' } as never)
    expect(row?.updated_at).toMatch(/^\d{4}-\d\d-\d\dT/)
  })
})
