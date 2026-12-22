import { ERROR_COPY, errorMessage } from '@/components/highlights/highlights-ops'

/** A failed Highlights read on the phone: the reason, and Retry. */
export function MHighlightsError({
  title = ERROR_COPY,
  error,
  retrying,
  onRetry,
}: {
  title?: string
  error: unknown
  retrying: boolean
  onRetry: () => void
}) {
  const detail = errorMessage(error)
  return (
    <div role="alert" className="my-3 flex items-center gap-3 rounded-message bg-m-gr px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold leading-[18px] text-m-tr">{title}</p>
        {detail && <p className="mt-0.5 break-words text-[12px] font-medium leading-4 text-m-tr">{detail}</p>}
      </div>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="flex h-9 flex-none items-center rounded-pill bg-m-b0 px-4 text-[13px] font-semibold text-m-t1 disabled:opacity-60"
      >
        {retrying ? 'Loading…' : 'Retry'}
      </button>
    </div>
  )
}
