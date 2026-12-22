import { createHighlightsClient, highlightsFailure, loadHub } from '@/lib/highlights/read'
import { highlightsError, highlightsOk } from '@/lib/highlights/read-response'

export const dynamic = 'force-dynamic'

/** GET /api/highlights: every row of the Highlights hub. Open to signed-out
 *  visitors; the same answer for everyone. */
export async function GET() {
  try {
    return highlightsOk(await loadHub(createHighlightsClient()))
  } catch (error) {
    const { status, body } = highlightsFailure(error)
    return highlightsError(status, body.error)
  }
}
