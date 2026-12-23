import { TradeCalculator } from '@/components/trade-calculator/trade-calculator'
import { TradeCalculatorHeader } from '@/components/trade-calculator/trade-calculator-header'
import { loadTradeCalculatorData } from '@/lib/trade-calculator/load-players'

export const revalidate = 3600

/** The trade calculator inside the app shell — same calculator as the public page. */
export default async function TradeCalculatorPage() {
  const data = await loadTradeCalculatorData()
  return (
    <>
      <TradeCalculatorHeader />
      <TradeCalculator players={data.players} basis={data.basis} />
    </>
  )
}
