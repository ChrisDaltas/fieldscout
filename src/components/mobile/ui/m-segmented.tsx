'use client'

import { useSlidingPill } from '@/hooks/use-sliding-pill'
import { cn } from '@/lib/utils'

/**
 * Mobile segmented control (README: track b2, "on" segment on the page colour
 * with `0 1px 2px rgba(0,0,0,.12)`). Equal-width grid; screens pass their own
 * height / radius / type via `className` + `itemClassName` per their spec.
 */
export function MSegmented<T extends string>({
  options,
  value,
  onChange,
  className,
  itemClassName,
  label,
}: {
  options: ReadonlyArray<{ value: T; label: React.ReactNode }>
  value: T
  onChange: (value: T) => void
  className?: string
  itemClassName?: string
  label?: string
}) {
  const slidingRef = useSlidingPill<HTMLDivElement>(null)
  return (
    <div
      ref={slidingRef}
      role="group"
      aria-label={label}
      className={cn('grid gap-0.5 rounded-xl bg-m-tray p-0.5 shadow-well', className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            data-state={on ? 'active' : 'inactive'}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative isolate flex h-[30px] before:absolute before:inset-0 before:-z-10 before:hidden before:rounded-[inherit] before:bg-key before:shadow-key data-[state=active]:before:block items-center justify-center rounded-md text-[13px] font-semibold',
              on ? 'text-m-t1' : 'text-m-t3',
              itemClassName,
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
