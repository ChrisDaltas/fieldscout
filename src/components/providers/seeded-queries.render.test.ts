/**
 * seeded-queries.render.test.ts — the server's HTML is the page's loading
 * outline, never its content, and the server writes nothing to the cache.
 *
 * These pages print times in the viewer's own time zone; content rendered on
 * the server would not match the browser's and React would throw the HTML
 * away (the hydration error this component exists to prevent).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { SeededQueries } from './seeded-queries'

describe('SeededQueries on the server', () => {
  it('renders the fallback, not the children, and leaves the cache empty', () => {
    const qc = new QueryClient()
    // `children` goes in as createElement's third argument (the lint rule);
    // the prop is required, so the props object is typed without it.
    const props = {
      seedId: 'l1@a',
      entries: [{ queryKey: ['thing'], data: { n: 1 } }],
      fallback: createElement('p', null, 'outline'),
    } as unknown as ComponentProps<typeof SeededQueries>
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: qc },
        createElement(SeededQueries, props, createElement('p', null, 'content')),
      ),
    )
    expect(html).toBe('<p>outline</p>')
    expect(qc.getQueryCache().getAll()).toEqual([])
  })
})
