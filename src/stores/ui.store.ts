import { create } from 'zustand'
import { devtools, persist } from 'zustand/middleware'
import { safeJSONStorage } from '@/lib/storage/safeStorage'

export type ThemeMode = 'light' | 'dark' | 'system'
export type LayoutDensity = 'comfortable' | 'compact'
export type ContentWidth = 'contained' | 'full'

export interface UIState {
  // Theme & Appearance
  theme: ThemeMode
  resolvedTheme: 'light' | 'dark'
  setTheme: (theme: ThemeMode) => void
  initializeTheme: () => void

  // Layout Configuration
  isSidebarCollapsed: boolean
  isMobileSidebarOpen: boolean
  isCommandSearchOpen: boolean
  layoutDensity: LayoutDensity
  contentWidth: ContentWidth

  toggleSidebarCollapse: () => void
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleMobileSidebar: () => void
  setMobileSidebarOpen: (open: boolean) => void
  toggleCommandSearch: () => void
  setCommandSearchOpen: (open: boolean) => void
  setLayoutDensity: (density: LayoutDensity) => void
  setContentWidth: (width: ContentWidth) => void
  resetLayoutConfig: () => void
}

export function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

export function applyThemeToDocument(theme: ThemeMode): 'light' | 'dark' {
  const resolved = theme === 'system' ? getSystemTheme() : theme

  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement
    if (resolved === 'dark') {
      root.classList.add('dark')
      root.setAttribute('data-theme', 'dark')
      root.style.colorScheme = 'dark'
    } else {
      root.classList.remove('dark')
      root.setAttribute('data-theme', 'light')
      root.style.colorScheme = 'light'
    }

    const themeColorMeta = document.querySelector('meta[name="theme-color"]')
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', resolved === 'dark' ? '#000000' : '#f5f5f7')
    }
  }

  return resolved
}

export function applyDensityToDocument(density: LayoutDensity): LayoutDensity {
  const normalized: LayoutDensity = density === 'compact' ? 'compact' : 'comfortable'
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.setAttribute('data-density', normalized)
  }
  return normalized
}

let mediaQueryListenerAttached = false

export const useUIStore = create<UIState>()(
  devtools(
    persist(
      (set, get) => ({
        // Theme State (SSR-safe default; initializeTheme() applies OS/persisted preference after mount)
        theme: 'system',
        resolvedTheme: 'light',

        setTheme: (theme: ThemeMode) => {
          const resolved = applyThemeToDocument(theme)
          set({ theme, resolvedTheme: resolved }, false, 'ui/setTheme')
        },

        initializeTheme: () => {
          const currentTheme = get().theme || 'system'
          const resolved = applyThemeToDocument(currentTheme)
          applyDensityToDocument(get().layoutDensity || 'comfortable')
          set({ resolvedTheme: resolved }, false, 'ui/initializeTheme')

          if (
            typeof window !== 'undefined' &&
            window.matchMedia &&
            !mediaQueryListenerAttached
          ) {
            mediaQueryListenerAttached = true
            const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
            const handleMediaChange = () => {
              if (get().theme === 'system') {
                const updatedResolved = applyThemeToDocument('system')
                set({ resolvedTheme: updatedResolved }, false, 'ui/systemThemeChanged')
              }
            }
            mediaQuery.addEventListener('change', handleMediaChange)
          }
        },

        // Layout Configuration
        isSidebarCollapsed: false,
        isMobileSidebarOpen: false,
        isCommandSearchOpen: false,
        layoutDensity: 'comfortable',
        contentWidth: 'contained',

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

        setLayoutDensity: (density: LayoutDensity) => {
          const applied = applyDensityToDocument(density)
          set({ layoutDensity: applied }, false, 'ui/setLayoutDensity')
        },

        setContentWidth: (width: ContentWidth) =>
          set({ contentWidth: width }, false, 'ui/setContentWidth'),

        resetLayoutConfig: () => {
          const defaultTheme: ThemeMode = 'system'
          const resolved = applyThemeToDocument(defaultTheme)
          applyDensityToDocument('comfortable')
          set(
            {
              theme: defaultTheme,
              resolvedTheme: resolved,
              isSidebarCollapsed: false,
              layoutDensity: 'comfortable',
              contentWidth: 'contained',
            },
            false,
            'ui/resetLayoutConfig',
          )
        },
      }),
      {
        name: 'app_ui_shell_v1',
        storage: safeJSONStorage,
        partialize: (state) => ({
          theme: state.theme,
          isSidebarCollapsed: state.isSidebarCollapsed,
          layoutDensity: state.layoutDensity,
          contentWidth: state.contentWidth,
        }),
        onRehydrateStorage: () => (state) => {
          if (state?.theme) {
            state.resolvedTheme = applyThemeToDocument(state.theme)
          }
          if (state?.layoutDensity) {
            applyDensityToDocument(state.layoutDensity)
          }
        },
      },
    ),
    { name: 'UIStore', enabled: import.meta.env.DEV },
  ),
)
