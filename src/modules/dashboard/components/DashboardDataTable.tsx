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
      <div className="flex items-center justify-center gap-2 rounded-md border border-border bg-card py-10 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary-text" />
        <span>{isRtl ? 'جارٍ التحميل...' : 'Loading operational data...'}</span>
      </div>
    )
  }

  if (error && data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/5 py-8 text-center">
        <AlertCircle className="h-6 w-6 text-rose-400" />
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
            className="h-7 gap-1.5 text-xs"
          >
            <RefreshCw className="h-3 w-3" />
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
        <div className="flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin text-primary-text" />
          <span>{isRtl ? 'جارٍ التحديث...' : 'Refreshing...'}</span>
        </div>
      )}

      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const canSort = header.column.getCanSort()
                return (
                  <TableHead key={header.id}>
                    {header.isPlaceholder ? null : canSort ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <ArrowUpDown className="h-3 w-3 opacity-50" />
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
              onClick={onRowClick ? () => onRowClick(row.original) : undefined}
              className={
                onRowClick ? 'cursor-pointer transition-colors hover:bg-muted/50' : undefined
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
        <div className="flex items-center justify-between text-xs text-muted-foreground">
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
              className="h-7 px-2"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.total_pages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="h-7 px-2"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
