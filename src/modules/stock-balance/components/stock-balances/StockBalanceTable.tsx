/**
 * Stock Balances Data Table Component
 * Feature: 007-stock-balance-engine (US11 / T075)
 */

import React, { useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber } from '@/lib/i18n/format';
import {
  useReactTable,
  getCoreRowModel,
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
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Eye,
  AlertTriangle,
  RotateCcw,
  Truck,
} from 'lucide-react';
import type { StockBalanceDTO } from '../../types/stock-balance.types';
import type {
  StockBalanceSortBy,
  StockBalanceSortOrder,
} from '../../stores/stock-balances-store';

export function formatStockQuantity(
  val: string | number | null | undefined,
  language?: string
): string {
  if (val === null || val === undefined || val === '') return formatLocaleNumber(0, language);
  const num = typeof val === 'string' ? parseFloat(val) : val;
  if (Number.isNaN(num)) return formatLocaleNumber(0, language);
  return formatLocaleNumber(num, language, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

interface StockBalanceTableProps {
  balances: StockBalanceDTO[];
  isLoading?: boolean;
  sortBy?: StockBalanceSortBy;
  sortOrder?: StockBalanceSortOrder;
  onSortChange?: (sortBy: StockBalanceSortBy, sortOrder: StockBalanceSortOrder) => void;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  onInspectDetail?: (balance: StockBalanceDTO) => void;
}

export function StockBalanceTable({
  balances,
  isLoading,
  sortBy = 'updatedAt',
  sortOrder = 'desc',
  onSortChange,
  hasActiveFilters = false,
  onResetFilters,
  onInspectDetail,
}: StockBalanceTableProps) {
  const { t, i18n } = useTranslation();

  const toggleSort = (col: StockBalanceSortBy) => {
    if (!onSortChange) return;
    if (sortBy === col) {
      onSortChange(col, sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(col, col === 'itemName' || col === 'warehouseName' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (col: StockBalanceSortBy) => {
    if (sortBy !== col) return <ArrowUpDown className="ms-1 h-3 w-3 opacity-50" />;
    return sortOrder === 'asc' ? (
      <ArrowUp className="ms-1 h-3 w-3 text-primary" />
    ) : (
      <ArrowDown className="ms-1 h-3 w-3 text-primary" />
    );
  };

  const getStatusBadge = (status: string) => {
    const label = t(`stockBalance.statuses.${status}`, status);
    switch (status) {
      case 'AVAILABLE':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-0">
            {label}
          </Badge>
        );
      case 'IN_TRANSIT':
        return (
          <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-0">
            {label}
          </Badge>
        );
      case 'QUARANTINED':
        return (
          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-0">
            {label}
          </Badge>
        );
      case 'DAMAGED':
        return (
          <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-0">
            {label}
          </Badge>
        );
      default:
        return <Badge variant="outline">{label}</Badge>;
    }
  };

  const columns = useMemo<ColumnDef<StockBalanceDTO>[]>(
    () => [
      {
        accessorKey: 'itemName',
        header: () => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ms-3 h-8 text-xs font-semibold"
            onClick={() => toggleSort('itemName')}
          >
            {t('stockBalance.table.itemAndCode', 'Item & Code')}
            {renderSortIcon('itemName')}
          </Button>
        ),
        cell: ({ row }) => (
          <div className="flex flex-col min-w-[200px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-medium text-sm">{row.original.itemName}</span>
              {row.original.categoryName && (
                <Badge variant="outline" className="h-4 px-1.5 text-[10px] text-muted-foreground font-normal">
                  {row.original.categoryName}
                </Badge>
              )}
            </div>
            <span className="text-xs text-muted-foreground font-mono">
              {row.original.inventoryCode} •{' '}
              {t('stockBalance.comboboxes.skuLabel', { sku: row.original.sku })}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'warehouseName',
        header: () => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ms-3 h-8 text-xs font-semibold"
            onClick={() => toggleSort('warehouseName')}
          >
            {t('stockBalance.table.warehouseLocation', 'Warehouse / Location')}
            {renderSortIcon('warehouseName')}
          </Button>
        ),
        cell: ({ row }) => (
          <div className="flex flex-col text-xs min-w-[170px]">
            <div className="flex items-center gap-1.5">
              <span className="font-medium">{row.original.warehouseName}</span>
              {row.original.warehouseStatusCode && row.original.warehouseStatusCode !== 'ACTIVE' && (
                <Badge
                  variant="outline"
                  className="h-4 px-1 text-[9px] font-mono border-amber-500/40 text-amber-600 dark:text-amber-400"
                >
                  {t(
                    `stockBalance.warehouseStatuses.${row.original.warehouseStatusCode}`,
                    row.original.warehouseStatusCode
                  )}
                </Badge>
              )}
            </div>
            <span className="text-muted-foreground font-mono text-[11px]">
              {row.original.warehouseCode}
              {row.original.branchName ? ` • ${row.original.branchName}` : ''}
              {row.original.locationCode
                ? ` • ${t('stockBalance.table.binPrefix', 'Bin:')} ${row.original.locationCode}`
                : ''}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'stockStatus',
        header: () => <span>{t('stockBalance.table.status', 'Status')}</span>,
        cell: ({ row }) => (
          <div className="flex flex-col items-start gap-1">
            {getStatusBadge(row.original.stockStatus)}
            {row.original.isOutOfStock ? (
              <Badge
                variant="outline"
                className="h-4 px-1.5 text-[10px] border-rose-500/40 text-rose-600 dark:text-rose-400 bg-rose-500/10"
              >
                {t('stockBalance.health.outOfStock', 'Out of Stock')}
              </Badge>
            ) : row.original.isLowStock ? (
              <Badge
                variant="outline"
                className="h-4 px-1.5 text-[10px] border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10 gap-0.5"
                title={
                  row.original.reorderPoint
                    ? t('stockBalance.health.reorderAt', 'ROP: {{qty}}', {
                        qty: formatStockQuantity(row.original.reorderPoint, i18n.language),
                      })
                    : undefined
                }
              >
                <AlertTriangle className="w-2.5 h-2.5" />
                <span>{t('stockBalance.health.lowStock', 'Low Stock')}</span>
              </Badge>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: 'batchNumber',
        header: () => <span>{t('stockBalance.table.lotBatch', 'Lot / Batch')}</span>,
        cell: ({ row }) => (
          <div className="text-xs font-mono text-muted-foreground">
            {row.original.batchNumber ? (
              <span>
                {row.original.batchNumber}
                {row.original.expiryDate && (
                  <span className="block text-[10px]">
                    {t('stockBalance.table.expPrefix', 'Exp:')}{' '}
                    {formatLocaleDate(row.original.expiryDate, i18n.language)}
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
        header: () => (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-me-3 h-8 text-xs font-semibold"
              onClick={() => toggleSort('onHand')}
            >
              {t('stockBalance.table.onHand', 'On Hand')}
              {renderSortIcon('onHand')}
            </Button>
          </div>
        ),
        cell: ({ row }) => (
          <div className="text-end font-mono font-medium text-sm whitespace-nowrap">
            <span>{formatStockQuantity(row.original.quantityOnHand, i18n.language)}</span>
            <span className="ms-1 text-[10px] text-muted-foreground font-normal">
              {row.original.stockUomName}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'quantityReserved',
        header: () => (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-me-3 h-8 text-xs font-semibold"
              onClick={() => toggleSort('reserved')}
            >
              {t('stockBalance.table.reserved', 'Reserved')}
              {renderSortIcon('reserved')}
            </Button>
          </div>
        ),
        cell: ({ row }) => (
          <div className="text-end font-mono text-xs text-amber-600 dark:text-amber-400 whitespace-nowrap">
            {formatStockQuantity(row.original.quantityReserved, i18n.language)}
          </div>
        ),
      },
      {
        accessorKey: 'quantityAvailable',
        header: () => (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-me-3 h-8 text-xs font-bold"
              onClick={() => toggleSort('available')}
            >
              {t('stockBalance.table.available', 'Sellable Available')}
              {renderSortIcon('available')}
            </Button>
          </div>
        ),
        cell: ({ row }) => {
          const isSellable = row.original.stockStatus === 'AVAILABLE';
          const avail = parseFloat(row.original.quantityAvailable);
          if (!isSellable) {
            return (
              <div className="flex flex-col items-end whitespace-nowrap">
                <div className="font-mono font-medium text-sm text-muted-foreground">
                  {formatLocaleNumber(0, i18n.language)}
                  <span className="ms-1 text-[10px] font-normal">
                    {row.original.stockUomName}
                  </span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  {t('stockBalance.table.notSellable', 'Not sellable')}
                </span>
              </div>
            );
          }
          return (
            <div className="flex flex-col items-end whitespace-nowrap">
              <div
                className={`font-mono font-bold text-sm ${
                  row.original.isOutOfStock
                    ? 'text-rose-600 dark:text-rose-400'
                    : row.original.isLowStock
                      ? 'text-amber-600 dark:text-amber-400'
                      : avail > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-muted-foreground'
                }`}
              >
                {formatStockQuantity(avail, i18n.language)}
                <span className="ms-1 text-[10px] text-muted-foreground font-normal">
                  {row.original.stockUomName}
                </span>
              </div>
              {row.original.reorderPoint && parseFloat(row.original.reorderPoint) > 0 && (
                <span className="text-[10px] font-mono text-muted-foreground">
                  {t('stockBalance.health.reorderAt', 'ROP: {{qty}}', {
                    qty: formatStockQuantity(row.original.reorderPoint, i18n.language),
                  })}
                </span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'updatedAt',
        header: () => (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-me-3 h-8 text-xs font-semibold"
              onClick={() => toggleSort('updatedAt')}
            >
              {t('stockBalance.table.updated', 'Updated')}
              {renderSortIcon('updatedAt')}
            </Button>
          </div>
        ),
        cell: ({ row }) => (
          <div className="text-end text-[11px] text-muted-foreground whitespace-nowrap">
            {formatLocaleDate(row.original.updatedAt, i18n.language)}
          </div>
        ),
      },
      {
        id: 'actions',
        header: () => (
          <div className="text-center w-[64px]">
            {t('stockBalance.table.details', 'Details')}
          </div>
        ),
        cell: ({ row }) => (
          <div className="flex items-center justify-center gap-1">
            {row.original.stockStatus === 'IN_TRANSIT' && (
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950"
                title={t('stockBalance.table.trackInTransit', 'Track & Receive in Transit')}
                onClick={(e) => e.stopPropagation()}
              >
                <Link
                  to="/stock-balance/in-transit"
                  search={{
                    destinationWarehouseId: row.original.warehouseId,
                    search: row.original.inventoryCode,
                  }}
                  aria-label={t('stockBalance.table.trackInTransit', 'Track & Receive in Transit')}
                >
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-primary hover:bg-primary/10"
              aria-label={t('stockBalance.table.inspectTooltip', 'Inspect Location & Batch Dimensions')}
              title={t('stockBalance.table.inspectTooltip', 'Inspect Location & Batch Dimensions')}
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
    [i18n.language, onInspectDetail, sortBy, sortOrder, t]
  );

  const table = useReactTable({
    data: balances,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="rounded-md border bg-card overflow-x-auto">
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
            Array.from({ length: 6 }).map((_, idx) => (
              <TableRow key={`skeleton-${idx}`}>
                {columns.map((_, colIdx) => (
                  <TableCell key={`skeleton-cell-${idx}-${colIdx}`}>
                    <div className="h-4 rounded bg-muted/50 animate-pulse motion-reduce:animate-none w-full max-w-[140px]" />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-40 text-center text-muted-foreground">
                <div className="flex flex-col items-center justify-center gap-2 py-4">
                  <Layers className="w-7 h-7 text-muted-foreground/50" />
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      {t('stockBalance.table.emptyTitle', 'No stock balances found matching your filters.')}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t(
                        'stockBalance.table.emptyHint',
                        'Try clearing a filter or switching to include inactive warehouses.'
                      )}
                    </p>
                  </div>
                  {hasActiveFilters && onResetFilters && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onResetFilters}
                      className="mt-1 h-7 text-xs gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {t('stockBalance.table.resetFilters', 'Reset Filters')}
                    </Button>
                  )}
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
