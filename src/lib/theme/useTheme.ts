import { create } from 'zustand'

export type ThemeMode = 'light' | 'dark' | 'system'

interface ThemeState {
  theme: ThemeMode
  resolvedTheme: 'light' | 'dark'
  setTheme: (theme: ThemeMode) => void
  initializeTheme: () => void
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'dark'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyThemeToDocument(theme: ThemeMode): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'dark'
  const resolved = theme === 'system' ? getSystemTheme() : theme
  const root = document.documentElement

  if (resolved === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }

  return resolved
}

export const useTheme = create<ThemeState>((set, get) => ({
  theme: 'dark',
  resolvedTheme: 'dark',

  setTheme: (theme: ThemeMode) => {
    const resolved = applyThemeToDocument(theme)
    if (typeof window !== 'undefined') {
      localStorage.setItem('app_theme', theme)
    }
    set({ theme, resolvedTheme: resolved })
  },

  initializeTheme: () => {
    if (typeof window === 'undefined') return

    const savedTheme = (localStorage.getItem('app_theme') as ThemeMode) || 'dark'
    const resolved = applyThemeToDocument(savedTheme)
    set({ theme: savedTheme, resolvedTheme: resolved })

    // Watch for OS theme changes
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleMediaChange = () => {
      if (get().theme === 'system') {
        const updatedResolved = applyThemeToDocument('system')
        set({ resolvedTheme: updatedResolved })
      }
    }

    mediaQuery.addEventListener('change', handleMediaChange)
  },
}))

