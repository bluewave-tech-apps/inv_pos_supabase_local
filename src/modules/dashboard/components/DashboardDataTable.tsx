import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from '@tanstack/react-table'
import {
  AlertCircle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useLanguage } from '@/lib/i18n/useLanguage'
import type { DashboardPaginationMeta } from '../types/dashboard.types'
import { DashboardEmptyState } from './DashboardEmptyOrDenied'

interface DashboardDataTableProps<TData extends object> {
  columns: ColumnDef<TData, unknown>[]
  data: TData[]
  isLoading?: boolean
  isFetching?: boolean
  error?: Error | null
  onRetry?: () => void
  onRowClick?: (row: TData) => void
  pagination?: DashboardPaginationMeta | null
  onPageChange?: (page: number) => void
  emptyEn?: string
  emptyAr?: string
}

export function DashboardDataTable<TData extends object>({
  columns,
  data,
  isLoading = false,
  isFetching = false,
  error = null,
  onRetry,
  onRowClick,
  pagination,
  onPageChange,
  emptyEn,
  emptyAr,
}: DashboardDataTableProps<TData>) {
  const { isRtl } = useLanguage()
  const [sorting, setSorting] = useState<SortingState>([])

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  if (isLoading && data.length === 0) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-center gap-2 rounded-md border border-border bg-card py-10 text-xs text-muted-foreground"
      >
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />
        <span>{isRtl ? 'جارٍ التحميل...' : 'Loading operational data...'}</span>
      </div>
    )
  }

  if (error && data.length === 0) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center gap-2.5 rounded-lg border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] py-8 text-center"
      >
        <AlertCircle className="h-6 w-6 text-[var(--status-rose-text)]" aria-hidden="true" />
        <p className="max-w-md text-xs text-foreground">
          {error.message ||
            (isRtl ? 'تعذر تحميل البيانات التشغيلية.' : 'Failed to load operational data.')}
        </p>
        {onRetry && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRetry}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            {isRtl ? 'إعادة المحاولة' : 'Retry'}
          </Button>
        )}
      </div>
    )
  }

  if (data.length === 0) {
    return <DashboardEmptyState labelEn={emptyEn} labelAr={emptyAr} />
  }

  return (
    <div className="space-y-3">
      {isFetching && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground"
        >
          <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />
          <span>{isRtl ? 'جارٍ التحديث...' : 'Refreshing...'}</span>
        </div>
      )}

      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const canSort = header.column.getCanSort()
                const sortedState = header.column.getIsSorted()
                const ariaSort = canSort
                  ? sortedState === 'asc'
                    ? 'ascending'
                    : sortedState === 'desc'
                      ? 'descending'
                      : 'none'
                  : undefined
                return (
                  <TableHead key={header.id} aria-sort={ariaSort}>
                    {header.isPlaceholder ? null : canSort ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1 -ms-1"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow
              key={row.id}
              tabIndex={onRowClick ? 0 : undefined}
              onClick={onRowClick ? () => onRowClick(row.original) : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onRowClick(row.original)
                      }
                    }
                  : undefined
              }
              className={
                onRowClick
                  ? 'cursor-pointer transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
                  : undefined
              }
            >
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} className="px-3 py-2">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {pagination && pagination.total_pages > 1 && onPageChange && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {isRtl
              ? `صفحة ${pagination.page} من ${pagination.total_pages} (${pagination.total_items} سجل)`
              : `Page ${pagination.page} of ${pagination.total_pages} (${pagination.total_items} records)`}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              aria-label={isRtl ? 'الصفحة السابقة' : 'Previous page'}
              className="h-8 w-8 p-0"
            >
              <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.total_pages}
              onClick={() => onPageChange(pagination.page + 1)}
              aria-label={isRtl ? 'الصفحة التالية' : 'Next page'}
              className="h-8 w-8 p-0"
            >
              <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
