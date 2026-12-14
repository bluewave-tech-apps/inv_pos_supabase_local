/**
 * In-Transit Shipments Data Table with Expandable Line Items & Custody Actions
 * Feature: 007-stock-balance-engine & 011-inventory-transfers
 */

import React, { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  useReactTable,
  getCoreRowModel,
  ColumnDef,
  flexRender,
} from '@tanstack/react-table';
import {
  ChevronDown,
  ChevronRight,
  ArrowRight,
  PackageCheck,
  Undo2,
  History,
  ExternalLink,
  AlertTriangle,
  Truck,
  Clock,
} from 'lucide-react';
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
import { formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format';
import type { InTransitShipmentDTO } from '../../types/stock-balance.types';

interface InTransitShipmentsTableProps {
  shipments: InTransitShipmentDTO[];
  isLoading?: boolean;
  canApproveAdjustments?: boolean;
  onReceiveStandalone: (shipment: InTransitShipmentDTO) => void;
  onRecallStandalone: (shipment: InTransitShipmentDTO) => void;
  onViewHistoryStandalone: (shipment: InTransitShipmentDTO) => void;
}

function formatQty(val: string | number | null | undefined, language?: string): string {
  const num = typeof val === 'string' ? parseFloat(val) : (val ?? 0);
  if (!Number.isFinite(num)) return formatLocaleNumber(0, language);
  return formatLocaleNumber(num, language, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

export function InTransitShipmentsTable({
  shipments,
  isLoading,
  canApproveAdjustments = false,
  onReceiveStandalone,
  onRecallStandalone,
  onViewHistoryStandalone,
}: InTransitShipmentsTableProps) {
  const { t, i18n } = useTranslation();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const formatTransitAge = (ageHours: number): string => {
    if (ageHours < 1) {
      return t('stockBalance.inTransit.ageUnits.minutes', {
        count: formatLocaleNumber(Math.max(1, Math.round(ageHours * 60)), i18n.language),
      });
    }
    if (ageHours < 24) {
      return t('stockBalance.inTransit.ageUnits.hours', {
        count: formatLocaleNumber(Math.round(ageHours), i18n.language),
      });
    }
    const days = Math.floor(ageHours / 24);
    const remHours = Math.round(ageHours % 24);
    return remHours > 0
      ? t('stockBalance.inTransit.ageUnits.daysHours', {
          days: formatLocaleNumber(days, i18n.language),
          hours: formatLocaleNumber(remHours, i18n.language),
        })
      : t('stockBalance.inTransit.ageUnits.days', {
          days: formatLocaleNumber(days, i18n.language),
        });
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const getStatusBadge = (shipment: InTransitShipmentDTO) => {
    switch (shipment.status) {
      case 'PENDING':
        return (
          <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-0">
            {t('stockBalance.inTransit.statuses.PENDING', 'Pending Receipt')}
          </Badge>
        );
      case 'PARTIALLY_RECEIVED':
        return (
          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-0">
            {t('stockBalance.inTransit.statuses.PARTIALLY_RECEIVED', 'Partial Receipt')}
          </Badge>
        );
      case 'FULLY_RECEIVED':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-0">
            {t('stockBalance.inTransit.statuses.FULLY_RECEIVED', 'Fully Received')}
          </Badge>
        );
      case 'RETURNED_TO_SOURCE':
        return (
          <Badge variant="secondary">
            {t('stockBalance.inTransit.statuses.RETURNED_TO_SOURCE', 'Recalled to Source')}
          </Badge>
        );
      case 'UNDER_INVESTIGATION':
        return (
          <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-0">
            {t('stockBalance.inTransit.statuses.UNDER_INVESTIGATION', 'Investigation')}
          </Badge>
        );
      default:
        return <Badge variant="outline">{shipment.status}</Badge>;
    }
  };

  const columns = useMemo<ColumnDef<InTransitShipmentDTO>[]>(
    () => [
      {
        id: 'expand',
        header: () => (
          <span className="sr-only">
            {t('stockBalance.inTransit.tableExpanded.expandSr', 'Expand')}
          </span>
        ),
        cell: ({ row }) => {
          const isOpen = expandedIds.has(row.original.id);
          return (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground"
              onClick={() => toggleExpand(row.original.id)}
              aria-label={
                isOpen
                  ? t('stockBalance.inTransit.tableExpanded.collapseItems', 'Collapse items')
                  : t('stockBalance.inTransit.tableExpanded.expandItems', 'Expand items')
              }
            >
              {isOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              )}
            </Button>
          );
        },
      },
      {
        accessorKey: 'documentNumber',
        header: () => (
          <span>{t('stockBalance.inTransit.table.document', 'Shipment #')}</span>
        ),
        cell: ({ row }) => {
          const s = row.original;
          return (
            <div className="flex flex-col gap-1 min-w-[165px]">
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-semibold text-xs text-foreground">
                  {s.documentNumber}
                </span>
                <Badge
                  variant="outline"
                  className="h-4 px-1.5 text-[10px] font-mono text-muted-foreground"
                >
                  {s.sourceType === 'STANDALONE_DISPATCH'
                    ? t('stockBalance.inTransit.tableExpanded.quickTdBadge', 'Quick TD')
                    : t('stockBalance.inTransit.tableExpanded.formalTrfBadge', 'Formal TRF')}
                </Badge>
              </div>
              {s.referenceId && (
                <span className="text-[11px] font-mono text-muted-foreground">
                  {t('stockBalance.comboboxes.refPrefix', { ref: s.referenceId })}
                </span>
              )}
              {s.notes && (
                <span
                  className="text-[11px] text-muted-foreground truncate max-w-[220px]"
                  title={s.notes}
                >
                  {s.notes}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'route',
        header: () => (
          <span>{t('stockBalance.inTransit.table.route', 'Origin → Destination')}</span>
        ),
        cell: ({ row }) => {
          const { originWarehouse, destinationWarehouse } = row.original;
          return (
            <div className="flex items-center gap-2 text-xs min-w-[250px]">
              <div className="flex flex-col">
                <span className="font-medium text-foreground">
                  {originWarehouse.name}
                </span>
                <span className="text-[10px] font-mono text-muted-foreground">
                  {originWarehouse.warehouseCode}
                  {originWarehouse.branchName ? ` • ${originWarehouse.branchName}` : ''}
                </span>
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0 rtl:rotate-180" />
              <div className="flex flex-col">
                <span className="font-medium text-foreground">
                  {destinationWarehouse.name}
                </span>
                <span className="text-[10px] font-mono text-muted-foreground">
                  {destinationWarehouse.warehouseCode}
                  {destinationWarehouse.branchName
                    ? ` • ${destinationWarehouse.branchName}`
                    : ''}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'status',
        header: () => <span>{t('stockBalance.table.status', 'Status')}</span>,
        cell: ({ row }) => {
          const s = row.original;
          return (
            <div className="flex flex-col items-start gap-1">
              {getStatusBadge(s)}
              {s.isOverdue && (
                <Badge
                  variant="outline"
                  className="h-4 px-1.5 text-[10px] border-rose-500/40 text-rose-600 dark:text-rose-400 bg-rose-500/10 gap-0.5"
                >
                  <AlertTriangle className="w-2.5 h-2.5" />
                  <span>
                    {t('stockBalance.inTransit.overdueSla', 'SLA > {{hours}}h', {
                      hours: formatLocaleNumber(s.slaHours, i18n.language),
                    })}
                  </span>
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'dispatchedAt',
        header: () => (
          <span>{t('stockBalance.inTransit.table.dispatchedAge', 'Dispatched / Age')}</span>
        ),
        cell: ({ row }) => {
          const s = row.original;
          return (
            <div className="flex flex-col text-xs whitespace-nowrap">
              <span className="font-mono font-medium text-foreground">
                {formatTransitAge(s.ageHours)}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {formatLocaleDateTime(s.dispatchedAt, i18n.language)}
              </span>
            </div>
          );
        },
      },
      {
        id: 'progress',
        header: () => (
          <span>{t('stockBalance.inTransit.table.progress', 'Transit Progress')}</span>
        ),
        cell: ({ row }) => {
          const s = row.original;
          const remaining = parseFloat(s.totalRemainingInTransitQty);
          return (
            <div className="flex flex-col gap-1 min-w-[155px]">
              <div className="flex items-center justify-between text-xs font-mono">
                <span
                  className={
                    remaining > 0
                      ? 'font-bold text-indigo-600 dark:text-indigo-400'
                      : 'text-muted-foreground'
                  }
                >
                  {t('stockBalance.inTransit.tableExpanded.remainingShort', {
                    qty: formatQty(s.totalRemainingInTransitQty, i18n.language),
                  })}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {formatQty(s.totalClearedQty, i18n.language)} /{' '}
                  {formatQty(s.totalDispatchedQty, i18n.language)}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={
                    s.status === 'FULLY_RECEIVED'
                      ? 'h-full bg-emerald-500 transition-all'
                      : s.status === 'RETURNED_TO_SOURCE'
                        ? 'h-full bg-slate-400 transition-all'
                        : 'h-full bg-indigo-500 transition-all'
                  }
                  style={{ width: `${s.progressPercent}%` }}
                />
              </div>
              <span className="text-[10px] text-muted-foreground">
                {t('stockBalance.inTransit.tableExpanded.itemsAndReceipts', {
                  items: formatLocaleNumber(s.lines.length, i18n.language),
                  receipts: formatLocaleNumber(s.receiptsCount, i18n.language),
                })}
              </span>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: () => (
          <div className="text-end">
            {t('stockBalance.inTransit.table.actions', 'Actions')}
          </div>
        ),
        cell: ({ row }) => {
          const s = row.original;
          if (s.sourceType === 'FORMAL_TRANSFER' && s.formalTransferId) {
            return (
              <div className="flex items-center justify-end gap-1">
                {s.canReceive && (
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-xs text-emerald-700 border-emerald-500/30 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950"
                  >
                    <Link
                      to="/inventory/transfers/receive/$transferId"
                      params={{ transferId: s.formalTransferId }}
                    >
                      <PackageCheck className="h-3.5 w-3.5 me-1" />
                      {t('stockBalance.inTransit.actions.receive', 'Receive')}
                    </Link>
                  </Button>
                )}
                <Button
                  asChild
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950"
                  title={t(
                    'stockBalance.inTransit.actions.inspectFormalTransfer',
                    'Inspect Formal Transfer'
                  )}
                >
                  <Link
                    to="/inventory/transfers/$transferId"
                    params={{ transferId: s.formalTransferId }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            );
          }

          return (
            <div className="flex items-center justify-end gap-1">
              {s.canReceive ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => onReceiveStandalone(s)}
                  >
                    <PackageCheck className="h-3.5 w-3.5 me-1" />
                    {t('stockBalance.inTransit.actions.receive', 'Receive')}
                  </Button>
                  <span
                    className="inline-flex"
                    title={
                      canApproveAdjustments
                        ? t(
                            'stockBalance.inTransit.actions.recallTooltip',
                            'Recall Remaining Transit Stock to Source Warehouse'
                          )
                        : t(
                            'stockBalance.inTransit.actions.recallDeniedTooltip',
                            'Requires inventory.adjustments.approve permission to recall dispatch'
                          )
                    }
                  >
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={!canApproveAdjustments}
                      className="h-7 w-7 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950 disabled:opacity-40"
                      onClick={() => onRecallStandalone(s)}
                      aria-label={t(
                        'stockBalance.inTransit.actions.recallAria',
                        'Recall transfer dispatch to source'
                      )}
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                </>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => onViewHistoryStandalone(s)}
                >
                  <History className="h-3.5 w-3.5 me-1" />
                  {t('stockBalance.inTransit.actions.history', 'Receipt History')}
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [
      canApproveAdjustments,
      expandedIds,
      i18n.language,
      onRecallStandalone,
      onReceiveStandalone,
      onViewHistoryStandalone,
      t,
    ]
  );

  const table = useReactTable({
    data: shipments,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="rounded-lg border bg-card overflow-x-auto">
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
              <TableCell colSpan={columns.length} className="h-36 text-center text-muted-foreground">
                <div className="flex items-center justify-center gap-2 text-xs">
                  <Clock className="h-4 w-4 animate-spin text-primary" />
                  <span>
                    {t(
                      'stockBalance.inTransit.table.loading',
                      'Loading in-transit shipments...'
                    )}
                  </span>
                </div>
              </TableCell>
            </TableRow>
          ) : shipments.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-36 text-center text-muted-foreground">
                <div className="flex flex-col items-center justify-center gap-1.5">
                  <Truck className="h-7 w-7 text-muted-foreground/50" />
                  <p className="text-sm font-medium text-foreground">
                    {t(
                      'stockBalance.inTransit.table.emptyTitle',
                      'No shipments match your current in-transit filters.'
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t(
                      'stockBalance.inTransit.table.emptyHint',
                      'All dispatched stock may already be received, or try switching the view to Settled / History.'
                    )}
                  </p>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => {
              const s = row.original;
              const isExpanded = expandedIds.has(s.id);
              return (
                <React.Fragment key={row.id}>
                  <TableRow className="hover:bg-muted/30">
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                  {isExpanded && (
                    <TableRow className="bg-muted/20 hover:bg-muted/20">
                      <TableCell colSpan={columns.length} className="p-3">
                        <div className="rounded-md border bg-background overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow className="text-[11px] bg-muted/40">
                                <TableHead>
                                  {t('stockBalance.inTransit.tableExpanded.itemDetails', 'Item / SKU')}
                                </TableHead>
                                <TableHead>
                                  {t(
                                    'stockBalance.inTransit.tableExpanded.batchOriginBin',
                                    'Batch / Origin Bin'
                                  )}
                                </TableHead>
                                <TableHead className="text-end">
                                  {t('stockBalance.inTransit.tableExpanded.dispatchedQty', 'Dispatched')}
                                </TableHead>
                                <TableHead className="text-end">
                                  {t('stockBalance.inTransit.tableExpanded.intactQty', 'Intact')}
                                </TableHead>
                                <TableHead className="text-end">
                                  {t('stockBalance.inTransit.tableExpanded.damagedQty', 'Damaged')}
                                </TableHead>
                                <TableHead className="text-end">
                                  {t('stockBalance.inTransit.tableExpanded.shortageQty', 'Shortage')}
                                </TableHead>
                                <TableHead className="text-end">
                                  {t('stockBalance.inTransit.tableExpanded.recalledQty', 'Recalled')}
                                </TableHead>
                                <TableHead className="text-end">
                                  {t(
                                    'stockBalance.inTransit.tableExpanded.remainingQty',
                                    'Remaining In Transit'
                                  )}
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {s.lines.map((line, idx) => (
                                <TableRow
                                  key={`${line.inventoryItemId}-${line.batchId ?? 'none'}-${idx}`}
                                  className="text-xs"
                                >
                                  <TableCell>
                                    <div className="font-medium">{line.itemName}</div>
                                    <div className="text-[11px] font-mono text-muted-foreground">
                                      {line.inventoryCode}
                                      {line.sku
                                        ? ` • ${t('stockBalance.comboboxes.skuLabel', { sku: line.sku })}`
                                        : ''}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-[11px] font-mono text-muted-foreground">
                                    {line.batchNumber
                                      ? t('stockBalance.inTransit.tableExpanded.batchPrefix', {
                                          batch: line.batchNumber,
                                        })
                                      : '—'}
                                    {line.originLocationCode
                                      ? ` • ${t('stockBalance.inTransit.tableExpanded.fromBinPrefix', {
                                          bin: line.originLocationCode,
                                        })}`
                                      : ''}
                                  </TableCell>
                                  <TableCell className="text-end font-mono">
                                    {formatQty(line.quantityDispatched, i18n.language)}{' '}
                                    <span className="text-[10px] text-muted-foreground">
                                      {line.uomCode}
                                    </span>
                                  </TableCell>
                                  <TableCell className="text-end font-mono text-emerald-600 dark:text-emerald-400">
                                    {formatQty(line.quantityReceivedIntact, i18n.language)}
                                  </TableCell>
                                  <TableCell className="text-end font-mono text-rose-600 dark:text-rose-400">
                                    {formatQty(line.quantityReceivedDamaged, i18n.language)}
                                  </TableCell>
                                  <TableCell className="text-end font-mono text-amber-600 dark:text-amber-400">
                                    {formatQty(line.quantityShortage, i18n.language)}
                                  </TableCell>
                                  <TableCell className="text-end font-mono text-muted-foreground">
                                    {formatQty(line.quantityReturnedToSource, i18n.language)}
                                  </TableCell>
                                  <TableCell className="text-end font-mono font-bold text-indigo-600 dark:text-indigo-400">
                                    {formatQty(line.quantityRemainingInTransit, i18n.language)}{' '}
                                    <span className="text-[10px] font-normal text-muted-foreground">
                                      {line.uomCode}
                                    </span>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </React.Fragment>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
