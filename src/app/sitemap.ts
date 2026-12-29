import type { MetadataRoute } from 'next'

import { publicPlayerIds, siteUrl } from '@/app/players/public-players'
import { playerShareHref } from '@/components/players/player-routes'
import { featureFlags } from '@/lib/feature-flags'
import { createServerClient } from '@/lib/supabase/server'

/** Players change teams; a day-old list is fine. */
export const revalidate = 86400

/**
 * Sitemap for the public SEO surfaces (spec-ai-content-engine.md §SEO):
 * static pages, every player on an NFL team, persona profiles, and published
 * persona posts. Anon RLS already scopes the queries to public content.
 *
 * A failed read of the players throws: a sitemap that lists none would tell
 * search engines the pages are gone.
 *
 * The persona routes are release-gated out of the 2026 go-live scope and
 * redirect home while the flag is off, so they drop out of the sitemap with
 * it — we never advertise a URL that doesn't serve its own content.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl()

  const tools: MetadataRoute.Sitemap = [
    { url: `${base}/trade-calculator`, changeFrequency: 'daily', priority: 0.8 },
  ]

  const players: MetadataRoute.Sitemap = (await publicPlayerIds()).map((id) => ({
    url: `${base}${playerShareHref(id)}`,
    changeFrequency: 'weekly',
    priority: 0.6,
  }))

  if (!featureFlags.personas) {
    return [{ url: base, changeFrequency: 'daily', priority: 1 }, ...tools, ...players]
  }

  const supabase = await createServerClient()

  const [{ data: personas }, { data: posts }] = await Promise.all([
    supabase
      .from('ai_personas')
      .select('username')
      .eq('is_active', true)
      .is('deleted_at', null),
    supabase
      .from('persona_posts')
      .select('slug, published_at, persona:ai_personas!persona_posts_ai_persona_id_fkey!inner(username, is_active)')
      .eq('ai_personas.is_active', true)
      .order('published_at', { ascending: false })
      .limit(500),
  ])

  const entries: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: 'daily', priority: 1 },
    ...tools,
    { url: `${base}/personas`, changeFrequency: 'weekly', priority: 0.8 },
    ...players,
  ]

  for (const p of personas ?? []) {
    entries.push({
      url: `${base}/personas/${p.username}`,
      changeFrequency: 'weekly',
      priority: 0.7,
    })
  }

  for (const post of posts ?? []) {
    const persona = Array.isArray(post.persona) ? post.persona[0] : post.persona
    if (!persona) continue
    entries.push({
      url: `${base}/personas/${(persona as { username: string }).username}/posts/${post.slug}`,
      lastModified: post.published_at ?? undefined,
      changeFrequency: 'monthly',
      priority: 0.6,
    })
  }

  return entries
}
