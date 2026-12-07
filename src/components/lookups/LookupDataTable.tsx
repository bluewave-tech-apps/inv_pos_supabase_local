import React, { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Plus,
  Edit,
  Power,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  AlertTriangle,
} from 'lucide-react'
import { LookupStatusBadge } from './LookupStatusBadge'
import { cn } from '@/lib/utils'

export interface ColumnDef<T> {
  header: string
  accessorKey?: keyof T | string
  cell?: (item: T) => React.ReactNode
  sortable?: boolean
  className?: string
}

export interface LookupDataTableProps<T> {
  title?: string
  description?: string
  columns: ColumnDef<T>[]
  data: T[]
  isLoading?: boolean
  searchPlaceholder?: string
  searchFields?: (keyof T | string)[]
  onCreateNew?: () => void
  createButtonLabel?: string
  onEdit?: (item: T) => void
  onToggleActive?: (item: T) => void
  onDelete?: (item: T) => void
  renderRowActions?: (item: T) => React.ReactNode
  initialPageSize?: number
  emptyMessage?: string
}

export function LookupDataTable<T extends Record<string, any>>({
  title,
  description,
  columns,
  data = [],
  isLoading = false,
  searchPlaceholder,
  searchFields,
  onCreateNew,
  createButtonLabel,
  onEdit,
  onToggleActive,
  onDelete,
  renderRowActions,
  initialPageSize = 10,
  emptyMessage,
}: LookupDataTableProps<T>) {
  const { t } = useTranslation()
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('lookups.table.searchPlaceholder', 'Search records...')
  const resolvedCreateLabel = createButtonLabel ?? t('lookups.table.createNew', 'Create New')
  const resolvedEmptyMessage = emptyMessage ?? t('lookups.table.emptyMessage', 'No records found matching criteria')
  const [inputValue, setInputValue] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(initialPageSize)
  const [deleteCandidate, setDeleteCandidate] = useState<T | null>(null)
  const [toggleCandidate, setToggleCandidate] = useState<T | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // Debounce search input by 250ms
  React.useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(inputValue)
      setPage(1)
    }, 250)
    return () => clearTimeout(handler)
  }, [inputValue])

  // Filtering
  const filteredData = useMemo(() => {
    let result = [...data]

    // Status filter
    if (statusFilter !== 'all') {
      const activeTarget = statusFilter === 'active'
      result = result.filter((item) => Boolean(item.isActive) === activeTarget)
    }

    // Search filter
    if (debouncedSearch.trim()) {
      const query = debouncedSearch.toLowerCase().trim()
      result = result.filter((item) => {
        if (searchFields && searchFields.length > 0) {
          return searchFields.some((field) => {
            const val = item[field as string]
            return val != null && String(val).toLowerCase().includes(query)
          })
        }
        // Default search across all string/number fields of item
        return Object.values(item).some(
          (val) => val != null && String(val).toLowerCase().includes(query)
        )
      })
    }

    // Sorting
    if (sortKey) {
      result.sort((a, b) => {
        const valA = a[sortKey]
        const valB = b[sortKey]
        if (valA == null && valB == null) return 0
        if (valA == null) return 1
        if (valB == null) return -1

        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortDirection === 'asc' ? valA - valB : valB - valA
        }

        const strA = String(valA).toLowerCase()
        const strB = String(valB).toLowerCase()
        return sortDirection === 'asc' ? strA.localeCompare(strB) : strB.localeCompare(strA)
      })
    }

    return result
  }, [data, statusFilter, debouncedSearch, searchFields, sortKey, sortDirection])

  // Pagination calculations
  const totalItems = filteredData.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredData.slice(start, start + pageSize)
  }, [filteredData, page, pageSize])

  const handleSort = (key?: keyof T | string) => {
    if (!key) return
    const keyStr = String(key)
    if (sortKey === keyStr) {
      if (sortDirection === 'asc') {
        setSortDirection('desc')
      } else {
        setSortKey(null)
      }
    } else {
      setSortKey(keyStr)
      setSortDirection('asc')
    }
    setPage(1)
  }

  const handleConfirmToggle = async () => {
    if (toggleCandidate && onToggleActive) {
      try {
        await Promise.resolve(onToggleActive(toggleCandidate))
        setToggleCandidate(null)
        setActionError(null)
      } catch (err: any) {
        setActionError(err?.message || t('lookups.table.errUpdateStatus', 'Failed to update record status'))
      }
    }
  }

  const handleConfirmDelete = async () => {
    if (deleteCandidate && onDelete) {
      try {
        await Promise.resolve(onDelete(deleteCandidate))
        setDeleteCandidate(null)
        setActionError(null)
      } catch (err: any) {
        setActionError(err?.message || t('lookups.table.errDeleteReferenced', 'Cannot delete referenced master data'))
      }
    }
  }

  return (
    <div className="space-y-4">
      {/* Table Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-card p-3.5 rounded-[18px] border border-border">
        <div className="flex flex-1 items-center gap-2 max-w-md">
          <div className="relative w-full">
            <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder={resolvedSearchPlaceholder}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="ps-9 rounded-full text-xs bg-surface-subtle border-border h-9"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Segmented Filter */}
          <div className="flex rounded-full border border-border p-0.5 bg-secondary/80 text-xs">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all')
                setPage(1)
              }}
              className={cn(
                'px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer',
                statusFilter === 'all'
                  ? 'bg-card dark:bg-surface-elevated text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t('lookups.table.allCount', 'All ({{count}})', { count: data.length })}
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('active')
                setPage(1)
              }}
              className={cn(
                'px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer',
                statusFilter === 'active'
                  ? 'bg-card dark:bg-surface-elevated text-[var(--status-emerald-text)]'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t('lookups.table.active', 'Active')}
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('inactive')
                setPage(1)
              }}
              className={cn(
                'px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer',
                statusFilter === 'inactive'
                  ? 'bg-card dark:bg-surface-elevated text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t('lookups.table.inactive', 'Inactive')}
            </button>
          </div>

          {onCreateNew && (
            <Button
              size="sm"
              onClick={onCreateNew}
              className="text-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{resolvedCreateLabel}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Error alert if foreign key conflict or server exception */}
      {actionError && (
        <div className="flex items-center gap-2 p-3 text-xs bg-[var(--status-rose-bg)] border border-[var(--status-rose-border)] text-[var(--status-rose-text)] rounded-[14px]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{actionError}</span>
          <button
            onClick={() => setActionError(null)}
            className="text-[var(--status-rose-text)] hover:opacity-80 text-xs font-semibold cursor-pointer"
          >
            {t('lookups.table.dismiss', 'Dismiss')}
          </button>
        </div>
      )}

      {/* Data Table */}
      <div className="rounded-[18px] border border-border overflow-hidden bg-card">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-border bg-surface-subtle hover:bg-transparent">
              {columns.map((col, idx) => (
                <TableHead
                  key={idx}
                  className={cn(
                    'text-xs font-semibold text-muted-foreground py-3',
                    col.sortable && 'cursor-pointer select-none hover:text-primary-text',
                    col.className
                  )}
                  onClick={() => col.sortable && handleSort(col.accessorKey)}
                >
                  <div className="flex items-center gap-1.5">
                    <span>{col.header}</span>
                    {col.sortable && (
                      <span className="text-muted-foreground">
                        {sortKey === String(col.accessorKey) ? (
                          sortDirection === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-primary-text" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-primary-text" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-40 hover:opacity-100" />
                        )}
                      </span>
                    )}
                  </div>
                </TableHead>
              ))}
              {(onEdit || onToggleActive || onDelete || renderRowActions) && (
                <TableHead className="w-28 text-end text-xs font-semibold text-muted-foreground py-3 pe-4">
                  {t('lookups.table.actions', 'Actions')}
                </TableHead>
              )}
            </TableRow>
          </TableHeader>

          <TableBody>
            {isLoading ? (
              // Loading Skeleton Shimmer
              Array.from({ length: 5 }).map((_, rIdx) => (
                <TableRow key={rIdx} className="border-b border-border/70">
                  {columns.map((_, cIdx) => (
                    <TableCell key={cIdx} className="py-3.5">
                      <div className="h-4 w-3/4 rounded-full bg-secondary animate-pulse" />
                    </TableCell>
                  ))}
                  {(onEdit || onToggleActive || onDelete || renderRowActions) && (
                    <TableCell className="py-3.5 text-end pe-4">
                      <div className="h-4 w-12 ms-auto rounded-full bg-secondary animate-pulse" />
                    </TableCell>
                  )}
                </TableRow>
              ))
            ) : paginatedData.length === 0 ? (
              // Empty State
              <TableRow>
                <TableCell
                  colSpan={columns.length + (onEdit || onToggleActive || onDelete || renderRowActions ? 1 : 0)}
                  className="py-12 text-center"
                >
                  <div className="flex flex-col items-center justify-center space-y-2 text-muted-foreground">
                    <Inbox className="h-8 w-8 stroke-1 text-muted-foreground" />
                    <p className="text-xs sm:text-sm font-medium text-muted-foreground">
                      {resolvedEmptyMessage}
                    </p>
                    {onCreateNew && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={onCreateNew}
                        className="mt-2 text-xs"
                      >
                        <Plus className="h-3 w-3 me-1" />
                        {resolvedCreateLabel}
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              // Rows
              paginatedData.map((item, rIdx) => {
                const itemId = item.id != null ? String(item.id) : String(rIdx)
                const isItemActive = item.isActive !== undefined ? Boolean(item.isActive) : true

                return (
                  <TableRow
                    key={itemId}
                    className="border-b border-border/70 hover:bg-muted/60 transition-colors"
                  >
                    {columns.map((col, cIdx) => {
                      let cellContent: React.ReactNode = null
                      if (col.cell) {
                        cellContent = col.cell(item)
                      } else if (col.accessorKey) {
                        const val = item[col.accessorKey as string]
                        if (typeof val === 'boolean') {
                          cellContent = <LookupStatusBadge isActive={val} />
                        } else {
                          cellContent = val != null ? String(val) : '—'
                        }
                      }

                      return (
                        <TableCell key={cIdx} className={cn('py-2.5 text-xs text-foreground', col.className)}>
                          {cellContent}
                        </TableCell>
                      )
                    })}

                    {(onEdit || onToggleActive || onDelete || renderRowActions) && (
                      <TableCell className="py-2.5 text-end pe-4">
                        <div className="flex items-center justify-end gap-1">
                          {renderRowActions && renderRowActions(item)}
                          {onEdit && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onEdit(item)}
                              title={t('lookups.table.editTooltip', 'Edit Record')}
                              className="h-7 w-7 text-muted-foreground hover:text-primary-text hover:bg-accent"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {onToggleActive && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setToggleCandidate(item)}
                              title={
                                isItemActive
                                  ? t('lookups.table.deactivateTooltip', 'Deactivate Record')
                                  : t('lookups.table.activateTooltip', 'Activate Record')
                              }
                              className={cn(
                                'h-7 w-7',
                                isItemActive
                                  ? 'text-[var(--status-emerald-text)] hover:text-[var(--status-rose-text)] hover:bg-[var(--status-rose-bg)]'
                                  : 'text-muted-foreground hover:text-[var(--status-emerald-text)]'
                              )}
                            >
                              <Power className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {onDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteCandidate(item)}
                              title={t('lookups.table.deleteTooltip', 'Delete Record')}
                              className="h-7 w-7 text-muted-foreground hover:text-[var(--status-rose-text)] hover:bg-[var(--status-rose-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>

        {/* Pagination Footer */}
        {totalItems > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 bg-surface-subtle border-t border-border text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span>
                {t('lookups.table.showingRange', 'Showing {{from}} to {{to}} of {{total}} records', {
                  from: Math.min(totalItems, (page - 1) * pageSize + 1),
                  to: Math.min(totalItems, page * pageSize),
                  total: totalItems,
                })}
              </span>
              <span className="text-border-strong">|</span>
              <div className="flex items-center gap-1.5">
                <span>{t('lookups.table.perPage', 'Per page:')}</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setPage(1)
                  }}
                  className="rounded-[8px] border border-input bg-card px-2 py-0.5 text-xs text-foreground"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1 self-end sm:self-auto">
              <Button
                variant="outline"
                size="icon"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 w-7"
              >
                <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              </Button>
              <span className="px-2 font-mono text-xs text-foreground">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 w-7"
              >
                <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal: Deactivate / Activate */}
      {toggleCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-md p-4">
          <div className="bg-popover rounded-[18px] max-w-sm w-full p-5 border border-border space-y-3">
            <h3 className="apple-display font-semibold text-sm text-popover-foreground">
              {toggleCandidate.isActive
                ? t('lookups.table.deactivateTitle', 'Deactivate Record')
                : t('lookups.table.activateTitle', 'Activate Record')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {toggleCandidate.isActive
                ? t(
                    'lookups.table.deactivateDesc',
                    'Are you sure you want to deactivate this record? Inactive records cannot be selected in new transactions.'
                  )
                : t(
                    'lookups.table.activateDesc',
                    'Are you sure you want to activate this record? It will immediately become available for selection.'
                  )}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setToggleCandidate(null)}
                className="text-xs"
              >
                {t('lookups.table.cancel', 'Cancel')}
              </Button>
              <Button
                size="sm"
                variant={toggleCandidate.isActive ? 'destructive' : 'default'}
                onClick={handleConfirmToggle}
                className="text-xs"
              >
                {toggleCandidate.isActive
                  ? t('lookups.table.confirmDeactivate', 'Confirm Deactivate')
                  : t('lookups.table.confirmActivate', 'Confirm Activate')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Delete */}
      {deleteCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-md p-4">
          <div className="bg-popover rounded-[18px] max-w-sm w-full p-5 border border-border space-y-3">
            <h3 className="apple-display font-semibold text-sm text-[var(--status-rose-text)] flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" />
              {t('lookups.table.deleteTitle', 'Delete Master Record')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {t(
                'lookups.table.deleteDesc',
                'Are you sure you want to delete this record? This action cannot be undone. If this record is referenced by transactions or operational models, database referential integrity will prevent deletion.'
              )}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteCandidate(null)}
                className="text-xs"
              >
                {t('lookups.table.cancel', 'Cancel')}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={handleConfirmDelete}
                className="text-xs"
              >
                {t('lookups.table.deleteConfirm', 'Delete Record')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
