'use client'

import { PlayerViewModal } from '@/components/players/player-view-modal'
import { PlayerWindow } from '@/components/players/player-window'
import type { PlayerWindowState } from '@/stores/player-windows-store'

// Above page chrome (top nav is z-40); Radix popovers/menus inside a window
// portal even higher, so their layering still works.
const BASE_Z = 60

/**
 * The player windows and the player view themselves — everything
 * `PlayerWindowsLayer` draws. Split out so the layer can load it on demand:
 * this file pulls in the whole player card, the full player view and the
 * phone's player profile, which no page needs until a player is opened.
 */
export default function PlayerWindowsContent({
  windows,
  mobile,
}: {
  windows: readonly PlayerWindowState[]
  mobile: boolean
}) {
  return (
    <>
      {!mobile &&
        windows.map((w, i) => (
          <PlayerWindow
            key={w.playerId}
            window={w}
            stackIndex={i}
            zIndex={BASE_Z + i}
            isTop={i === windows.length - 1}
          />
        ))}
      {/* The decision view (D486(13)) — one modal, opened from the cards. */}
      <PlayerViewModal />
    </>
  )
}
