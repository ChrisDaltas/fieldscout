'use client'

import { useRouter } from 'next/navigation'
import { startTransition, useState } from 'react'

import { GuestShell } from '@/components/layout/guest-shell'
import { NoPlayer } from '@/components/players/player-page'

/** His public page couldn't be made and no earlier copy was kept. */
export default function PublicPlayerError({ reset }: { reset: () => void }) {
  const router = useRouter()
  const [retrying, setRetrying] = useState(false)
  return (
    <GuestShell>
      <NoPlayer
        notFound={false}
        retrying={retrying}
        onRetry={() => {
          setRetrying(true)
          startTransition(() => {
            router.refresh()
            reset()
            setRetrying(false)
          })
        }}
      />
    </GuestShell>
  )
}
