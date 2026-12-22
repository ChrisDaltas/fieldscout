'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

/** A titled row that scrolls sideways: by touch or trackpad, by tabbing
 *  through it, or with the arrows beside its title (shown only while there is
 *  something out of view). */
export function ScrollRow({
  rowKey,
  title,
  note,
  children,
}: {
  rowKey: string
  title: string
  note?: string | null
  /** `<li>`s. */
  children: React.ReactNode
}) {
  const headingId = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const [ends, setEnds] = useState({ start: true, end: true })

  const measure = useCallback(() => {
    const el = listRef.current
    if (!el) return
    const start = el.scrollLeft <= 1
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
    setEnds((e) => (e.start === start && e.end === end ? e : { start, end }))
  }, [])

  useEffect(() => {
    const el = listRef.current
    if (!el) return
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure, children])

  const page = (d: 1 | -1) => listRef.current?.scrollBy({ left: d * listRef.current.clientWidth * 0.85 })

  return (
    <section aria-labelledby={headingId} data-highlights-row={rowKey}>
      <div className="mb-1 flex min-h-btn-sm items-center gap-2">
        <h2 id={headingId} className="text-h5 text-ink">
          {title}
        </h2>
        {note && <p className="truncate pt-0.5 text-[11px] font-medium text-n-6">{note}</p>}
        {!(ends.start && ends.end) && (
          <div className="ml-auto flex shrink-0 gap-1">
            <Button size="icon-sm" onClick={() => page(-1)} disabled={ends.start} aria-label={`Scroll ${title} back`}>
              <Icon name="arrow-prev" />
            </Button>
            <Button size="icon-sm" onClick={() => page(1)} disabled={ends.end} aria-label={`Scroll ${title} forward`}>
              <Icon name="arrow-next" />
            </Button>
          </div>
        )}
      </div>
      {/* The padding (taken back by the margins) keeps a hovered card's lift
          from being cut off. */}
      <ul
        ref={listRef}
        onScroll={measure}
        className="-mx-2 -mb-4 flex snap-x scroll-px-2 gap-3 overflow-x-auto px-2 pb-4 pt-1.5 scrollbar-none motion-safe:scroll-smooth"
      >
        {children}
      </ul>
    </section>
  )
}
