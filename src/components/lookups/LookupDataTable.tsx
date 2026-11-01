import React, { useState, useMemo } from 'react'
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
  searchPlaceholder = 'Search records...',
  searchFields,
  onCreateNew,
  createButtonLabel = 'Create New',
  onEdit,
  onToggleActive,
  onDelete,
  renderRowActions,
  initialPageSize = 10,
  emptyMessage = 'No records found matching criteria',
}: LookupDataTableProps<T>) {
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
        setActionError(err?.message || 'Failed to update record status')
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
        setActionError(err?.message || 'Cannot delete referenced master data')
      }
    }
  }

  return (
    <div className="space-y-4">
      {/* Table Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-1 items-center gap-2 max-w-md">
          <div className="relative w-full">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              type="text"
              placeholder={searchPlaceholder}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="pl-8 text-xs bg-slate-50 dark:bg-[#161d2c] border-slate-200 dark:border-slate-700 h-9"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Segmented Filter */}
          <div className="flex rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-[#161d2c] text-xs">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all')
                setPage(1)
              }}
              className={cn(
                'px-2.5 py-1 rounded font-medium transition-colors',
                statusFilter === 'all'
                  ? 'bg-white dark:bg-[#20293a] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              )}
            >
              All ({data.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('active')
                setPage(1)
              }}
              className={cn(
                'px-2.5 py-1 rounded font-medium transition-colors',
                statusFilter === 'active'
                  ? 'bg-white dark:bg-[#20293a] text-emerald-600 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              )}
            >
              Active
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('inactive')
                setPage(1)
              }}
              className={cn(
                'px-2.5 py-1 rounded font-medium transition-colors',
                statusFilter === 'inactive'
                  ? 'bg-white dark:bg-[#20293a] text-slate-700 dark:text-slate-300 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              )}
            >
              Inactive
            </button>
          </div>

          {onCreateNew && (
            <Button
              size="sm"
              onClick={onCreateNew}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-medium text-xs gap-1.5 shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{createButtonLabel}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Error alert if foreign key conflict or server exception */}
      {actionError && (
        <div className="flex items-center gap-2 p-3 text-xs bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 rounded-md">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{actionError}</span>
          <button
            onClick={() => setActionError(null)}
            className="text-rose-500 hover:text-rose-700 text-xs font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Data Table */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-[#0f1420] shadow-xs">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#161d2c]/80 hover:bg-transparent">
              {columns.map((col, idx) => (
                <TableHead
                  key={idx}
                  className={cn(
                    'text-xs font-semibold text-slate-700 dark:text-slate-300 py-3',
                    col.sortable && 'cursor-pointer select-none hover:text-amber-600 dark:hover:text-amber-400',
                    col.className
                  )}
                  onClick={() => col.sortable && handleSort(col.accessorKey)}
                >
                  <div className="flex items-center gap-1.5">
                    <span>{col.header}</span>
                    {col.sortable && (
                      <span className="text-slate-400">
                        {sortKey === String(col.accessorKey) ? (
                          sortDirection === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-amber-500" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-amber-500" />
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
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-300 py-3 pr-4">
                  Actions
                </TableHead>
              )}
            </TableRow>
          </TableHeader>

          <TableBody>
            {isLoading ? (
              // Loading Skeleton Shimmer
              Array.from({ length: 5 }).map((_, rIdx) => (
                <TableRow key={rIdx} className="border-b border-slate-200/60 dark:border-slate-800/60">
                  {columns.map((_, cIdx) => (
                    <TableCell key={cIdx} className="py-3.5">
                      <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    </TableCell>
                  ))}
                  {(onEdit || onToggleActive || onDelete || renderRowActions) && (
                    <TableCell className="py-3.5 text-right pr-4">
                      <div className="h-4 w-12 ml-auto rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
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
                  <div className="flex flex-col items-center justify-center space-y-2 text-slate-400">
                    <Inbox className="h-8 w-8 stroke-1 text-slate-400" />
                    <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400">
                      {emptyMessage}
                    </p>
                    {onCreateNew && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={onCreateNew}
                        className="mt-2 text-xs border-dashed"
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        {createButtonLabel}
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
                    className="border-b border-slate-200/60 dark:border-slate-800/60 hover:bg-slate-50/80 dark:hover:bg-[#161d2c]/50 transition-colors"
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
                        <TableCell key={cIdx} className={cn('py-2.5 text-xs text-slate-800 dark:text-slate-200', col.className)}>
                          {cellContent}
                        </TableCell>
                      )
                    })}

                    {(onEdit || onToggleActive || onDelete || renderRowActions) && (
                      <TableCell className="py-2.5 text-right pr-4">
                        <div className="flex items-center justify-end gap-1">
                          {renderRowActions && renderRowActions(item)}
                          {onEdit && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onEdit(item)}
                              title="Edit Record"
                              className="h-7 w-7 text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {onToggleActive && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setToggleCandidate(item)}
                              title={isItemActive ? 'Deactivate Record' : 'Activate Record'}
                              className={cn(
                                'h-7 w-7',
                                isItemActive
                                  ? 'text-emerald-600 hover:text-rose-600 dark:text-emerald-400 dark:hover:text-rose-400'
                                  : 'text-slate-400 hover:text-emerald-600'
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
                              title="Delete Record"
                              className="h-7 w-7 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20"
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
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 bg-slate-50/70 dark:bg-[#121824] border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span>
                Showing {Math.min(totalItems, (page - 1) * pageSize + 1)} to{' '}
                {Math.min(totalItems, page * pageSize)} of {totalItems} records
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <div className="flex items-center gap-1.5">
                <span>Per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setPage(1)
                  }}
                  className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-1.5 py-0.5 text-xs text-slate-800 dark:text-slate-200"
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
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="px-2 font-mono text-xs text-slate-700 dark:text-slate-300">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 w-7"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal: Deactivate / Activate */}
      {toggleCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#121824] rounded-lg max-w-sm w-full p-4 border border-slate-200 dark:border-slate-800 space-y-3 shadow-xl">
            <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              {toggleCandidate.isActive ? 'Deactivate Record' : 'Activate Record'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {toggleCandidate.isActive
                ? 'Are you sure you want to deactivate this record? Inactive records cannot be selected in new transactions.'
                : 'Are you sure you want to activate this record? It will immediately become available for selection.'}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setToggleCandidate(null)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleConfirmToggle}
                className={cn(
                  'text-xs font-medium text-white',
                  toggleCandidate.isActive
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                )}
              >
                Confirm {toggleCandidate.isActive ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Delete */}
      {deleteCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#121824] rounded-lg max-w-sm w-full p-4 border border-slate-200 dark:border-slate-800 space-y-3 shadow-xl">
            <h3 className="font-semibold text-sm text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" />
              Delete Master Record
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Are you sure you want to delete this record? This action cannot be undone. If this record is referenced by transactions or operational models, PostgreSQL ON DELETE RESTRICT will prevent deletion.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteCandidate(null)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleConfirmDelete}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
              >
                Delete Record
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
