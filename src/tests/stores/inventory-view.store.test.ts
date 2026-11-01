import { describe, it, expect, beforeEach } from 'vitest'
import { useInventoryViewStore } from '@/modules/inventory/stores/inventory-view.store'

describe('Inventory View Store (useInventoryViewStore)', () => {
  beforeEach(() => {
    useInventoryViewStore.getState().resetFilters()
  })

  it('should have standard initial state', () => {
    const state = useInventoryViewStore.getState()
    expect(state.viewMode).toBe('table')
    expect(state.searchQuery).toBe('')
    expect(state.selectedCategory).toBeNull()
    expect(state.statusFilter).toBe('ALL')
    expect(state.sortField).toBe('name')
    expect(state.sortOrder).toBe('asc')
  })

  it('should update view mode between table, grid, and list', () => {
    useInventoryViewStore.getState().setViewMode('grid')
    expect(useInventoryViewStore.getState().viewMode).toBe('grid')

    useInventoryViewStore.getState().setViewMode('list')
    expect(useInventoryViewStore.getState().viewMode).toBe('list')

    useInventoryViewStore.getState().setViewMode('table')
    expect(useInventoryViewStore.getState().viewMode).toBe('table')
  })

  it('should update search query and category filters', () => {
    useInventoryViewStore.getState().setSearchQuery('Arabica')
    expect(useInventoryViewStore.getState().searchQuery).toBe('Arabica')

    useInventoryViewStore.getState().setSelectedCategory('Beverage')
    expect(useInventoryViewStore.getState().selectedCategory).toBe('Beverage')

    useInventoryViewStore.getState().setStatusFilter('LOW_STOCK')
    expect(useInventoryViewStore.getState().statusFilter).toBe('LOW_STOCK')
  })

  it('should handle sorting and toggling sort direction', () => {
    useInventoryViewStore.getState().setSort('stock', 'desc')
    let state = useInventoryViewStore.getState()
    expect(state.sortField).toBe('stock')
    expect(state.sortOrder).toBe('desc')

    useInventoryViewStore.getState().toggleSortOrder()
    state = useInventoryViewStore.getState()
    expect(state.sortOrder).toBe('asc')
  })

  it('should reset all filters and search back to defaults', () => {
    useInventoryViewStore.getState().setSearchQuery('Espresso')
    useInventoryViewStore.getState().setSelectedCategory('Coffee')
    useInventoryViewStore.getState().setStatusFilter('OUT_OF_STOCK')
    useInventoryViewStore.getState().setSort('price', 'desc')

    useInventoryViewStore.getState().resetFilters()

    const state = useInventoryViewStore.getState()
    expect(state.searchQuery).toBe('')
    expect(state.selectedCategory).toBeNull()
    expect(state.statusFilter).toBe('ALL')
    expect(state.sortField).toBe('name')
    expect(state.sortOrder).toBe('asc')
  })
})
