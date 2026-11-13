import React, { useMemo } from 'react'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  Pencil,
  PauseCircle,
  PlayCircle,
  Search,
  StopCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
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
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import type {
  SalesChannelListingDto,
  SalesChannelListingStatus,
} from '../../types/sales-channels.types'

interface ChannelListingsTableProps {
  items: SalesChannelListingDto[]
  total: number
  page: number
  totalPages: number
  isLoading: boolean
  search: string
  statusFilter: SalesChannelListingStatus | 'ALL'
  selectedIds: string[]
  onSearchChange: (val: string) => void
  onStatusFilterChange: (val: SalesChannelListingStatus | 'ALL') => void
  onPageChange: (page: number) => void
  onToggleSelect: (id: string) => void
  onToggleSelectAllVisible: (checked: boolean) => void
  onInspect: (listing: SalesChannelListingDto) => void
  onQuickTransition: (
    listing: SalesChannelListingDto,
    action: 'publish' | 'unpublish' | 'suspend'
  ) => void
}

function statusBadgeVariant(
  status: SalesChannelListingStatus
): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'PUBLISHED') return 'default'
  if (status === 'SUSPENDED') return 'destructive'
  if (status === 'UNPUBLISHED') return 'secondary'
  return 'outline'
}

export function ChannelListingsTable({
  items,
  total,
  page,
  totalPages,
  isLoading,
  search,
  statusFilter,
  selectedIds,
  onSearchChange,
  onStatusFilterChange,
  onPageChange,
  onToggleSelect,
  onToggleSelectAllVisible,
  onInspect,
  onQuickTransition,
}: ChannelListingsTableProps) {
  const allVisibleSelected =
    items.length > 0 && items.every((item) => selectedIds.includes(item.id))

  const columns = useMemo<ColumnDef<SalesChannelListingDto>[]>(
    () => [
      {
        id: 'select',
        header: () => (
          <input
            type="checkbox"
            aria-label="Select all visible listings"
            checked={allVisibleSelected}
            onChange={(e) => onToggleSelectAllVisible(e.target.checked)}
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label={`Select listing ${row.original.productCode ?? row.original.id}`}
            checked={selectedIds.includes(row.original.id)}
            onChange={() => onToggleSelect(row.original.id)}
          />
        ),
      },
      {
        accessorKey: 'productCode',
        header: 'Product / Variant',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-xs">
              <span className="font-mono mr-1.5">{row.original.productCode}</span>
              {row.original.displayName || row.original.productName}
            </div>
            {row.original.variantSku ? (
              <div className="text-[11px] text-muted-foreground font-mono">
                Variant: {row.original.variantSku} ({row.original.variantName})
              </div>
            ) : (
              <div className="text-[11px] text-muted-foreground">Product-level listing</div>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'externalSku',
        header: 'External Refs',
        cell: ({ row }) => (
          <div className="text-[11px] font-mono space-y-0.5">
            <div>SKU: {row.original.externalSku || '—'}</div>
            <div className="text-muted-foreground">
              ID: {row.original.externalProductId || '—'}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'productStatus',
        header: 'Central Status',
        cell: ({ row }) => (
          <Badge variant="outline" className="text-[10px]">
            {row.original.productStatus ?? 'UNKNOWN'}
          </Badge>
        ),
      },
      {
        accessorKey: 'listingStatus',
        header: 'Channel Status',
        cell: ({ row }) => (
          <Badge variant={statusBadgeVariant(row.original.listingStatus)}>
            {row.original.listingStatus}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => {
          const item = row.original
          return (
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => onInspect(item)}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              {item.listingStatus !== 'PUBLISHED' && (
                <PermissionGate permission="sales_channels.listings.publish">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-emerald-600"
                    title="Publish listing"
                    onClick={() => onQuickTransition(item, 'publish')}
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                  </Button>
                </PermissionGate>
              )}
              {item.listingStatus === 'PUBLISHED' && (
                <PermissionGate permission="sales_channels.listings.unpublish">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-amber-600"
                    title="Unpublish listing"
                    onClick={() => onQuickTransition(item, 'unpublish')}
                  >
                    <PauseCircle className="h-3.5 w-3.5" />
                  </Button>
                </PermissionGate>
              )}
              {item.listingStatus !== 'SUSPENDED' && (
                <PermissionGate permission="sales_channels.listings.unpublish">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-rose-600"
                    title="Suspend listing"
                    onClick={() => onQuickTransition(item, 'suspend')}
                  >
                    <StopCircle className="h-3.5 w-3.5" />
                  </Button>
                </PermissionGate>
              )}
            </div>
          )
        },
      },
    ],
    [
      allVisibleSelected,
      selectedIds,
      onInspect,
      onQuickTransition,
      onToggleSelect,
      onToggleSelectAllVisible,
    ]
  )

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter listings by SKU, product, display name..."
            className="pl-8 h-8 text-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) =>
              onStatusFilterChange(e.target.value as SalesChannelListingStatus | 'ALL')
            }
            className="h-8 rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-2.5 text-xs"
          >
            <option value="ALL">All Listing Statuses</option>
            <option value="DRAFT">DRAFT</option>
            <option value="PUBLISHED">PUBLISHED</option>
            <option value="UNPUBLISHED">UNPUBLISHED</option>
            <option value="SUSPENDED">SUSPENDED</option>
          </select>
        </div>
      </div>

      <div className="rounded-md border border-slate-200 dark:border-[#1e2638] overflow-x-auto">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id} className="text-xs">
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="text-center py-8 text-xs text-muted-foreground"
                >
                  Loading channel listings...
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="text-center py-8 text-xs text-muted-foreground"
                >
                  No product or variant listings match your filters.
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className="py-2.5 text-xs">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Total: {total} listings • Page {page} of {totalPages}
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}

