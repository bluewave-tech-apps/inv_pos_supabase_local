import { create } from 'zustand';
import type {
  CustomerApprovalStatus,
  CustomerStatus,
  CustomerType,
} from '../types/customer.types';

interface CustomerFiltersState {
  search: string;
  customerType: CustomerType | 'ALL';
  status: CustomerStatus | 'ALL';
  approvalStatus: CustomerApprovalStatus | 'ALL';
  customerGroupId: string;
  tagId: string;
  isCreditHoldOnly: boolean;
  page: number;
  pageSize: number;
  activeDetailTab: string;
  setSearch: (search: string) => void;
  setCustomerType: (type: CustomerType | 'ALL') => void;
  setStatus: (status: CustomerStatus | 'ALL') => void;
  setApprovalStatus: (status: CustomerApprovalStatus | 'ALL') => void;
  setCustomerGroupId: (groupId: string) => void;
  setTagId: (tagId: string) => void;
  setIsCreditHoldOnly: (val: boolean) => void;
  setPage: (page: number) => void;
  setPageSize: (pageSize: number) => void;
  setActiveDetailTab: (tab: string) => void;
  resetFilters: () => void;
}

export const useCustomerUIStore = create<CustomerFiltersState>((set) => ({
  search: '',
  customerType: 'ALL',
  status: 'ALL',
  approvalStatus: 'ALL',
  customerGroupId: 'ALL',
  tagId: 'ALL',
  isCreditHoldOnly: false,
  page: 1,
  pageSize: 25,
  activeDetailTab: 'overview',
  setSearch: (search) => set({ search, page: 1 }),
  setCustomerType: (customerType) => set({ customerType, page: 1 }),
  setStatus: (status) => set({ status, page: 1 }),
  setApprovalStatus: (approvalStatus) => set({ approvalStatus, page: 1 }),
  setCustomerGroupId: (customerGroupId) => set({ customerGroupId, page: 1 }),
  setTagId: (tagId) => set({ tagId, page: 1 }),
  setIsCreditHoldOnly: (isCreditHoldOnly) => set({ isCreditHoldOnly, page: 1 }),
  setPage: (page) => set({ page }),
  setPageSize: (pageSize) => set({ pageSize, page: 1 }),
  setActiveDetailTab: (activeDetailTab) => set({ activeDetailTab }),
  resetFilters: () =>
    set({
      search: '',
      customerType: 'ALL',
      status: 'ALL',
      approvalStatus: 'ALL',
      customerGroupId: 'ALL',
      tagId: 'ALL',
      isCreditHoldOnly: false,
      page: 1,
    }),
}));
