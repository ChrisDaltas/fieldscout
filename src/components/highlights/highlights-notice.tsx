import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

/** A failed Highlights read: what failed, the server's reason, and Retry. */
export function HighlightsError({
  title,
  detail,
  retrying,
  onRetry,
}: {
  title: string
  detail: string | null
  retrying: boolean
  onRetry: () => void
}) {
  return (
    <div role="alert" className="flex max-w-xl items-center gap-3 rounded-message bg-negative-soft px-4 py-3">
      <Icon name="info-circle" size={16} className="shrink-0 text-negative-strong" />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-ink">{title}</p>
        {detail && <p className="mt-0.5 break-words text-[11px] font-medium text-n-3">{detail}</p>}
      </div>
      <Button size="md" onClick={onRetry} disabled={retrying}>
        {retrying ? 'Loading…' : 'Retry'}
      </Button>
    </div>
  )
}
