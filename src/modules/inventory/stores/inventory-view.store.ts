import { create } from 'zustand'
import { devtools } from 'zustand/middleware'

export type ViewMode = 'table' | 'grid' | 'calendar' | 'list'
export type StockStatusFilter = 'ALL' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK'
export type SortField = 'name' | 'price' | 'stock' | 'sku'
export type SortOrder = 'asc' | 'desc'

export interface InventoryViewState {
  viewMode: ViewMode
  searchQuery: string
  selectedCategory: string | null
  statusFilter: StockStatusFilter
  sortField: SortField
  sortOrder: SortOrder

  // Actions
  setViewMode: (mode: ViewMode) => void
  setSearchQuery: (query: string) => void
  setSelectedCategory: (category: string | null) => void
  setStatusFilter: (status: StockStatusFilter) => void
  setSort: (field: SortField, order?: SortOrder) => void
  toggleSortOrder: () => void
  resetFilters: () => void
}

const initialState = {
  viewMode: 'table' as ViewMode,
  searchQuery: '',
  selectedCategory: null as string | null,
  statusFilter: 'ALL' as StockStatusFilter,
  sortField: 'name' as SortField,
  sortOrder: 'asc' as SortOrder,
}

export const useInventoryViewStore = create<InventoryViewState>()(
  devtools(
    (set) => ({
      ...initialState,

      setViewMode: (viewMode) =>
        set({ viewMode }, false, 'inventoryView/setViewMode'),

      setSearchQuery: (searchQuery) =>
        set({ searchQuery }, false, 'inventoryView/setSearchQuery'),

      setSelectedCategory: (selectedCategory) =>
        set({ selectedCategory }, false, 'inventoryView/setSelectedCategory'),

      setStatusFilter: (statusFilter) =>
        set({ statusFilter }, false, 'inventoryView/setStatusFilter'),

      setSort: (sortField, sortOrder) =>
        set(
          (state) => ({
            sortField,
            sortOrder: sortOrder ?? (state.sortField === sortField && state.sortOrder === 'asc' ? 'desc' : 'asc'),
          }),
          false,
          'inventoryView/setSort',
        ),

      toggleSortOrder: () =>
        set(
          (state) => ({
            sortOrder: state.sortOrder === 'asc' ? 'desc' : 'asc',
          }),
          false,
          'inventoryView/toggleSortOrder',
        ),

      resetFilters: () =>
        set(
          {
            searchQuery: '',
            selectedCategory: null,
            statusFilter: 'ALL',
            sortField: 'name',
            sortOrder: 'asc',
          },
          false,
          'inventoryView/resetFilters',
        ),
    }),
    { name: 'InventoryViewStore' },
  ),
)
