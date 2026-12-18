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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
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
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
            <Input
              type="search"
              aria-label={resolvedSearchPlaceholder}
              placeholder={resolvedSearchPlaceholder}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="ps-9 rounded-full text-sm sm:text-xs bg-surface-subtle border-border"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Segmented Filter */}
          <div
            role="group"
            aria-label={t('common.actions.filter', 'Filter')}
            className="flex rounded-full border border-border p-0.5 bg-secondary/80 text-xs"
          >
            <button
              type="button"
              aria-pressed={statusFilter === 'all'}
              onClick={() => {
                setStatusFilter('all')
                setPage(1)
              }}
              className={cn(
                'min-h-7 px-3 py-1 rounded-full font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                statusFilter === 'all'
                  ? 'bg-card dark:bg-surface-elevated text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t('lookups.table.allCount', 'All ({{count}})', { count: data.length })}
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === 'active'}
              onClick={() => {
                setStatusFilter('active')
                setPage(1)
              }}
              className={cn(
                'min-h-7 px-3 py-1 rounded-full font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                statusFilter === 'active'
                  ? 'bg-card dark:bg-surface-elevated text-[var(--status-emerald-text)]'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t('lookups.table.active', 'Active')}
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === 'inactive'}
              onClick={() => {
                setStatusFilter('inactive')
                setPage(1)
              }}
              className={cn(
                'min-h-7 px-3 py-1 rounded-full font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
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
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{resolvedCreateLabel}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Error alert if foreign key conflict or server exception */}
      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 p-3 text-xs bg-[var(--status-rose-bg)] border border-[var(--status-rose-border)] text-[var(--status-rose-text)] rounded-[14px]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="min-h-7 px-2 rounded-md text-[var(--status-rose-text)] hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-xs font-semibold cursor-pointer"
          >
            {t('lookups.table.dismiss', 'Dismiss')}
          </button>
        </div>
      )}

      {/* Data Table */}
      <div className="rounded-[18px] border border-border overflow-hidden bg-card">
        <Table containerLabel={title ?? t('common.table.scrollableRegion', 'Data table')} aria-busy={isLoading || undefined}>
          <TableHeader>
            <TableRow className="border-b border-border bg-surface-subtle hover:bg-transparent">
              {columns.map((col, idx) => {
                const isSorted = sortKey === String(col.accessorKey)
                const ariaSortValue = col.sortable
                  ? isSorted
                    ? sortDirection === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                  : undefined
                return (
                  <TableHead
                    key={idx}
                    aria-sort={ariaSortValue}
                    className={cn(
                      'text-xs font-semibold text-muted-foreground py-2.5',
                      col.className
                    )}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.accessorKey)}
                        aria-label={t('common.table.sortColumn', 'Sort by {{column}}', { column: col.header })}
                        className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1 -ms-1 py-0.5 cursor-pointer"
                      >
                        <span>{col.header}</span>
                        <span className="text-muted-foreground" aria-hidden="true">
                          {isSorted ? (
                            sortDirection === 'asc' ? (
                              <ArrowUp className="h-3 w-3 text-primary-text" />
                            ) : (
                              <ArrowDown className="h-3 w-3 text-primary-text" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-50" />
                          )}
                        </span>
                      </button>
                    ) : (
                      <span>{col.header}</span>
                    )}
                  </TableHead>
                )
              })}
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
                      <div className="h-4 w-3/4 rounded-full bg-secondary animate-pulse motion-reduce:animate-none" />
                    </TableCell>
                  ))}
                  {(onEdit || onToggleActive || onDelete || renderRowActions) && (
                    <TableCell className="py-3.5 text-end pe-4">
                      <div className="h-4 w-12 ms-auto rounded-full bg-secondary animate-pulse motion-reduce:animate-none" />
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
                    <Inbox className="h-8 w-8 stroke-1 text-muted-foreground" aria-hidden="true" />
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
                        <Plus className="h-3 w-3 me-1" aria-hidden="true" />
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
                        <TableCell key={cIdx} className={cn('text-sm sm:text-xs text-foreground', col.className)}>
                          {cellContent}
                        </TableCell>
                      )
                    })}

                    {(onEdit || onToggleActive || onDelete || renderRowActions) && (
                      <TableCell className="text-end pe-4">
                        <div className="flex items-center justify-end gap-1">
                          {renderRowActions && renderRowActions(item)}
                          {onEdit && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onEdit(item)}
                              aria-label={t('lookups.table.editTooltip', 'Edit Record')}
                              title={t('lookups.table.editTooltip', 'Edit Record')}
                              className="h-8 w-8 min-h-8 min-w-8 text-muted-foreground hover:text-primary-text hover:bg-accent"
                            >
                              <Edit className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          )}
                          {onToggleActive && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setToggleCandidate(item)}
                              aria-label={
                                isItemActive
                                  ? t('lookups.table.deactivateTooltip', 'Deactivate Record')
                                  : t('lookups.table.activateTooltip', 'Activate Record')
                              }
                              title={
                                isItemActive
                                  ? t('lookups.table.deactivateTooltip', 'Deactivate Record')
                                  : t('lookups.table.activateTooltip', 'Activate Record')
                              }
                              className={cn(
                                'h-8 w-8 min-h-8 min-w-8',
                                isItemActive
                                  ? 'text-[var(--status-emerald-text)] hover:text-[var(--status-rose-text)] hover:bg-[var(--status-rose-bg)]'
                                  : 'text-muted-foreground hover:text-[var(--status-emerald-text)]'
                              )}
                            >
                              <Power className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          )}
                          {onDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteCandidate(item)}
                              aria-label={t('lookups.table.deleteTooltip', 'Delete Record')}
                              title={t('lookups.table.deleteTooltip', 'Delete Record')}
                              className="h-8 w-8 min-h-8 min-w-8 text-muted-foreground hover:text-[var(--status-rose-text)] hover:bg-[var(--status-rose-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
            <div className="flex flex-wrap items-center gap-2">
              <span>
                {t('lookups.table.showingRange', 'Showing {{from}} to {{to}} of {{total}} records', {
                  from: Math.min(totalItems, (page - 1) * pageSize + 1),
                  to: Math.min(totalItems, page * pageSize),
                  total: totalItems,
                })}
              </span>
              <span className="text-border-strong" aria-hidden="true">|</span>
              <div className="flex items-center gap-1.5">
                <label htmlFor="lookup-page-size">{t('lookups.table.perPage', 'Per page:')}</label>
                <select
                  id="lookup-page-size"
                  aria-label={t('common.table.perPage', 'Records per page')}
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setPage(1)
                  }}
                  className="h-7 rounded-[8px] border border-input bg-card px-2 py-0.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                aria-label={t('common.table.previousPage', 'Previous page')}
                className="h-8 w-8 min-h-8 min-w-8"
              >
                <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Button>
              <span className="px-2 font-mono text-xs text-foreground">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label={t('common.table.nextPage', 'Next page')}
                className="h-8 w-8 min-h-8 min-w-8"
              >
                <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Accessible Confirmation Modal: Deactivate / Activate */}
      <AlertDialog
        open={Boolean(toggleCandidate)}
        onOpenChange={(open) => {
          if (!open) setToggleCandidate(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {toggleCandidate?.isActive
                ? t('lookups.table.deactivateTitle', 'Deactivate Record')
                : t('lookups.table.activateTitle', 'Activate Record')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {toggleCandidate?.isActive
                ? t(
                    'lookups.table.deactivateDesc',
                    'Are you sure you want to deactivate this record? Inactive records cannot be selected in new transactions.'
                  )
                : t(
                    'lookups.table.activateDesc',
                    'Are you sure you want to activate this record? It will immediately become available for selection.'
                  )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t('lookups.table.cancel', 'Cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmToggle}
              className={
                toggleCandidate?.isActive
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : undefined
              }
            >
              {toggleCandidate?.isActive
                ? t('lookups.table.confirmDeactivate', 'Confirm Deactivate')
                : t('lookups.table.confirmActivate', 'Confirm Activate')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Accessible Confirmation Modal: Delete */}
      <AlertDialog
        open={Boolean(deleteCandidate)}
        onOpenChange={(open) => {
          if (!open) setDeleteCandidate(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[var(--status-rose-text)] flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <span>{t('lookups.table.deleteTitle', 'Delete Master Record')}</span>
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                'lookups.table.deleteDesc',
                'Are you sure you want to delete this record? This action cannot be undone. If this record is referenced by transactions or operational models, database referential integrity will prevent deletion.'
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t('lookups.table.cancel', 'Cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('lookups.table.deleteConfirm', 'Delete Record')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
