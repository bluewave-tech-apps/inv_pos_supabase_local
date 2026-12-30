/**
 * Inventory Ledger Table Component (TanStack Table + shadcn/ui)
 * Feature: 007-stock-balance-engine (US5 / T040) & 011-inventory-transfers
 */

import React, { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type VisibilityState,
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
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Columns3,
  Eye,
  ExternalLink,
  History,
  Truck,
} from 'lucide-react';
import { formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format';
import type { InventoryLedgerEntryDTO } from '../../types/stock-balance.types';

interface InventoryLedgerTableProps {
  entries: InventoryLedgerEntryDTO[];
  isLoading?: boolean;
  isFetchingMore?: boolean;
  hasMore?: boolean;
  canViewCost?: boolean;
  onLoadMore?: () => void;
  onReconstructAudit?: (entry: InventoryLedgerEntryDTO) => void;
  onSelectEntry?: (entry: InventoryLedgerEntryDTO) => void;
}

function getTypeBadgeClass(type: string): string {
  switch (type) {
    case 'PURCHASE_RECEIPT':
    case 'OPENING_BALANCE':
    case 'SALES_RETURN':
      return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300';
    case 'SALES_ISSUE':
    case 'PURCHASE_RETURN':
      return 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300';
    case 'TRANSFER_DISPATCH':
    case 'TRANSFER_RECEIPT':
    case 'STATUS_TRANSFER':
      return 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-300';
    case 'INVENTORY_REVERSAL':
      return 'border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-300';
    default:
      return 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300';
  }
}

function getStatusBadge(status: string, t: (k: string, fallback: string) => string) {
  const label = t(`stockBalance.statuses.${status}`, status);
  switch (status) {
    case 'AVAILABLE':
      return (
        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px]">
          {label}
        </Badge>
      );
    case 'IN_TRANSIT':
      return (
        <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 text-[10px]">
          {label}
        </Badge>
      );
    case 'QUARANTINED':
      return (
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px]">
          {label}
        </Badge>
      );
    case 'DAMAGED':
      return (
        <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 text-[10px]">
          {label}
        </Badge>
      );
    case 'EXPIRED':
      return (
        <Badge className="bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300 text-[10px]">
          {label}
        </Badge>
      );
    case 'BLOCKED':
      return (
        <Badge className="bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300 text-[10px]">
          {label}
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="text-[10px]">
          {label}
        </Badge>
      );
  }
}

