import { createHighlightsClient, highlightsFailure, loadPage } from '@/lib/highlights/read'
import { highlightsError, highlightsOk } from '@/lib/highlights/read-response'

export const dynamic = 'force-dynamic'

/** GET /api/highlights: every row of the Highlights page. Open to signed-out
 *  visitors; the same answer for everyone. */
export async function GET() {
  try {
    return highlightsOk(await loadPage(createHighlightsClient()))
  } catch (error) {
    const { status, body } = highlightsFailure(error)
    return highlightsError(status, body.error)
  }
}
