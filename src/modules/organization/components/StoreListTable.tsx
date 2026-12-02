/**
 * Store List Table Component
 * Feature: 005-store-warehouse-assignment
 */

import React from 'react'
import {
  Store,
  Warehouse,
  Search,
  Filter,
  Eye,
  Edit2,
  Power,
  RotateCcw,
  CheckCircle2,
  XCircle,
  ShoppingCart,
  Globe,
  Undo2,
  AlertTriangle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useStoreFilterStore } from '../stores/store-filter.store'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import type { StoreSummaryDTO, StoreType } from '../types/store.types'

export interface StoreListTableProps {
  stores: StoreSummaryDTO[]
  isLoading?: boolean
  total?: number
  branches?: Array<{ id: string; branchCode: string; name: string }>
  onViewDetails: (store: StoreSummaryDTO) => void
  onEditStore: (store: StoreSummaryDTO) => void
  onToggleStatus: (store: StoreSummaryDTO) => void
}

export const StoreListTable: React.FC<StoreListTableProps> = ({
  stores,
  isLoading = false,
  total = 0,
  branches = [],
  onViewDetails,
  onEditStore,
  onToggleStatus,
}) => {
  const {
    search,
    branchId,
    storeType,
    isActive,
    page,
    pageSize,
    sortBy,
    sortOrder,
    setSearch,
    setBranchId,
    setStoreType,
    setIsActive,
    setPage,
    setSorting,
    resetFilters,
  } = useStoreFilterStore()

  const { hasPermission } = useAuthorization()
  const canView =
    hasPermission('organization.store.view_details') ||
    hasPermission('organization.store.view')
  const canEdit = hasPermission('organization.store.update')
  const canActivate = hasPermission('organization.store.activate')
  const canDeactivate = hasPermission('organization.store.deactivate')

  const totalPages = Math.ceil(total / pageSize) || 1

  const handleSort = (field: 'storeCode' | 'name' | 'createdAt' | 'branch') => {
    if (sortBy === field) {
      setSorting(field, sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSorting(field, 'asc')
    }
  }

  const getTypeBadgeClass = (type: StoreType) => {
    switch (type) {
      case 'RETAIL':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800'
      case 'ONLINE':
        return 'bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 border-purple-200 dark:border-purple-800'
      case 'WHOLESALE':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-800'
      default:
        return 'bg-zinc-50 text-zinc-700 border-zinc-200'
    }
  }

  return (
    <div className="space-y-4">
      {/* Search & Filter Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between bg-white dark:bg-zinc-900 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
            <Input
              placeholder="Search store code or name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 text-sm"
            />
          </div>

          {/* Branch Filter */}
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-700 dark:text-zinc-200"
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.branchCode} - {b.name}
              </option>
            ))}
          </select>

          {/* Store Type Filter */}
          <select
            value={storeType}
            onChange={(e) => setStoreType(e.target.value as StoreType | '')}
            className="h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-700 dark:text-zinc-200"
          >
            <option value="">All Types</option>
            <option value="RETAIL">Retail</option>
            <option value="ONLINE">Online</option>
            <option value="WHOLESALE">Wholesale</option>
          </select>

          {/* Active Status Filter */}
          <select
            value={isActive === undefined ? '' : isActive ? 'true' : 'false'}
            onChange={(e) =>
              setIsActive(e.target.value === '' ? undefined : e.target.value === 'true')
            }
            className="h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-700 dark:text-zinc-200"
          >
            <option value="">All Statuses</option>
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
          </select>
        </div>

        {(search || branchId || storeType || isActive !== undefined) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={resetFilters}
            className="text-xs text-zinc-500 hover:text-zinc-800"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" />
            Reset Filters
          </Button>
        )}
      </div>

      {/* Stores Table */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-sm">
        <Table>
          <TableHeader>
            <TableRow className="bg-zinc-50 dark:bg-zinc-800/50">
              <TableHead
                className="cursor-pointer select-none font-semibold text-xs text-zinc-600 dark:text-zinc-400"
                onClick={() => handleSort('storeCode')}
              >
                Store Code {sortBy === 'storeCode' && (sortOrder === 'asc' ? '↑' : '↓')}
              </TableHead>
              <TableHead
                className="cursor-pointer select-none font-semibold text-xs text-zinc-600 dark:text-zinc-400"
                onClick={() => handleSort('name')}
              >
                Store Name {sortBy === 'name' && (sortOrder === 'asc' ? '↑' : '↓')}
              </TableHead>
              <TableHead
                className="cursor-pointer select-none font-semibold text-xs text-zinc-600 dark:text-zinc-400"
                onClick={() => handleSort('branch')}
              >
                Branch {sortBy === 'branch' && (sortOrder === 'asc' ? '↑' : '↓')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400">
                Type
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400">
                Warehouses
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400">
                Default Sales WH
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-center">
                Capabilities
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-center">
                Status
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-right pr-4">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-12 text-sm text-zinc-500">
                  Loading stores...
                </TableCell>
              </TableRow>
            ) : stores.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-12 text-zinc-500">
                  <Store className="h-8 w-8 mx-auto text-zinc-300 dark:text-zinc-600 mb-2" />
                  <p className="text-sm font-medium">No stores found</p>
                  <p className="text-xs text-zinc-400 mt-1">
                    Try adjusting your filters or create a new store.
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              stores.map((store) => (
                <TableRow key={store.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/40">
                  <TableCell className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {store.storeCode}
                  </TableCell>
                  <TableCell className="font-medium text-sm text-zinc-900 dark:text-zinc-100">
                    <div className="flex items-center gap-1.5">
                      <span>{store.name}</span>
                      {store.isDefault && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          Branch Default
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-zinc-600 dark:text-zinc-300">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                      {store.branchCode}
                    </span>{' '}
                    - {store.branchName}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${getTypeBadgeClass(
                        store.storeType
                      )}`}
                    >
                      {store.storeType}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full font-medium">
                      <Warehouse className="h-3 w-3 text-zinc-500" />
                      {store.assignedWarehousesCount} assigned
                    </span>
                  </TableCell>
                  <TableCell className="text-xs text-zinc-600 dark:text-zinc-400">
                    {store.defaultSalesWarehouseName ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        {store.defaultSalesWarehouseName}
                      </span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 text-[11px] italic">
                        Not configured
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-center gap-1.5 text-zinc-400">
                      <span
                        title={store.allowPosSales ? 'POS Sales Enabled' : 'POS Sales Disabled'}
                        className={store.allowPosSales ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-300'}
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                      </span>
                      <span
                        title={store.allowOnlineOrders ? 'Online Orders Enabled' : 'Online Orders Disabled'}
                        className={store.allowOnlineOrders ? 'text-purple-600 dark:text-purple-400' : 'text-zinc-300'}
                      >
                        <Globe className="h-3.5 w-3.5" />
                      </span>
                      <span
                        title={store.allowReturns ? 'Customer Returns Allowed' : 'Returns Disabled'}
                        className={store.allowReturns ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-300'}
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                      </span>
                      <span
                        title={store.allowNegativeStock ? 'Negative Stock Permitted' : 'Strict Positive Stock'}
                        className={store.allowNegativeStock ? 'text-red-500' : 'text-zinc-300'}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-center">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        store.isActive
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                    >
                      {store.isActive ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                      {store.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </TableCell>
                  <TableCell className="text-right pr-4">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-zinc-500 hover:text-blue-600 disabled:opacity-40"
                        title={
                          canView
                            ? 'View Store Details & Warehouses'
                            : 'Requires view permission'
                        }
                        disabled={!canView}
                        onClick={() => onViewDetails(store)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-zinc-500 hover:text-primary-text disabled:opacity-40"
                        title={
                          canEdit
                            ? 'Edit Store'
                            : 'Requires update permission'
                        }
                        disabled={!canEdit}
                        onClick={() => onEditStore(store)}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={!(store.isActive ? canDeactivate : canActivate)}
                        className={`h-7 w-7 p-0 disabled:opacity-40 ${
                          store.isActive
                            ? 'text-zinc-500 hover:text-red-600'
                            : 'text-zinc-500 hover:text-emerald-600'
                        }`}
                        title={
                          !(store.isActive ? canDeactivate : canActivate)
                            ? 'Requires status management permission'
                            : store.isActive
                            ? 'Deactivate Store'
                            : 'Reactivate Store'
                        }
                        onClick={() => onToggleStatus(store)}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
          <div>
            Showing <span className="font-medium">{stores.length}</span> of{' '}
            <span className="font-medium">{total}</span> stores
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="h-7 px-2 text-xs"
            >
              Previous
            </Button>
            <span>
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              className="h-7 px-2 text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

