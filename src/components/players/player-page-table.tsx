import { oprkPillClass } from '@/components/leagues/my-team-ops'
import type { PageCell, PageRow, PageTable } from '@/components/players/player-page-tab-ops'
import { PROJ_TEXT } from '@/components/players/projected-points'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'

/** Holds still while the rest scrolls sideways. Give it a fill, so nothing
 *  shows through. */
const FIXED = 'sticky left-0 z-[1]'
/** The rule at the start of each group of columns. */
const GROUP = 'border-l border-n-4'
/** The shared header's grey is too faint on this fill at 10px. */
const HEAD = 'text-n-3'

/** The player page's one table: the phone profile's shape at desktop size. */
export function PlayerTable({ table, label }: { table: PageTable; label: string }) {
  const starts = groupStarts(table)
  const lead = table.k2Label ? 2 : 1
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-panel" data-player-table>
      <Table className="text-[11px]" aria-label={label}>
        <TableHeader>
          {table.groups.length > 0 && (
            <TableRow className="border-0">
              <th colSpan={lead} className={cn(FIXED, 'bg-surface-sunken p-0')} aria-hidden />
              {table.groups.map((g) => (
                <th key={g.label} colSpan={g.cols} scope="colgroup" className={cn(GROUP, 'h-6 px-3 text-left text-[10px] font-semibold text-n-3')}>
                  {g.label}
                </th>
              ))}
            </TableRow>
          )}
          <TableRow>
            <TableHead scope="col" className={cn(FIXED, HEAD, 'bg-surface-sunken')}>
              {table.k1Label}
            </TableHead>
            {table.k2Label && <TableHead scope="col" className={HEAD}>{table.k2Label}</TableHead>}
            {table.cols.map((c, i) => (
              <TableHead key={i} scope="col" className={cn(HEAD, 'whitespace-nowrap text-right', starts.has(i) && GROUP)}>
                {c}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row) => (
            <TableRow
              key={row.key}
              className={row.current ? 'bg-accent-soft hover:bg-accent-soft' : 'bg-white'}
              data-row={row.key}
              data-current={row.current || undefined}
            >
              <th scope="row" className={cn(FIXED, 'fs-num bg-inherit whitespace-nowrap px-3 py-2 text-left font-semibold text-n-3')}>
                {row.k1}
                {row.current && <span className="sr-only"> (this week)</span>}
              </th>
              {table.k2Label && <Opponent row={row} />}
              {row.cells.map((cell, i) => (
                <TableCell
                  key={i}
                  className={cn('fs-num whitespace-nowrap py-2 text-right', starts.has(i) && GROUP, CELL[cell.kind])}
                >
                  {cell.kind === 'wait' ? <Skeleton className="ml-auto h-3 w-7" /> : cell.value}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

const CELL: Record<PageCell['kind'], string> = {
  plain: 'font-medium',
  strong: 'font-bold',
  proj: cn('font-medium', PROJ_TEXT),
  note: 'text-[10px] font-medium text-n-3',
  dash: 'text-n-6',
  bye: '',
  wait: '',
  // The phone's tints: colour here is kept for the matchup.
  good: 'font-medium',
  mid: 'font-medium',
  bad: 'font-medium',
}

function Opponent({ row }: { row: PageRow }) {
  const tone = row.k2Tone
  const ranked = tone === 'positive' || tone === 'negative' || tone === 'caution'
  return (
    <TableCell className={cn('whitespace-nowrap py-2 font-semibold', tone === 'muted' && 'text-n-3', tone === 'none' && 'text-n-6')}>
      {row.k2}
      {row.oprk && ranked && (
        <span className={cn('fs-num ml-1.5 inline-flex rounded-sm px-1 py-px text-[9px] font-bold', oprkPillClass(tone))} data-oprk={row.oprk}>
          {row.oprk}
        </span>
      )}
    </TableCell>
  )
}

/** The columns a group begins at. */
function groupStarts(table: PageTable): Set<number> {
  const starts = new Set<number>()
  let at = 0
  for (const g of table.groups) {
    starts.add(at)
    at += g.cols
  }
  return starts
}
