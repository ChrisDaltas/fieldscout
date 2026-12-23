import { cn } from '@/lib/utils'

export type PositionCode = 'QB' | 'RB' | 'WR' | 'TE' | 'K' | 'DEF' | 'FLEX'

interface PositionBadgeProps {
  position: string
  size?: 'sm' | 'md'
  /** What the tag prints, when it isn't the code itself (mobile: "D/ST"). */
  label?: string
  className?: string
}

const STYLES: Record<string, string> = {
  QB: 'bg-pos-qb text-white',
  RB: 'bg-pos-rb text-white',
  WR: 'bg-pos-wr text-white',
  TE: 'bg-pos-te text-white',
  K: 'bg-pos-k text-pos-text-dark',
  DEF: 'bg-pos-def text-pos-text-dark',
  DST: 'bg-pos-def text-pos-text-dark',
  FLEX: 'bg-pos-flex text-white',
  // IDP codes (league roster builder, spec §7.3.2) share one grey.
  DL: 'bg-pos-idp text-white',
  LB: 'bg-pos-idp text-white',
  DB: 'bg-pos-idp text-white',
}

// Position pickers are the one exception to the accent-selected rule: the
// selected position fills with that position's own colour. Applied via
// className over the shared tab/segment control, so it must be `data-state`
// driven — a plain `bg-pos-*` loses to the primitive's
// `data-[state=active]:bg-accent`, which carries an extra attribute selector.
// Full literal strings so Tailwind's scanner emits them. A key with no entry
// ('All', 'Overall') has no override → stays the accent fill.
//
// LV.11 deleted this map's `FilterChip` twin (`POSITION_FILTER_ACTIVE`, plain
// `bg-pos-*` + a `hover:` repeat) when the last single-select position chip
// row moved onto `Segment`. A future filter control that needs it again should
// take it from git history rather than re-deriving it.
export const POSITION_TAB_ACTIVE: Record<string, string> = {
  QB: 'before:bg-pos-qb before:bg-key-fill before:shadow-key-fill data-[state=active]:text-white',
  RB: 'before:bg-pos-rb before:bg-key-fill before:shadow-key-fill data-[state=active]:text-white',
  WR: 'before:bg-pos-wr before:bg-key-fill before:shadow-key-fill data-[state=active]:text-white',
  TE: 'before:bg-pos-te before:bg-key-fill before:shadow-key-fill data-[state=active]:text-white',
  FLEX: 'before:bg-pos-flex before:bg-key-fill before:shadow-key-fill data-[state=active]:text-white',
  K: 'before:bg-pos-k before:bg-key-fill before:shadow-key-fill data-[state=active]:text-pos-text-dark',
  DEF: 'before:bg-pos-def before:bg-key-fill before:shadow-key-fill data-[state=active]:text-pos-text-dark',
  DST: 'before:bg-pos-def before:bg-key-fill before:shadow-key-fill data-[state=active]:text-pos-text-dark',
}

/** A position's fill + text colour, for a chip that can't be the badge
 *  itself (a lineup slot chip sized to its row). Null for an unknown code. */
export function positionFillClass(position: string): string | null {
  return STYLES[position] ?? null
}

export function PositionBadge({
  position,
  size = 'sm',
  label,
  className,
}: PositionBadgeProps) {
  const style = STYLES[position] ?? STYLES.FLEX
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-sm font-sans font-extrabold',
        size === 'sm' ? 'h-[15px] min-w-[26px] px-1 text-[9px]' : 'h-chip px-1.5 text-[11px]',
        style,
        className,
      )}
    >
      {label ?? position}
    </span>
  )
}
