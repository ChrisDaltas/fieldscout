import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

// The league sidebar — 188px expanded, 41px minimised; drag-resizable.
const SIDEBAR_DEFAULT = 188
const SIDEBAR_MIN = 160
const SIDEBAR_MAX = 280
const SIDEBAR_COLLAPSED = 41

interface UIStore {
  sidebarWidth: number
  isSidebarCollapsed: boolean
  isCommandPaletteOpen: boolean
  isCreateListOpen: boolean
  /** When set, the global create-list dialog adds this player to the new list. */
  createListSeedPlayerId: string | null
  isHistoryExpanded: boolean
  /** A desktop user chose the mobile layout in a very narrow window. Not
   *  persisted; cleared when the window is back at the desktop minimum. */
  forceMobileLayout: boolean

  setSidebarWidth: (width: number) => void
  toggleSidebarCollapsed: () => void
  setCommandPaletteOpen: (open: boolean) => void
  toggleCommandPalette: () => void
  setCreateListOpen: (open: boolean) => void
  setCreateListSeedPlayerId: (playerId: string | null) => void
  toggleHistoryExpanded: () => void
  setForceMobileLayout: (force: boolean) => void
}

export const SIDEBAR_DIMENSIONS = {
  default: SIDEBAR_DEFAULT,
  min: SIDEBAR_MIN,
  max: SIDEBAR_MAX,
  collapsed: SIDEBAR_COLLAPSED,
}

export const useUIStore = create<UIStore>()(
  persist(
    (set) => ({
      sidebarWidth: SIDEBAR_DEFAULT,
      isSidebarCollapsed: false,
      isCommandPaletteOpen: false,
      isCreateListOpen: false,
      createListSeedPlayerId: null,
      isHistoryExpanded: false,
      forceMobileLayout: false,

      setSidebarWidth: (width) =>
        set({
          sidebarWidth: Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, width)),
        }),
      toggleSidebarCollapsed: () =>
        set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),
      setCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
      toggleCommandPalette: () =>
        set((state) => ({ isCommandPaletteOpen: !state.isCommandPaletteOpen })),
      setCreateListOpen: (open) => set({ isCreateListOpen: open }),
      setCreateListSeedPlayerId: (playerId) =>
        set({ createListSeedPlayerId: playerId }),
      toggleHistoryExpanded: () =>
        set((state) => ({ isHistoryExpanded: !state.isHistoryExpanded })),
      setForceMobileLayout: (force) => set({ forceMobileLayout: force }),
    }),
    {
      name: 'fieldscout.ui',
      storage: createJSONStorage(() => localStorage),
      // v2 (2026-12-30): the sidebar became the league's own menu. A width or
      // a minimised state saved for the old main menu resets once.
      version: 2,
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Partial<UIStore>
        return version < 2 ? { ...state, sidebarWidth: SIDEBAR_DEFAULT, isSidebarCollapsed: false } : state
      },
      partialize: (state) => ({
        sidebarWidth: state.sidebarWidth,
        isSidebarCollapsed: state.isSidebarCollapsed,
        isHistoryExpanded: state.isHistoryExpanded,
      }),
    },
  ),
)
