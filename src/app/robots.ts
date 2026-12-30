import type { MetadataRoute } from 'next'

import { siteUrl } from '@/app/players/public-players'

/**
 * Search engines may read every public page; the signed-in app and the API
 * are off limits. Public pages carry their content in their own HTML, so
 * blocking `/api/` hides nothing worth indexing — keep it that way when a
 * public page gains a browser read.
 *
 * Nothing here is about previews: Vercel answers those with
 * `x-robots-tag: noindex` itself. It doesn't on a custom domain assigned to a
 * branch, so adding one means sending that header ourselves.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/app/', '/api/'] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  }
}