export function InventoryLedgerTable({
  entries,
  isLoading,
  isFetchingMore,
  hasMore,
  canViewCost = false,
  onLoadMore,
  onReconstructAudit,
  onSelectEntry,
}: InventoryLedgerTableProps) {
  const { t, i18n } = useTranslation();
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const formatDateTime = (iso: string) => {
    return formatLocaleDateTime(iso, i18n.language);
  };

  const columns = useMemo<ColumnDef<InventoryLedgerEntryDTO>[]>(() => {
    const baseCols: ColumnDef<InventoryLedgerEntryDTO>[] = [
      {
        id: 'timestamp',
        accessorKey: 'transactionDate',
        header: () => t('inventory.movementsPage.timestamp', 'Timestamp'),
        cell: ({ row }) => {
          const e = row.original;
          return (
            <div className="flex flex-col font-mono text-xs">
              <span className="text-foreground/90">{formatDateTime(e.transactionDate)}</span>
              <span className="text-[10px] text-muted-foreground">#{e.id}</span>
            </div>
          );
        },
      },
      {
        id: 'transaction',
        accessorKey: 'transactionNumber',
        header: () => t('inventory.movementsPage.movementId', 'Transaction'),
        cell: ({ row }) => {
          const e = row.original;
          return (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5">
                <span className="font-medium font-mono text-xs">{e.transactionNumber}</span>
                {e.isReversed && (
                  <Badge variant="outline" className="text-[9px] px-1 py-0 border-purple-500/40 text-purple-500">
                    {t('inventory.movementsPage.reversedBadge', 'REVERSED')}
                  </Badge>
                )}
              </div>
              <Badge
                variant="outline"
                className={`w-fit text-[10px] font-medium px-1.5 py-0 ${getTypeBadgeClass(e.transactionType)}`}
              >
                {t(`inventory.movementsPage.types.${e.transactionType}`, e.transactionType)}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'item',
        accessorKey: 'itemName',
        header: () => t('inventory.movementsPage.sku', 'Item & SKU'),
        cell: ({ row }) => {
          const e = row.original;
          return (
            <div className="flex flex-col" onClick={(ev) => ev.stopPropagation()}>
              <Link
                to="/inventory/$itemId"
                params={{ itemId: e.inventoryItemId }}
                className="font-medium text-sm hover:text-primary-text hover:underline transition-colors line-clamp-1"
              >
                {e.itemName}
              </Link>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
                <span>{e.inventoryCode}</span>
                <span>•</span>
                <span>{e.sku}</span>
                {e.batchNumber && (
                  <Badge variant="secondary" className="text-[10px] px-1 py-0">
                    {e.batchNumber}
                  </Badge>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'warehouse',
        accessorKey: 'warehouseName',
        header: () => t('inventory.movementsPage.warehouse', 'Warehouse / Loc'),
        cell: ({ row }) => {
          const e = row.original;
          return (
            <div className="flex flex-col gap-0.5 text-xs">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-medium text-sm">{e.warehouseName}</span>
                {e.isVirtualTransit && (
                  <Badge className="bg-blue-500/15 text-blue-600 dark:text-blue-300 border border-blue-500/30 text-[10px] px-1.5 py-0">
                    <Truck className="h-2.5 w-2.5 me-1" />
                    {t('inventory.movementsPage.virtualTransitBadge', 'Virtual Transit')}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono">
                <span>{e.warehouseCode}</span>
                {e.locationCode && (
                  <span>
                    {t('stockBalance.ledger.locPrefix', 'Loc:')} {e.locationCode}
                  </span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'stockStatus',
        accessorKey: 'stockStatus',
        header: () => t('inventory.movementsPage.status', 'Status'),
        cell: ({ row }) => getStatusBadge(row.original.stockStatus, t),
      },
      {
        id: 'movement',
        header: () => (
          <div className="text-end">{t('inventory.movementsPage.quantity', 'Movement')}</div>
        ),
        cell: ({ row }) => {
          const e = row.original;
          const isPositive = e.direction === 'IN';
          const qtyVal = isPositive ? e.quantityIn : e.quantityOut;
          const formattedQty = formatLocaleNumber(parseFloat(qtyVal), i18n.language, {
            minimumFractionDigits: 4,
            maximumFractionDigits: 4,
          });
          return (
            <div className="text-end font-mono font-semibold text-xs">
              {isPositive ? (
                <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center justify-end">
                  <ArrowUpRight className="h-3.5 w-3.5 me-0.5" />
                  +{formattedQty}
                  {e.stockUomCode ? ` ${e.stockUomCode}` : ''}
                </span>
              ) : (
                <span className="text-rose-600 dark:text-rose-400 inline-flex items-center justify-end">
                  <ArrowDownLeft className="h-3.5 w-3.5 me-0.5" />
                  -{formattedQty}
                  {e.stockUomCode ? ` ${e.stockUomCode}` : ''}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'beforeAfter',
        header: () => (
          <div className="text-end">{t('inventory.movementsPage.beforeAfter', 'Before → After')}</div>
        ),
        cell: ({ row }) => {
          const e = row.original;
          return (
            <div className="text-end font-mono text-xs">
              <span className="text-muted-foreground">
                {formatLocaleNumber(parseFloat(e.quantityBefore), i18n.language, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
              <span className="mx-1 text-muted-foreground">→</span>
              <span className="font-semibold">
                {formatLocaleNumber(parseFloat(e.quantityAfter), i18n.language, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          );
        },
      },
      {
        id: 'referenceDoc',
        header: () => t('inventory.movementsPage.referenceDoc', 'Reference Document'),
        cell: ({ row }) => {
          const doc = row.original.sourceDocument;
          if (!doc) {
            return <span className="text-xs text-muted-foreground">—</span>;
          }
          return (
            <div className="flex flex-col text-xs" onClick={(ev) => ev.stopPropagation()}>
              {doc.routePath ? (
                <Link
                  to={doc.routePath as any}
                  className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                >
                  <span>{doc.documentNumber}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </Link>
              ) : (
                <span className="font-mono">{doc.documentNumber}</span>
              )}
              {doc.subDocumentNumber && (
                <span className="text-[10px] text-muted-foreground font-mono">
                  {doc.subDocumentNumber}
                </span>
              )}
            </div>
          );
        },
      },
    ];

    if (canViewCost) {
      baseCols.push({
        id: 'cost',
        header: () => (
          <div className="text-end">{t('inventory.movementsPage.valuation', 'Unit / Total Cost')}</div>
        ),
        cell: ({ row }) => {
          const e = row.original;
          if (!e.unitCost) {
            return <div className="text-end font-mono text-xs text-muted-foreground">—</div>;
          }
          return (
            <div className="text-end font-mono text-xs">
              <div>
                {formatLocaleNumber(parseFloat(e.unitCost), i18n.language, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
              {e.totalCost && (
                <div className="text-[10px] text-muted-foreground">
                  Σ{' '}
                  {formatLocaleNumber(parseFloat(e.totalCost), i18n.language, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
              )}
            </div>
          );
        },
      });
    }

    baseCols.push({
      id: 'actions',
      header: () => (
        <div className="text-center">{t('inventory.movementsPage.audit', 'Audit')}</div>
      ),
      cell: ({ row }) => {
        const entry = row.original;
        return (
          <div
            className="flex items-center justify-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 hover:bg-muted"
              title={t('inventory.movementsPage.inspectEntry', 'Inspect Movement Audit Trail')}
              onClick={() => onSelectEntry?.(entry)}
            >
              <Eye className="h-3.5 w-3.5 text-sky-500" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 hover:bg-muted"
              title={t(
                'inventory.movementsPage.reconstructTooltip',
                'Reconstruct historical balance at this timestamp'
              )}
              onClick={() => onReconstructAudit?.(entry)}
            >
              <History className="h-3.5 w-3.5 text-primary" />
            </Button>
          </div>
        );
      },
    });

    return baseCols;
  }, [canViewCost, i18n.language, onReconstructAudit, onSelectEntry, t]);

  const table = useReactTable({
    data: entries,
    columns,
    state: { columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="space-y-3">
      {/* Table Meta & Column Toggle Bar */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {t('inventory.movementsPage.showingRows', {
            defaultValue: 'Showing {{count}} immutable ledger entries',
            count: entries.length,
          })}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1.5"
              aria-label={t('stockBalance.ledger.toggleColumnsAria', 'Toggle visible ledger columns')}
            >
              <Columns3 className="h-3.5 w-3.5" />
              {t('inventory.movementsPage.columns', 'Columns')}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {table
              .getAllColumns()
              .filter((col) => col.getCanHide())
              .map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  className="text-xs"
                  checked={column.getIsVisible()}
                  onCheckedChange={(value) => column.toggleVisibility(Boolean(value))}
                >
                  {t(`stockBalance.ledger.columnLabels.${column.id}`, column.id)}
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Data Table */}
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
            {isLoading && entries.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="text-center py-10 text-muted-foreground"
                >
                  {t('inventory.movementsPage.loading', 'Loading perpetual inventory ledger entries...')}
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="text-center py-10 text-muted-foreground"
                >
                  {t('inventory.movementsPage.empty', 'No inventory movements match the current filters.')}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  className="cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => onSelectEntry?.(row.original)}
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

      {hasMore && (
        <div className="flex justify-center pt-1">
          <Button
            variant="outline"
            size="sm"
            onClick={onLoadMore}
            disabled={isFetchingMore}
            className="w-full max-w-xs"
          >
            {isFetchingMore
              ? t('inventory.movementsPage.loadingMore', 'Loading older movements...')
              : t('inventory.movementsPage.loadMore', 'Load Older Movements')}
          </Button>
        </div>
      )}
    </div>
  );
}
