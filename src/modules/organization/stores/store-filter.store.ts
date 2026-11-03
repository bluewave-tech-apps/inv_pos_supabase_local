/**
 * Zustand Store for Store Management UI Filters
 * Feature: 005-store-warehouse-assignment
 */

import { create } from 'zustand'
import type { StoreType } from '../types/store.types'

export interface StoreFilterState {
  search: string
  branchId: string
  storeType: StoreType | ''
  isActive: boolean | undefined
  page: number
  pageSize: number
  sortBy: 'storeCode' | 'name' | 'createdAt' | 'branch'
  sortOrder: 'asc' | 'desc'

  setSearch: (search: string) => void
  setBranchId: (branchId: string) => void
  setStoreType: (storeType: StoreType | '') => void
  setIsActive: (isActive: boolean | undefined) => void
  setPage: (page: number) => void
  setPageSize: (pageSize: number) => void
  setSorting: (sortBy: 'storeCode' | 'name' | 'createdAt' | 'branch', sortOrder: 'asc' | 'desc') => void
  resetFilters: () => void
}

const initialState = {
  search: '',
  branchId: '',
  storeType: '' as const,
  isActive: undefined,
  page: 1,
  pageSize: 20,
  sortBy: 'storeCode' as const,
  sortOrder: 'asc' as const,
}

export const useStoreFilterStore = create<StoreFilterState>((set) => ({
  ...initialState,

  setSearch: (search) => set({ search, page: 1 }),
  setBranchId: (branchId) => set({ branchId, page: 1 }),
  setStoreType: (storeType) => set({ storeType, page: 1 }),
  setIsActive: (isActive) => set({ isActive, page: 1 }),
  setPage: (page) => set({ page }),
  setPageSize: (pageSize) => set({ pageSize, page: 1 }),
  setSorting: (sortBy, sortOrder) => set({ sortBy, sortOrder, page: 1 }),
  resetFilters: () => set(initialState),
}))

