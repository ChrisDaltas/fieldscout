import * as React from 'react'

import { healthOf, type HealthTone } from '@/components/players/player-health'
import { cn } from '@/lib/utils'

/** Tint, text and edge per tone. The `m-*` colours have a light value on
 *  desktop and switch for the phone's dark mode, so one set serves both. The
 *  red is the tint, never a bright-red fill (CLAUDE.md → "Bright red"). */
const TONE: Record<HealthTone, string> = {
  out: 'border-m-red bg-m-gr text-m-tr',
  watch: 'border-warn bg-m-go text-m-to',
  good: 'border-confirm bg-m-gg text-m-tg',
  quiet: 'border-transparent bg-m-b2 text-m-t3',
}

const SIZE = {
  sm: 'h-4 px-[5px] text-[10px]',
  md: 'h-[18px] px-[6px] text-[10px]',
  lg: 'h-[22px] px-2 text-[11px]',
}

interface HealthTagProps {
  status: string | null | undefined
  size?: keyof typeof SIZE
  /** Print the whole word ("Questionable"), and "Active" as a tag. In a
   *  tight row a healthy player is a green dot, so the tags stand out. */
  full?: boolean
  /** What's wrong, after the status: "Hamstring". */
  detail?: string | null
  title?: string
  className?: string
}

/** A player's health beside his name: red, orange or green (`healthOf`). */
export function HealthTag({ status, size = 'sm', full = false, detail, title, className }: HealthTagProps) {
  const health = healthOf(status)
  if (!health) return null
  if (health.short === 'Active' && !full) {
    return (
      <span className={cn('inline-block size-1.5 shrink-0 self-center rounded-full bg-confirm', className)} title={health.label} data-health="good">
        <span className="sr-only">{health.label}</span>
      </span>
    )
  }
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center self-center whitespace-nowrap rounded-pill border font-bold leading-none tracking-normal',
        SIZE[size],
        TONE[health.tone],
        className,
      )}
      title={title ?? health.label}
      data-health={health.tone}
    >
      {full ? health.label : health.short}
      {detail && health.tone !== 'good' && <span className="ml-1 font-semibold">· {detail}</span>}
    </span>
  )
}
