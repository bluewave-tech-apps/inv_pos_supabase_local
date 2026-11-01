import { create } from 'zustand'
import { devtools, persist } from 'zustand/middleware'
import { safeJSONStorage } from '@/lib/storage/safeStorage'

export interface UIState {
  isSidebarCollapsed: boolean
  isMobileSidebarOpen: boolean
  isCommandSearchOpen: boolean

  toggleSidebarCollapse: () => void
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleMobileSidebar: () => void
  setMobileSidebarOpen: (open: boolean) => void
  toggleCommandSearch: () => void
  setCommandSearchOpen: (open: boolean) => void
}

export const useUIStore = create<UIState>()(
  devtools(
    persist(
      (set) => ({
        isSidebarCollapsed: false,
        isMobileSidebarOpen: false,
        isCommandSearchOpen: false,

        toggleSidebarCollapse: () =>
          set(
            (state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed }),
            false,
            'ui/toggleSidebarCollapse',
          ),

        setSidebarCollapsed: (collapsed: boolean) =>
          set({ isSidebarCollapsed: collapsed }, false, 'ui/setSidebarCollapsed'),

        toggleMobileSidebar: () =>
          set(
            (state) => ({ isMobileSidebarOpen: !state.isMobileSidebarOpen }),
            false,
            'ui/toggleMobileSidebar',
          ),

        setMobileSidebarOpen: (open: boolean) =>
          set({ isMobileSidebarOpen: open }, false, 'ui/setMobileSidebarOpen'),

        toggleCommandSearch: () =>
          set(
            (state) => ({ isCommandSearchOpen: !state.isCommandSearchOpen }),
            false,
            'ui/toggleCommandSearch',
          ),

        setCommandSearchOpen: (open: boolean) =>
          set({ isCommandSearchOpen: open }, false, 'ui/setCommandSearchOpen'),
      }),
      {
        name: 'app_ui_shell_v1',
        storage: safeJSONStorage,
        partialize: (state) => ({ isSidebarCollapsed: state.isSidebarCollapsed }),
      },
    ),
    { name: 'UIStore' },
  ),
)
