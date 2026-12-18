/**
 * Inventory Items Master Table Component with TanStack Table
 * Feature: 006-inventory-items-tracking
 */

import React, { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import {
  Package,
  Warehouse,
  Layers,
  Barcode,
  CalendarClock,
  ExternalLink,
  Archive,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import type { InventoryItemSummaryDto } from '../types/inventory-items.types'

interface InventoryItemsTableProps {
  items: InventoryItemSummaryDto[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  isLoading?: boolean
  onPageChange: (page: number) => void
  onArchiveRequest?: (item: InventoryItemSummaryDto) => void
}

export function InventoryItemsTable({
  items,
  total,
  page,
  pageSize,
  totalPages,
  isLoading,
  onPageChange,
  onArchiveRequest,
}: InventoryItemsTableProps) {
  const columns = useMemo<ColumnDef<InventoryItemSummaryDto>[]>(
    () => [
      {
        accessorKey: 'inventoryCode',
        header: 'Inventory Code',
        cell: ({ row }) => (
          <Link
            to="/inventory/$itemId"
            params={{ itemId: row.original.id }}
            className="font-mono text-xs font-bold text-[var(--status-amber-text)] hover:underline flex items-center gap-1.5"
          >
            {row.original.inventoryCode}
            <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
          </Link>
        ),
      },
      {
        accessorKey: 'variantName',
        header: 'Product Variant & SKU',
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span className="font-medium text-foreground text-xs flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              {row.original.variantName}
            </span>
            <span className="text-[11px] text-muted-foreground font-mono">
              SKU: {row.original.sku} &bull; {row.original.productName}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'stockUomCode',
        header: 'Stock UOM',
        cell: ({ row }) => (
          <AirtableBadge variant="slate" dot={false}>
            {row.original.stockUomCode} ({row.original.stockUomName})
          </AirtableBadge>
        ),
      },
      {
        id: 'tracking',
        header: 'Tracking Modalities',
        cell: ({ row }) => {
          const item = row.original
          return (
            <div className="flex flex-wrap items-center gap-1">
              <AirtableBadge
                variant={item.issueStrategy === 'FEFO' ? 'amber' : 'blue'}
                dot={false}
              >
                {item.issueStrategy}
              </AirtableBadge>
              {item.isBatchTracked && (
                <span className="inline-flex items-center gap-1 rounded bg-[var(--status-purple-bg)] border border-[var(--status-purple-border)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--status-purple-text)]">
                  <Layers className="h-2.5 w-2.5" aria-hidden="true" /> Batch
                </span>
              )}
              {item.isSerialTracked && (
                <span className="inline-flex items-center gap-1 rounded bg-[var(--status-teal-bg)] border border-[var(--status-teal-border)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--status-teal-text)]">
                  <Barcode className="h-2.5 w-2.5" aria-hidden="true" /> Serial
                </span>
              )}
              {item.isExpiryTracked && (
                <span className="inline-flex items-center gap-1 rounded bg-[var(--status-amber-bg)] border border-[var(--status-amber-border)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--status-amber-text)]">
                  <CalendarClock className="h-2.5 w-2.5" aria-hidden="true" /> Expiry
                </span>
              )}
            </div>
          )
        },
      },
      {
        accessorKey: 'warehouseAssignmentCount',
        header: 'Warehouses',
        cell: ({ row }) => (
          <div className="flex flex-col text-xs">
            <span className="inline-flex items-center gap-1 font-mono text-foreground">
              <Warehouse className="h-3 w-3 text-[var(--status-emerald-text)]" aria-hidden="true" />
              {row.original.warehouseAssignmentCount} Assigned
            </span>
            {row.original.defaultWarehouseName ? (
              <span className="text-[10px] text-[var(--status-emerald-text)] truncate max-w-[150px]">
                Default: {row.original.defaultWarehouseName}
              </span>
            ) : (
              <span className="text-[10px] text-muted-foreground">No default set</span>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const status = row.original.status
          const variant =
            status === 'ACTIVE' ? 'emerald' : status === 'INACTIVE' ? 'amber' : 'rose'
          return (
            <AirtableBadge variant={variant} dot={true}>
              {status}
            </AirtableBadge>
          )
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Link
              to="/inventory/$itemId"
              params={{ itemId: row.original.id }}
              className="rounded border border-border bg-secondary px-2.5 py-1 text-xs text-foreground hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Manage
            </Link>
            {onArchiveRequest && row.original.status !== 'ARCHIVED' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onArchiveRequest(row.original)}
                aria-label={`Archive ${row.original.inventoryCode}`}
                className="h-7 w-7 p-0 text-xs text-[var(--status-rose-text)] hover:bg-[var(--status-rose-bg)]"
                title="Archive Item"
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [onArchiveRequest]
  )

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <div className="space-y-3">
      <div className="rounded-md border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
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
                <TableCell colSpan={columns.length} className="text-center py-10 text-xs text-muted-foreground">
                  Loading inventory items master catalog...
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-center py-10 text-xs text-muted-foreground">
                  No inventory items found matching current filters. Click &ldquo;New Inventory Item&rdquo; to onboard a stockable product variant.
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className="hover:bg-secondary/80">
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground px-1">
        <div>
          Showing <span className="font-mono text-foreground">{items.length}</span> of{' '}
          <span className="font-mono text-foreground">{total}</span> tracked inventory items (Page{' '}
          <span className="font-mono text-foreground">{page}</span> of{' '}
          <span className="font-mono text-foreground">{totalPages}</span>)
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
            className="h-8 px-2.5 text-xs border-border bg-secondary"
          >
            <ChevronLeft className="h-3.5 w-3.5 me-1 rtl:rotate-180" aria-hidden="true" /> Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
            className="h-8 px-2.5 text-xs border-border bg-secondary"
          >
            Next <ChevronRight className="h-3.5 w-3.5 ms-1 rtl:rotate-180" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  )
}

