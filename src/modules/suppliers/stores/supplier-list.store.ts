/**
 * Supplier List Zustand Filter & Pagination Store
 * Feature: 009-supplier-management (US1: T016)
 * @module modules/suppliers/stores/supplier-list.store
 */

import { create } from 'zustand';
import type {
  SupplierStatus,
  SupplierType,
  PaymentMode,
  ComplianceStatus,
} from '../types/supplier.types';

export interface SupplierListState {
  search: string;
  status: SupplierStatus | 'ALL';
  categoryId: string | 'ALL';
  supplierType: SupplierType | 'ALL';
  paymentMode: PaymentMode | 'ALL';
  complianceStatus: ComplianceStatus | 'ALL';
  page: number;
  limit: number;
  sortBy: 'name' | 'code' | 'createdAt' | 'rating' | 'evaluationScore';
  sortOrder: 'asc' | 'desc';

  setSearch: (search: string) => void;
  setStatus: (status: SupplierStatus | 'ALL') => void;
  setCategoryId: (categoryId: string | 'ALL') => void;
  setSupplierType: (supplierType: SupplierType | 'ALL') => void;
  setPaymentMode: (paymentMode: PaymentMode | 'ALL') => void;
  setComplianceStatus: (complianceStatus: ComplianceStatus | 'ALL') => void;
  setPage: (page: number) => void;
  setLimit: (limit: number) => void;
  setSorting: (
    sortBy: 'name' | 'code' | 'createdAt' | 'rating' | 'evaluationScore',
    sortOrder: 'asc' | 'desc'
  ) => void;
  resetFilters: () => void;
}

const initialState = {
  search: '',
  status: 'ALL' as const,
  categoryId: 'ALL' as const,
  supplierType: 'ALL' as const,
  paymentMode: 'ALL' as const,
  complianceStatus: 'ALL' as const,
  page: 1,
  limit: 20,
  sortBy: 'name' as const,
  sortOrder: 'asc' as const,
};

export const useSupplierListStore = create<SupplierListState>((set) => ({
  ...initialState,

  setSearch: (search) => set({ search, page: 1 }),
  setStatus: (status) => set({ status, page: 1 }),
  setCategoryId: (categoryId) => set({ categoryId, page: 1 }),
  setSupplierType: (supplierType) => set({ supplierType, page: 1 }),
  setPaymentMode: (paymentMode) => set({ paymentMode, page: 1 }),
  setComplianceStatus: (complianceStatus) => set({ complianceStatus, page: 1 }),
  setPage: (page) => set({ page }),
  setLimit: (limit) => set({ limit, page: 1 }),
  setSorting: (sortBy, sortOrder) => set({ sortBy, sortOrder }),
  resetFilters: () => set(initialState),
}));

