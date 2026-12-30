/**
 * Store List Table Component
 * Feature: 005-store-warehouse-assignment
 */

import React from 'react'
import { useTranslation } from 'react-i18next'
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
  onAssignWarehouse: (store: StoreSummaryDTO) => void
  onToggleStatus: (store: StoreSummaryDTO) => void
}

export const StoreListTable: React.FC<StoreListTableProps> = ({
  stores,
  isLoading = false,
  total = 0,
  branches = [],
  onViewDetails,
  onEditStore,
  onAssignWarehouse,
  onToggleStatus,
}) => {
  const { t } = useTranslation('stores')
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
  const canAssignWarehouse = hasPermission('organization.store.assign_warehouse')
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
            <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-zinc-400" />
            <Input
              placeholder={t('table.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-8 text-sm"
            />
          </div>

          {/* Branch Filter */}
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-700 dark:text-zinc-200"
          >
            <option value="">{t('table.allBranches')}</option>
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
            <option value="">{t('table.allTypes')}</option>
            <option value="RETAIL">{t('types.retail')}</option>
            <option value="ONLINE">{t('types.online')}</option>
            <option value="WHOLESALE">{t('types.wholesale')}</option>
          </select>

          {/* Active Status Filter */}
          <select
            value={isActive === undefined ? '' : isActive ? 'true' : 'false'}
            onChange={(e) =>
              setIsActive(e.target.value === '' ? undefined : e.target.value === 'true')
            }
            className="h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-700 dark:text-zinc-200"
          >
            <option value="">{t('table.allStatuses')}</option>
            <option value="true">{t('table.activeOnly')}</option>
            <option value="false">{t('table.inactiveOnly')}</option>
          </select>
        </div>

        {(search || branchId || storeType || isActive !== undefined) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={resetFilters}
            className="text-xs text-zinc-500 hover:text-zinc-800"
          >
            <RotateCcw className="h-3.5 w-3.5 me-1" />
            {t('table.resetFilters')}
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
                {t('table.colCode')} {sortBy === 'storeCode' && (sortOrder === 'asc' ? '↑' : '↓')}
              </TableHead>
              <TableHead
                className="cursor-pointer select-none font-semibold text-xs text-zinc-600 dark:text-zinc-400"
                onClick={() => handleSort('name')}
              >
                {t('table.colName')} {sortBy === 'name' && (sortOrder === 'asc' ? '↑' : '↓')}
              </TableHead>
              <TableHead
                className="cursor-pointer select-none font-semibold text-xs text-zinc-600 dark:text-zinc-400"
                onClick={() => handleSort('branch')}
              >
                {t('table.colBranch')} {sortBy === 'branch' && (sortOrder === 'asc' ? '↑' : '↓')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400">
                {t('table.colType')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400">
                {t('table.colWarehouses')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400">
                {t('table.colDefaultSalesWh')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-center">
                {t('table.colCapabilities')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-center">
                {t('table.colStatus')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-end pe-4">
                {t('table.colActions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-12 text-sm text-zinc-500">
                  {t('table.loading')}
                </TableCell>
              </TableRow>
            ) : stores.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-12 text-zinc-500">
                  <Store className="h-8 w-8 mx-auto text-zinc-300 dark:text-zinc-600 mb-2" />
                  <p className="text-sm font-medium">{t('table.emptyTitle')}</p>
                  <p className="text-xs text-zinc-400 mt-1">
                    {t('table.emptySubtitle')}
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
                          {t('table.branchDefault')}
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
                      {t(`types.${store.storeType.toLowerCase()}`, store.storeType)}
                    </span>
                  </TableCell>
                  <TableCell>
                    {canView ? (
                      <button
                        type="button"
                        onClick={() => onViewDetails(store)}
                        title={t('table.viewWarehousesTooltip', 'Open Store Warehouse Routing Matrix')}
                        className="inline-flex items-center gap-1 text-xs text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-purple-100 dark:hover:bg-purple-950/60 hover:text-purple-700 dark:hover:text-purple-300 px-2 py-0.5 rounded-full font-medium transition-colors cursor-pointer"
                      >
                        <Warehouse className="h-3 w-3 text-zinc-500" />
                        {t('table.assignedCount', { count: store.assignedWarehousesCount })}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full font-medium">
                        <Warehouse className="h-3 w-3 text-zinc-500" />
                        {t('table.assignedCount', { count: store.assignedWarehousesCount })}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-zinc-600 dark:text-zinc-400">
                    {store.defaultSalesWarehouseName ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        {store.defaultSalesWarehouseName}
                      </span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 text-[11px] italic">
                        {t('table.notConfigured')}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-center gap-1.5 text-zinc-400">
                      <span
                        title={store.allowPosSales ? t('table.posEnabled') : t('table.posDisabled')}
                        className={store.allowPosSales ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-300'}
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                      </span>
                      <span
                        title={store.allowOnlineOrders ? t('table.onlineEnabled') : t('table.onlineDisabled')}
                        className={store.allowOnlineOrders ? 'text-purple-600 dark:text-purple-400' : 'text-zinc-300'}
                      >
                        <Globe className="h-3.5 w-3.5" />
                      </span>
                      <span
                        title={store.allowReturns ? t('table.returnsAllowed') : t('table.returnsDisabled')}
                        className={store.allowReturns ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-300'}
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                      </span>
                      <span
                        title={store.allowNegativeStock ? t('table.negStockPermitted') : t('table.strictPositiveStock')}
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
                      {store.isActive ? t('status.active') : t('status.inactive')}
                    </span>
                  </TableCell>
                  <TableCell className="text-end pe-4">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-zinc-500 hover:text-purple-600 dark:hover:text-purple-400 disabled:opacity-40"
                        title={
                          canAssignWarehouse
                            ? t('table.assignWarehouseTooltip', 'Assign Warehouse to Store')
                            : t('table.requiresAssignWarehousePerm', 'Requires warehouse assignment permission')
                        }
                        disabled={!canAssignWarehouse}
                        onClick={() => onAssignWarehouse(store)}
                      >
                        <Warehouse className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-zinc-500 hover:text-blue-600 disabled:opacity-40"
                        title={
                          canView
                            ? t('table.viewTooltip')
                            : t('table.requiresViewPerm')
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
                            ? t('table.editTooltip')
                            : t('table.requiresEditPerm')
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
                            ? t('table.requiresStatusPerm')
                            : store.isActive
                            ? t('table.deactivateTooltip')
                            : t('table.reactivateTooltip')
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
            {t('table.showingSummary', { shown: stores.length, total })}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="h-7 px-2 text-xs"
            >
              {t('table.previous')}
            </Button>
            <span>
              {t('table.pageOf', { page, totalPages })}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              className="h-7 px-2 text-xs"
            >
              {t('table.next')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

