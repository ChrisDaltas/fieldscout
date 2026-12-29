import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Metadata } from 'next'
import { cache } from 'react'

import { playerShareHref } from '@/components/players/player-routes'
import { featureFlags } from '@/lib/feature-flags'
import { getNflTeam } from '@/lib/nfl-teams'
import { pageAll } from '@/lib/supabase/page-all'
import type { Database } from '@/types/database'

/** Who he is: what a page's title and its "no such player" need. */
export interface PlayerIdentity {
  id: string
  full_name: string
  position: string
  team: string | null
}

/** Null means nobody has this id. A failed read throws, so it can never pass
 *  for "no such player". */
export async function readPlayerIdentity(supabase: SupabaseClient<Database>, playerId: string): Promise<PlayerIdentity | null> {
  const { data, error } = await supabase.from('players').select('id, full_name, position, team').eq('id', playerId).maybeSingle()
  if (error) throw new Error(`Could not read the player: ${error.message}`)
  return data
}

/** The public key and no cookies, so the pages that use it can be cached. */
function publicClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('supabase env missing')
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

/** `readPlayerIdentity` for the public page, once per render. */
export const readPublicPlayer = cache((playerId: string) => readPlayerIdentity(publicClient(), playerId))

/** Every player on an NFL team. Throws if any page of the read fails, or if
 *  it finds nobody: the league is never empty, so that is a failure too. */
export async function publicPlayerIds(): Promise<string[]> {
  const supabase = publicClient()
  const rows = await pageAll((from, to) =>
    supabase.from('players').select('id', { count: 'exact' }).not('team', 'is', null).order('id').range(from, to),
  )
  if (rows.length === 0) throw new Error('No players on any NFL team')
  return rows.map((r) => r.id)
}

export const siteUrl = () => process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'

const POSITION_NAMES: Record<string, string> = {
  QB: 'quarterback',
  RB: 'running back',
  WR: 'wide receiver',
  TE: 'tight end',
  K: 'kicker',
}

/** "Atlanta Falcons running back Bijan Robinson". */
function introduce({ full_name, position, team }: PlayerIdentity): string {
  if (position === 'DEF') return `the ${full_name} defense`
  const info = getNflTeam(team)
  return [info ? `${info.city} ${info.name}` : 'free agent', POSITION_NAMES[position] ?? position, full_name].join(' ')
}

export function publicPlayerMetadata(player: PlayerIdentity): Metadata {
  const clips = featureFlags.highlights
  const holds = clips ? 'stats, rankings and highlights' : 'stats and rankings'
  const title = `${player.full_name} ${holds} · FieldScout`
  const description = `Career stats, weekly game log${clips ? ', fantasy rankings and highlights' : ' and fantasy rankings'} for ${introduce(player)}.`
  const url = `${siteUrl()}${playerShareHref(player.id)}`
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'profile', siteName: 'FieldScout' },
  }
}
