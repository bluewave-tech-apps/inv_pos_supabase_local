import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import { useState } from 'react'
import { ArrowUpDown, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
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
  pagination?: DashboardPaginationMeta | null
  onPageChange?: (page: number) => void
  emptyEn?: string
  emptyAr?: string
}

export function DashboardDataTable<TData extends object>({
  columns,
  data,
  isLoading = false,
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

  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-md border border-[#222d42] bg-[#0f141f] py-10 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
        <span>{isRtl ? 'جارٍ التحميل...' : 'Loading operational data...'}</span>
      </div>
    )
  }

  if (data.length === 0) {
    return <DashboardEmptyState labelEn={emptyEn} labelAr={emptyAr} />
  }

  return (
    <div className="space-y-3">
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
                        className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                      >
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                        <ArrowUpDown className="h-3 w-3 opacity-50" />
                      </button>
                    ) : (
                      flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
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
