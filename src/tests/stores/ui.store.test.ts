import { describe, it, expect, beforeEach } from 'vitest'
import { useUIStore, getSystemTheme } from '@/stores/ui.store'
import { useTheme } from '@/lib/theme/useTheme'

describe('UI Store (useUIStore)', () => {
  beforeEach(() => {
    useUIStore.getState().resetLayoutConfig()
    useUIStore.setState({
      isSidebarCollapsed: false,
      isMobileSidebarOpen: false,
      isCommandSearchOpen: false,
    })
  })

  it('should have correct initial default states', () => {
    const state = useUIStore.getState()
    expect(state.isSidebarCollapsed).toBe(false)
    expect(state.isMobileSidebarOpen).toBe(false)
    expect(state.isCommandSearchOpen).toBe(false)
    expect(state.theme).toBe('system')
    expect(state.resolvedTheme).toBe(getSystemTheme())
    expect(state.layoutDensity).toBe('comfortable')
    expect(state.contentWidth).toBe('contained')
  })

  it('should toggle sidebar collapse state', () => {
    expect(useUIStore.getState().isSidebarCollapsed).toBe(false)
    useUIStore.getState().toggleSidebarCollapse()
    expect(useUIStore.getState().isSidebarCollapsed).toBe(true)
    useUIStore.getState().toggleSidebarCollapse()
    expect(useUIStore.getState().isSidebarCollapsed).toBe(false)
  })

  it('should set sidebar collapse state explicitly', () => {
    useUIStore.getState().setSidebarCollapsed(true)
    expect(useUIStore.getState().isSidebarCollapsed).toBe(true)
    useUIStore.getState().setSidebarCollapsed(false)
    expect(useUIStore.getState().isSidebarCollapsed).toBe(false)
  })

  it('should toggle and set mobile sidebar state', () => {
    useUIStore.getState().toggleMobileSidebar()
    expect(useUIStore.getState().isMobileSidebarOpen).toBe(true)

    useUIStore.getState().setMobileSidebarOpen(false)
    expect(useUIStore.getState().isMobileSidebarOpen).toBe(false)
  })

  it('should toggle and set command search dialog state', () => {
    useUIStore.getState().toggleCommandSearch()
    expect(useUIStore.getState().isCommandSearchOpen).toBe(true)

    useUIStore.getState().setCommandSearchOpen(false)
    expect(useUIStore.getState().isCommandSearchOpen).toBe(false)
  })

  it('should toggle theme modes and update resolvedTheme, document attributes, and colorScheme', () => {
    let metaEl: HTMLMetaElement | null = null
    if (typeof document !== 'undefined') {
      metaEl = document.querySelector('meta[name="theme-color"]')
      if (!metaEl) {
        metaEl = document.createElement('meta')
        metaEl.setAttribute('name', 'theme-color')
        metaEl.setAttribute('content', '#f5f5f7')
        document.head.appendChild(metaEl)
      }
    }

    // Switch to light
    useUIStore.getState().setTheme('light')
    expect(useUIStore.getState().theme).toBe('light')
    expect(useUIStore.getState().resolvedTheme).toBe('light')
    if (typeof document !== 'undefined') {
      expect(document.documentElement.classList.contains('dark')).toBe(false)
      expect(document.documentElement.getAttribute('data-theme')).toBe('light')
      expect(document.documentElement.style.colorScheme).toBe('light')
      expect(metaEl?.getAttribute('content')).toBe('#f5f5f7')
    }

    // Switch to dark
    useUIStore.getState().setTheme('dark')
    expect(useUIStore.getState().theme).toBe('dark')
    expect(useUIStore.getState().resolvedTheme).toBe('dark')
    if (typeof document !== 'undefined') {
      expect(document.documentElement.classList.contains('dark')).toBe(true)
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
      expect(document.documentElement.style.colorScheme).toBe('dark')
      expect(metaEl?.getAttribute('content')).toBe('#000000')
    }

    // Switch to system
    useUIStore.getState().setTheme('system')
    expect(useUIStore.getState().theme).toBe('system')
    expect(['light', 'dark']).toContain(useUIStore.getState().resolvedTheme)
  })

  it('should change layout density and content width correctly', () => {
    useUIStore.getState().setLayoutDensity('compact')
    expect(useUIStore.getState().layoutDensity).toBe('compact')

    useUIStore.getState().setLayoutDensity('comfortable')
    expect(useUIStore.getState().layoutDensity).toBe('comfortable')

    useUIStore.getState().setContentWidth('full')
    expect(useUIStore.getState().contentWidth).toBe('full')

    useUIStore.getState().setContentWidth('contained')
    expect(useUIStore.getState().contentWidth).toBe('contained')
  })

  it('should reset layout and theme configuration back to defaults', () => {
    useUIStore.getState().setTheme('dark')
    useUIStore.getState().setLayoutDensity('compact')
    useUIStore.getState().setContentWidth('full')
    useUIStore.getState().setSidebarCollapsed(true)

    useUIStore.getState().resetLayoutConfig()

    const state = useUIStore.getState()
    expect(state.theme).toBe('system')
    expect(state.resolvedTheme).toBe(getSystemTheme())
    expect(state.layoutDensity).toBe('comfortable')
    expect(state.contentWidth).toBe('contained')
    expect(state.isSidebarCollapsed).toBe(false)
  })

  it('should maintain backward compatibility via useTheme adapter', () => {
    const themeStore = useTheme.getState()

    themeStore.setTheme('light')
    expect(useTheme.getState().theme).toBe('light')
    expect(useUIStore.getState().theme).toBe('light')

    themeStore.setTheme('dark')
    expect(useTheme.getState().theme).toBe('dark')
    expect(useUIStore.getState().theme).toBe('dark')
  })
})
