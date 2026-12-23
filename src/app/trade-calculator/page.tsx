import type { Metadata } from 'next'

import { GuestShell } from '@/components/layout/guest-shell'
import { TradeCalculator } from '@/components/trade-calculator/trade-calculator'
import { loadTradeCalculatorData } from '@/lib/trade-calculator/load-players'

/** Projections change hourly at most; serve a cached page in between. */
export const revalidate = 3600

export const metadata: Metadata = {
  title: 'Fantasy football trade calculator · FieldScout',
  description:
    'Free redraft trade calculator for 2, 3 and 4-team trades. Pick your PPR setting and league size and see who wins, priced on rest-of-season projections.',
}

/**
 * The public trade calculator (spec-trade-calculator.md — public, ruled by
 * Chris). Reads no cookies, so it builds as a cached page; signed-in visitors
 * are sent to the in-app version by the middleware, like the landing page.
 */
export default async function PublicTradeCalculatorPage() {
  const data = await loadTradeCalculatorData()
  return (
    <GuestShell>
      <div className="space-y-[19px]">
        <div>
          <p className="fs-overline text-n-6">Tools</p>
          <h1 className="mt-[3px] text-h3">Trade calculator</h1>
          <p className="mt-1.5 max-w-xl text-[11px] font-medium text-n-3">
            Add the players each team sends and see who comes out ahead. Works for 2, 3 and 4-team
            redraft trades.
          </p>
        </div>
        <TradeCalculator players={data.players} basis={data.basis} />
      </div>
    </GuestShell>
  )
}
