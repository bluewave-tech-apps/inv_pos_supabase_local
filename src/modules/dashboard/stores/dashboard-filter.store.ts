/**
 * Company Operations Dashboard Filter & Layout Store (Zustand)
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/stores/dashboard-filter.store
 */

import { create } from 'zustand'
import type { DashboardTabKey } from '../realtime/useDashboardRealtime'

export interface DashboardFilterState {
  activeTab: DashboardTabKey
  branchId: string
  warehouseId: string
  dateFrom: string
  dateTo: string
  search: string
  status: string
  page: number
  pageSize: number
  hiddenWidgets: Record<string, boolean>
  exportDialogOpen: boolean

  setActiveTab: (tab: DashboardTabKey) => void
  setBranchId: (branchId: string) => void
  setWarehouseId: (warehouseId: string) => void
  setDateFrom: (dateFrom: string) => void
  setDateTo: (dateTo: string) => void
  setSearch: (search: string) => void
  setStatus: (status: string) => void
  setPage: (page: number) => void
  setPageSize: (pageSize: number) => void
  toggleWidget: (widgetKey: string) => void
  setExportDialogOpen: (open: boolean) => void
  resetFilters: () => void
}

export const useDashboardFilterStore = create<DashboardFilterState>((set) => ({
  activeTab: 'overview',
  branchId: '',
  warehouseId: '',
  dateFrom: '',
  dateTo: '',
  search: '',
  status: '',
  page: 1,
  pageSize: 20,
  hiddenWidgets: {},
  exportDialogOpen: false,

  setActiveTab: (activeTab) => set({ activeTab, page: 1, status: '' }),
  setBranchId: (branchId) => set({ branchId, warehouseId: '', page: 1 }),
  setWarehouseId: (warehouseId) => set({ warehouseId, page: 1 }),
  setDateFrom: (dateFrom) => set({ dateFrom, page: 1 }),
  setDateTo: (dateTo) => set({ dateTo, page: 1 }),
  setSearch: (search) => set({ search, page: 1 }),
  setStatus: (status) => set({ status, page: 1 }),
  setPage: (page) => set({ page: Math.max(1, page) }),
  setPageSize: (pageSize) => set({ pageSize, page: 1 }),
  toggleWidget: (widgetKey) =>
    set((state) => ({
      hiddenWidgets: {
        ...state.hiddenWidgets,
        [widgetKey]: !state.hiddenWidgets[widgetKey],
      },
    })),
  setExportDialogOpen: (exportDialogOpen) => set({ exportDialogOpen }),
  resetFilters: () =>
    set({
      branchId: '',
      warehouseId: '',
      dateFrom: '',
      dateTo: '',
      search: '',
      status: '',
      page: 1,
    }),
}))
