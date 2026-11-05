/**
 * Zustand Store for Inventory Items Directory Filters, Search, Pagination & Modals
 * Feature: 006-inventory-items-tracking
 */

import { create } from 'zustand'
import type { InventoryItemStatus } from '../schemas/inventory-item.schema'

interface InventoryItemsStoreState {
  search: string
  statusFilter: InventoryItemStatus | 'ALL'
  page: number
  pageSize: number
  sortBy: 'inventoryCode' | 'status' | 'createdAt' | 'updatedAt'
  sortOrder: 'asc' | 'desc'
  isCreateModalOpen: boolean
  editingItemId: string | null
  activeDetailTab:
    | 'general'
    | 'warehouses'
    | 'reorder'
    | 'storage'
    | 'batches'
    | 'serials'
    | 'documents'
    | 'audit'

  setSearch: (search: string) => void
  setStatusFilter: (status: InventoryItemStatus | 'ALL') => void
  setPage: (page: number) => void
  setPageSize: (pageSize: number) => void
  setSorting: (
    sortBy: 'inventoryCode' | 'status' | 'createdAt' | 'updatedAt',
    sortOrder?: 'asc' | 'desc'
  ) => void
  setCreateModalOpen: (open: boolean) => void
  setEditingItemId: (id: string | null) => void
  setActiveDetailTab: (
    tab:
      | 'general'
      | 'warehouses'
      | 'reorder'
      | 'storage'
      | 'batches'
      | 'serials'
      | 'documents'
      | 'audit'
  ) => void
  resetFilters: () => void
}

export const useInventoryItemsStore = create<InventoryItemsStoreState>((set) => ({
  search: '',
  statusFilter: 'ALL',
  page: 1,
  pageSize: 20,
  sortBy: 'inventoryCode',
  sortOrder: 'asc',
  isCreateModalOpen: false,
  editingItemId: null,
  activeDetailTab: 'general',

  setSearch: (search) => set({ search, page: 1 }),
  setStatusFilter: (statusFilter) => set({ statusFilter, page: 1 }),
  setPage: (page) => set({ page }),
  setPageSize: (pageSize) => set({ pageSize, page: 1 }),
  setSorting: (sortBy, sortOrder) =>
    set((state) => ({
      sortBy,
      sortOrder:
        sortOrder ?? (state.sortBy === sortBy && state.sortOrder === 'asc' ? 'desc' : 'asc'),
    })),
  setCreateModalOpen: (isCreateModalOpen) => set({ isCreateModalOpen }),
  setEditingItemId: (editingItemId) => set({ editingItemId }),
  setActiveDetailTab: (activeDetailTab) => set({ activeDetailTab }),
  resetFilters: () =>
    set({
      search: '',
      statusFilter: 'ALL',
      page: 1,
      pageSize: 20,
      sortBy: 'inventoryCode',
      sortOrder: 'asc',
    }),
}))

