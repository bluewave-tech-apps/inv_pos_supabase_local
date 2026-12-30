/**
 * Company Operations Dashboard Filter & Layout Store (Zustand)
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/stores/dashboard-filter.store
 */

import { create } from 'zustand'
import type { DashboardTabKey } from '../realtime/useDashboardRealtime'

const VALID_TABS = new Set<DashboardTabKey>([
  'overview',
  'products',
  'inventory',
  'purchasing',
  'receiving',
  'pos',
  'shifts',
  'stock-count',
  'transfers',
  'notifications',
  'analytics',
])

export interface ParsedDashboardTarget {
  tab?: DashboardTabKey
  view?: string
  branchId?: string
  warehouseId?: string
}

export function parseDashboardTargetUrl(targetUrl: string): ParsedDashboardTarget | null {
  if (!targetUrl) return null
  try {
    const url = new URL(targetUrl, 'http://dashboard.local')
    const rawTab = url.searchParams.get('tab') as DashboardTabKey | null
    const rawView = url.searchParams.get('view') ?? undefined
    const rawBranch = url.searchParams.get('branch_id') ?? undefined
    const rawWarehouse = url.searchParams.get('warehouse_id') ?? undefined
    return {
      tab: rawTab && VALID_TABS.has(rawTab) ? rawTab : undefined,
      view: rawView,
      branchId: rawBranch && /^\d{1,19}$/.test(rawBranch) ? rawBranch : undefined,
      warehouseId: rawWarehouse && /^\d{1,19}$/.test(rawWarehouse) ? rawWarehouse : undefined,
    }
  } catch {
    return null
  }
}

export interface DashboardFilterState {
  activeTab: DashboardTabKey
  activeSubView: string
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

  setActiveTab: (tab: DashboardTabKey, subView?: string) => void
  setActiveSubView: (subView: string) => void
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
  navigateToTarget: (
    targetUrl: string,
    scope?: {
      is_unrestricted: boolean
      allowed_branch_ids: string[]
      allowed_warehouse_ids: string[]
    },
  ) => void
  hydrateFromSearchParams: (params: URLSearchParams) => void
  resetFilters: () => void
}

export const useDashboardFilterStore = create<DashboardFilterState>((set) => ({
  activeTab: 'overview',
  activeSubView: '',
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

  setActiveTab: (activeTab, subView) =>
    set({
      activeTab,
      activeSubView: subView ?? '',
      page: 1,
      status: '',
    }),
  setActiveSubView: (activeSubView) => set({ activeSubView, page: 1 }),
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
  navigateToTarget: (targetUrl, scope) => {
    const parsed = parseDashboardTargetUrl(targetUrl)
    if (!parsed) return
    set((state) => {
      const nextBranch =
        parsed.branchId &&
        (!scope || scope.is_unrestricted || scope.allowed_branch_ids.includes(parsed.branchId))
          ? parsed.branchId
          : state.branchId
      const nextWarehouse =
        parsed.warehouseId &&
        (!scope ||
          scope.is_unrestricted ||
          scope.allowed_warehouse_ids.includes(parsed.warehouseId))
          ? parsed.warehouseId
          : parsed.branchId
            ? ''
            : state.warehouseId
      return {
        activeTab: parsed.tab ?? state.activeTab,
        activeSubView: parsed.view ?? '',
        branchId: nextBranch,
        warehouseId: nextWarehouse,
        page: 1,
        status: '',
      }
    })
  },
  hydrateFromSearchParams: (params) => {
    const rawTab = params.get('tab') as DashboardTabKey | null
    const rawView = params.get('view') ?? ''
    const rawBranch = params.get('branch_id') ?? ''
    const rawWarehouse = params.get('warehouse_id') ?? ''
    set({
      activeTab: rawTab && VALID_TABS.has(rawTab) ? rawTab : 'overview',
      activeSubView: rawView,
      branchId: /^\d{1,19}$/.test(rawBranch) ? rawBranch : '',
      warehouseId: /^\d{1,19}$/.test(rawWarehouse) ? rawWarehouse : '',
      page: 1,
    })
  },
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
