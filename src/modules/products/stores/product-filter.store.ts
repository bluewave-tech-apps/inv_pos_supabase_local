import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ProductType, ProductStatus } from '../types/products.types'

export interface ProductFilterState {
  search: string
  categoryId?: string
  brandId?: string
  productType?: ProductType
  status?: ProductStatus
  hasVariants?: boolean
  page: number
  pageSize: number
  sortBy: 'name' | 'productCode' | 'createdAt' | 'status'
  sortOrder: 'asc' | 'desc'

  // Actions
  setSearch: (search: string) => void
  setCategoryId: (categoryId?: string) => void
  setBrandId: (brandId?: string) => void
  setProductType: (productType?: ProductType) => void
  setStatus: (status?: ProductStatus) => void
  setHasVariants: (hasVariants?: boolean) => void
  setPage: (page: number) => void
  setPageSize: (pageSize: number) => void
  setSorting: (sortBy: 'name' | 'productCode' | 'createdAt' | 'status', sortOrder: 'asc' | 'desc') => void
  resetFilters: () => void
}

const DEFAULT_FILTERS = {
  search: '',
  categoryId: undefined,
  brandId: undefined,
  productType: undefined,
  status: undefined,
  hasVariants: undefined,
  page: 1,
  pageSize: 20,
  sortBy: 'createdAt' as const,
  sortOrder: 'desc' as const,
}

export const useProductFilterStore = create<ProductFilterState>()(
  persist(
    (set) => ({
      ...DEFAULT_FILTERS,

      setSearch: (search) => set({ search, page: 1 }),
      setCategoryId: (categoryId) => set({ categoryId: categoryId || undefined, page: 1 }),
      setBrandId: (brandId) => set({ brandId: brandId || undefined, page: 1 }),
      setProductType: (productType) => set({ productType, page: 1 }),
      setStatus: (status) => set({ status, page: 1 }),
      setHasVariants: (hasVariants) => set({ hasVariants, page: 1 }),
      setPage: (page) => set({ page }),
      setPageSize: (pageSize) => set({ pageSize, page: 1 }),
      setSorting: (sortBy, sortOrder) => set({ sortBy, sortOrder }),
      resetFilters: () => set({ ...DEFAULT_FILTERS }),
    }),
    {
      name: 'product-catalog-filters',
      partialize: (state) => ({
        pageSize: state.pageSize,
        sortBy: state.sortBy,
        sortOrder: state.sortOrder,
      }),
    }
  )
)

