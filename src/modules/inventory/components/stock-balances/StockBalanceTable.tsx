/**
 * Stock Balances Data Table Component
 * Feature: 007-stock-balance-engine (US11 / T075)
 */

import React, { useMemo, useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  SortingState,
  ColumnDef,
  flexRender,
} from '@tanstack/react-table';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Layers,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  History,
  Eye,
  ArrowRightLeft,
} from 'lucide-react';
import type { StockBalanceDTO } from '../../types/stock-balance.types';

interface StockBalanceTableProps {
  balances: StockBalanceDTO[];
  isLoading?: boolean;
  onInspectDetail?: (balance: StockBalanceDTO) => void;
  onRelocate?: (balance: StockBalanceDTO) => void;
}

export function StockBalanceTable({
  balances,
  isLoading,
  onInspectDetail,
  onRelocate,
}: StockBalanceTableProps) {
  const [sorting, setSorting] = useState<SortingState>([]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'AVAILABLE':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            AVAILABLE
          </Badge>
        );
      case 'IN_TRANSIT':
        return (
          <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
            IN TRANSIT
          </Badge>
        );
      case 'QUARANTINED':
        return (
          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            QUARANTINE
          </Badge>
        );
      case 'DAMAGED':
        return (
          <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
            DAMAGED
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const columns = useMemo<ColumnDef<StockBalanceDTO>[]>(
    () => [
      {
        accessorKey: 'itemName',
        header: ({ column }) => (
          <Button
            variant="ghost"
            size="sm"
            className="-ms-3 h-8 text-xs font-semibold"
            onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          >
            Item & Code
            <ArrowUpDown className="ms-1 h-3 w-3" aria-hidden="true" />
          </Button>
        ),
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span className="font-medium text-sm">{row.original.itemName}</span>
            <span className="text-xs text-muted-foreground font-mono">
              {row.original.inventoryCode} • SKU: {row.original.sku}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'warehouseName',
        header: 'Warehouse / Location',
        cell: ({ row }) => (
          <div className="flex flex-col text-xs">
            <span className="font-medium">{row.original.warehouseName}</span>
            <span className="text-muted-foreground font-mono text-[11px]">
              {row.original.warehouseCode}
              {row.original.locationCode ? ` • Bin: ${row.original.locationCode}` : ''}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'stockStatus',
        header: 'Status',
        cell: ({ row }) => getStatusBadge(row.original.stockStatus),
      },
      {
        accessorKey: 'batchNumber',
        header: 'Lot / Batch',
        cell: ({ row }) => (
          <div className="text-xs font-mono text-muted-foreground">
            {row.original.batchNumber ? (
              <span>
                {row.original.batchNumber}
                {row.original.expiryDate && (
                  <span className="block text-[10px]">
                    Exp: {new Date(row.original.expiryDate).toLocaleDateString()}
                  </span>
                )}
              </span>
            ) : (
              '—'
            )}
          </div>
        ),
      },
      {
        accessorKey: 'quantityOnHand',
        header: () => <div className="text-end">On Hand</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono font-medium text-sm">
            {parseFloat(row.original.quantityOnHand).toFixed(4)}
          </div>
        ),
      },
      {
        accessorKey: 'quantityReserved',
        header: () => <div className="text-end">Reserved</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono text-xs text-[var(--status-amber-text)]">
            {parseFloat(row.original.quantityReserved).toFixed(4)}
          </div>
        ),
      },
      {
        accessorKey: 'quantityAvailable',
        header: () => <div className="text-end font-bold">Sellable Available</div>,
        cell: ({ row }) => {
          const avail = parseFloat(row.original.quantityAvailable);
          return (
            <div
              className={`text-end font-mono font-bold text-sm ${
                avail > 0 ? 'text-[var(--status-emerald-text)]' : 'text-muted-foreground'
              }`}
            >
              {avail.toFixed(4)}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-center w-[80px]">Details</div>,
        cell: ({ row }) => (
          <div className="flex items-center justify-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-primary-text hover:bg-accent"
              aria-label={`Inspect ${row.original.itemName}`}
              title="Inspect Location & Batch Dimensions"
              onClick={(e) => {
                e.stopPropagation();
                onInspectDetail?.(row.original);
              }}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        ),
      },
    ],
    [onInspectDetail]
  );

  const table = useReactTable({
    data: balances,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="rounded-md border bg-card overflow-hidden">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const ariaSort = header.column.getCanSort()
                  ? sorted === 'asc'
                    ? 'ascending'
                    : sorted === 'desc'
                      ? 'descending'
                      : 'none'
                  : undefined;
                return (
                  <TableHead key={header.id} aria-sort={ariaSort}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-32 text-center text-muted-foreground">
                Loading stock balances...
              </TableCell>
            </TableRow>
          ) : table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-32 text-center text-muted-foreground">
                <div className="flex flex-col items-center justify-center gap-1">
                  <Layers className="w-6 h-6 text-muted-foreground/60" />
                  <p>No stock balances found matching the filters.</p>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                tabIndex={onInspectDetail ? 0 : undefined}
                className="hover:bg-muted/30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                onClick={() => onInspectDetail?.(row.original)}
                onKeyDown={
                  onInspectDetail
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onInspectDetail(row.original);
                        }
                      }
                    : undefined
                }
              >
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
  );
}

