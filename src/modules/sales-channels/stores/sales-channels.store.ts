/**
 * Zustand Store for Sales Channels Workspace UI (T024)
 * Feature: 015-sales-channels-management
 */

import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import type { SalesChannelStatus } from '../types/sales-channels.types'

export type SalesChannelDetailTab =
  | 'overview'
  | 'settings'
  | 'listings'
  | 'pricing'
  | 'inventory'
  | 'fulfillment'
  | 'payments'
  | 'integrations'
  | 'orders'
  | 'audit'

export interface SalesChannelsWorkspaceState {
  // List filters
  searchQuery: string
  statusFilter: SalesChannelStatus | 'ALL'
  channelTypeFilter: string
  isInternalFilter: 'ALL' | 'INTERNAL' | 'EXTERNAL'
  page: number
  pageSize: number

  // Active workspace context
  activeChannelId: string | null
  activeDetailTab: SalesChannelDetailTab

  // Create/Edit wizard state
  wizardStep: number

  // Bulk listings selection state
  selectedListingIds: string[]
  selectedProductIds: string[]

  // Modals / Drawers
  isChannelTypeModalOpen: boolean
  isPendingApprovalsDrawerOpen: boolean

  // Actions
  setSearchQuery: (q: string) => void
  setStatusFilter: (status: SalesChannelStatus | 'ALL') => void
  setChannelTypeFilter: (code: string) => void
  setIsInternalFilter: (mode: 'ALL' | 'INTERNAL' | 'EXTERNAL') => void
  setPage: (page: number) => void
  resetFilters: () => void

  setActiveChannel: (channelId: string | null, tab?: SalesChannelDetailTab) => void
  setActiveDetailTab: (tab: SalesChannelDetailTab) => void
  setWizardStep: (step: number) => void

  toggleListingSelection: (listingId: string) => void
  setSelectedListingIds: (ids: string[]) => void
  clearListingSelection: () => void
  setSelectedProductIds: (ids: string[]) => void

  setChannelTypeModalOpen: (open: boolean) => void
  setPendingApprovalsDrawerOpen: (open: boolean) => void
}

const initialState = {
  searchQuery: '',
  statusFilter: 'ALL' as SalesChannelStatus | 'ALL',
  channelTypeFilter: 'ALL',
  isInternalFilter: 'ALL' as 'ALL' | 'INTERNAL' | 'EXTERNAL',
  page: 1,
  pageSize: 20,
  activeChannelId: null as string | null,
  activeDetailTab: 'overview' as SalesChannelDetailTab,
  wizardStep: 0,
  selectedListingIds: [] as string[],
  selectedProductIds: [] as string[],
  isChannelTypeModalOpen: false,
  isPendingApprovalsDrawerOpen: false,
}

export const useSalesChannelsStore = create<SalesChannelsWorkspaceState>()(
  devtools(
    (set) => ({
      ...initialState,

      setSearchQuery: (searchQuery) =>
        set({ searchQuery, page: 1 }, false, 'salesChannels/setSearchQuery'),

      setStatusFilter: (statusFilter) =>
        set({ statusFilter, page: 1 }, false, 'salesChannels/setStatusFilter'),

      setChannelTypeFilter: (channelTypeFilter) =>
        set(
          { channelTypeFilter, page: 1 },
          false,
          'salesChannels/setChannelTypeFilter'
        ),

      setIsInternalFilter: (isInternalFilter) =>
        set(
          { isInternalFilter, page: 1 },
          false,
          'salesChannels/setIsInternalFilter'
        ),

      setPage: (page) => set({ page }, false, 'salesChannels/setPage'),

      resetFilters: () =>
        set(
          {
            searchQuery: '',
            statusFilter: 'ALL',
            channelTypeFilter: 'ALL',
            isInternalFilter: 'ALL',
            page: 1,
          },
          false,
          'salesChannels/resetFilters'
        ),

      setActiveChannel: (activeChannelId, activeDetailTab = 'overview') =>
        set(
          {
            activeChannelId,
            activeDetailTab,
            selectedListingIds: [],
            selectedProductIds: [],
          },
          false,
          'salesChannels/setActiveChannel'
        ),

      setActiveDetailTab: (activeDetailTab) =>
        set({ activeDetailTab }, false, 'salesChannels/setActiveDetailTab'),

      setWizardStep: (wizardStep) =>
        set({ wizardStep }, false, 'salesChannels/setWizardStep'),

      toggleListingSelection: (listingId) =>
        set(
          (state) => ({
            selectedListingIds: state.selectedListingIds.includes(listingId)
              ? state.selectedListingIds.filter((id) => id !== listingId)
              : [...state.selectedListingIds, listingId],
          }),
          false,
          'salesChannels/toggleListingSelection'
        ),

      setSelectedListingIds: (selectedListingIds) =>
        set({ selectedListingIds }, false, 'salesChannels/setSelectedListingIds'),

      clearListingSelection: () =>
        set(
          { selectedListingIds: [], selectedProductIds: [] },
          false,
          'salesChannels/clearListingSelection'
        ),

      setSelectedProductIds: (selectedProductIds) =>
        set({ selectedProductIds }, false, 'salesChannels/setSelectedProductIds'),

      setChannelTypeModalOpen: (isChannelTypeModalOpen) =>
        set(
          { isChannelTypeModalOpen },
          false,
          'salesChannels/setChannelTypeModalOpen'
        ),

      setPendingApprovalsDrawerOpen: (isPendingApprovalsDrawerOpen) =>
        set(
          { isPendingApprovalsDrawerOpen },
          false,
          'salesChannels/setPendingApprovalsDrawerOpen'
        ),
    }),
    { name: 'sales-channels-workspace' }
  )
)

