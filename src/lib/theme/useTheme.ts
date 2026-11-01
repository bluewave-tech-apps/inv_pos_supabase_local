import { useUIStore, type ThemeMode } from '@/stores/ui.store'

export type { ThemeMode }

export function useTheme() {
  const theme = useUIStore((state) => state.theme)
  const resolvedTheme = useUIStore((state) => state.resolvedTheme)
  const setTheme = useUIStore((state) => state.setTheme)
  const initializeTheme = useUIStore((state) => state.initializeTheme)

  return {
    theme,
    resolvedTheme,
    setTheme,
    initializeTheme,
  }
}

// Backward-compatibility getState accessor for tests & imperative access
useTheme.getState = () => {
  const state = useUIStore.getState()
  return {
    theme: state.theme,
    resolvedTheme: state.resolvedTheme,
    setTheme: state.setTheme,
    initializeTheme: state.initializeTheme,
  }
}
