import { describe, it, expect, beforeEach } from 'vitest'
import { useUIStore } from '@/stores/ui.store'

describe('UI Store (useUIStore)', () => {
  beforeEach(() => {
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
})
