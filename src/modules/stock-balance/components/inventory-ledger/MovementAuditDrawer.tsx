/**
 * Movement Audit Detail Slide-Over Drawer
 * Displays full immutable ledger verification, physical dimensions, serial numbers,
 * paired transfer legs (Source/Dest <-> Virtual Transit), carrier & exception links,
 * actor audit trail, and guarded reversal / reconstruction actions.
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Barcode,
  CheckCircle2,
  ExternalLink,
  History,
  Layers,
  Loader2,
  Lock,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatLocaleDate, formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format';
import { useInventoryLedgerEntryDetailQuery } from '../../queries/useInventoryLedger';
import type { HistoricalAuditTarget, ReversalTargetTransaction } from '../../stores/stock-ledger-store';
import type { StockStatus } from '../../types/stock-balance.types';

interface MovementAuditDrawerProps {
  entryId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canViewCost?: boolean;
  canReversePermission?: boolean;
  onReconstruct: (target: HistoricalAuditTarget) => void;
  onRequestReversal: (target: ReversalTargetTransaction) => void;
}

export function MovementAuditDrawer({
  entryId,
  open,
  onOpenChange,
  canViewCost = false,
  canReversePermission = false,
  onReconstruct,
  onRequestReversal,
}: MovementAuditDrawerProps) {
  const { t, i18n } = useTranslation();
  const { data: detail, isLoading, error } = useInventoryLedgerEntryDetailQuery(entryId, open);

  const fmtNum = (val: string | number, digits = 4) =>
    formatLocaleNumber(typeof val === 'string' ? parseFloat(val) : val, i18n.language, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });

  const mathValid = detail
    ? Math.abs(
        parseFloat(detail.quantityBefore) +
          parseFloat(detail.quantityIn) -
          parseFloat(detail.quantityOut) -
          parseFloat(detail.quantityAfter)
      ) < 0.0001
    : true;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={i18n.dir() === 'rtl' ? 'left' : 'right'} className="w-full sm:max-w-xl overflow-y-auto flex flex-col gap-4">
        <SheetHeader className="border-b pb-3">
          <SheetTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-5 w-5 text-emerald-500" />
            <span>{t('inventory.movementsPage.drawer.title', 'Immutable Ledger Movement Audit')}</span>
          </SheetTitle>
          <SheetDescription className="text-xs">
            {detail
              ? t('stockBalance.ledger.entryHeaderSubtitle', {
                  txNumber: detail.transactionNumber,
                  id: detail.id,
                  date: formatLocaleDateTime(detail.transactionDate, i18n.language),
                })
              : t('inventory.movementsPage.drawer.subtitle', 'Inspect movement lineage, physical coordinates, and counterparty legs.')}
          </SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <div className="flex flex-1 items-center justify-center py-12 text-sm text-muted-foreground gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{t('inventory.movementsPage.loading', 'Loading movement audit record...')}</span>
          </div>
        ) : error ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {error instanceof Error
                ? error.message
                : t('stockBalance.ledger.loadError', 'Failed to load movement details')}
            </span>
          </div>
        ) : detail ? (
          <div className="flex-1 space-y-4 text-sm">
            {/* Immutability Equation Banner */}
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                <Lock className="h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold">
                    {t('inventory.movementsPage.drawer.immutableVerified', 'Append-Only Ledger Equation Verified')}
                  </div>
                  <div className="font-mono text-[11px] opacity-90" dir="ltr">
                    {fmtNum(detail.quantityBefore)}{' '}
                    {detail.direction === 'IN'
                      ? `+ ${fmtNum(detail.quantityIn)}`
                      : `- ${fmtNum(detail.quantityOut)}`}{' '}
                    = {fmtNum(detail.quantityAfter)}
                  </div>
                </div>
              </div>
              {mathValid && (
                <Badge className="bg-emerald-600 text-white text-[10px]">
                  <CheckCircle2 className="h-3 w-3 me-1" />
                  {t('inventory.movementsPage.drawer.balanced', 'Balanced')}
                </Badge>
              )}
            </div>

            {/* Movement & Valuation Summary */}
            <div className="rounded-lg border bg-muted/30 p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-base">{detail.itemName}</div>
                  <div className="font-mono text-xs text-muted-foreground">
                    {detail.inventoryCode} • {detail.sku}
                  </div>
                </div>
                <div className="text-end font-mono">
                  {detail.direction === 'IN' ? (
                    <span className="inline-flex items-center text-lg font-bold text-emerald-500">
                      <ArrowUpRight className="h-4 w-4 me-0.5" />
                      +{fmtNum(detail.quantityIn)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center text-lg font-bold text-rose-500">
                      <ArrowDownLeft className="h-4 w-4 me-0.5" />
                      -{fmtNum(detail.quantityOut)}
                    </span>
                  )}
                  {detail.stockUomCode && (
                    <div className="text-[11px] text-muted-foreground">{detail.stockUomCode}</div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t text-xs">
                <div>
                  <span className="text-muted-foreground">{t('inventory.movementsPage.type', 'Type')}:</span>{' '}
                  <span className="font-medium">
                    {t(`inventory.movementsPage.types.${detail.transactionType}`, detail.transactionType)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">{t('inventory.movementsPage.status', 'Stock Status')}:</span>{' '}
                  <Badge variant="outline" className="text-[10px]">
                    {t(`stockBalance.statuses.${detail.stockStatus}`, detail.stockStatus)}
                  </Badge>
                </div>
                {canViewCost && detail.unitCost && (
                  <>
                    <div>
                      <span className="text-muted-foreground">{t('inventory.movementsPage.drawer.unitCost', 'Unit Cost')}:</span>{' '}
                      <span className="font-mono font-semibold">{fmtNum(detail.unitCost)}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">{t('inventory.movementsPage.drawer.totalCost', 'Total Valuation')}:</span>{' '}
                      <span className="font-mono font-semibold">{detail.totalCost ? fmtNum(detail.totalCost) : '—'}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Physical Coordinates & Tracking */}
            <div className="rounded-lg border p-3.5 space-y-2 text-xs">
              <div className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                {t('inventory.movementsPage.drawer.dimensions', 'Physical Coordinates & Lot Traceability')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">{t('inventory.movementsPage.warehouse', 'Warehouse')}:</span>
                  <span className="font-medium">{detail.warehouseName}</span>
                  {detail.isVirtualTransit && (
                    <Badge className="bg-blue-500/15 text-blue-500 text-[10px] px-1 py-0">
                      {t('stockBalance.ledger.transitBadge', 'Transit')}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">{t('inventory.movementsPage.drawer.bin', 'Bin Location')}:</span>
                  <span className="font-mono">{detail.locationCode || t('inventory.movementsPage.drawer.generalBin', 'General / Unspecified')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">{t('inventory.movementsPage.drawer.batch', 'Batch / Lot')}:</span>
                  <span className="font-mono">{detail.batchNumber || '—'}</span>
                </div>
                {detail.batchExpiryDate && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">{t('inventory.movementsPage.drawer.expiry', 'Expiry')}:</span>
                    <span className="font-mono">{formatLocaleDate(detail.batchExpiryDate, i18n.language)}</span>
                  </div>
                )}
              </div>

              {detail.serialNumbers.length > 0 && (
                <div className="pt-2 border-t space-y-1.5">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Barcode className="h-3.5 w-3.5" />
                    <span>
                      {t('inventory.movementsPage.drawer.serials', {
                        defaultValue: 'Tracked Serial Numbers ({{count}})',
                        count: detail.serialNumbers.length,
                      })}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.serialNumbers.map((sn) => (
                      <Badge key={sn.id} variant="secondary" className="font-mono text-[10px]">
                        {sn.serialNumber} ({t(`stockBalance.serialStatuses.${sn.status}`, sn.status)})
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 011 Transfer & Virtual Transit Context */}
            {detail.transferContext && (
              <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-semibold text-blue-600 dark:text-blue-300">
                    <Truck className="h-4 w-4" />
                    <span>{t('inventory.movementsPage.drawer.transferContext', 'Inter-Warehouse Transfer Lifecycle')}</span>
                  </div>
                  <Link
                    to="/inventory/transfers/$transferId"
                    params={{ transferId: detail.transferContext.transferId }}
                    className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                  >
                    <span>{detail.transferContext.transferNumber}</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <span className="text-muted-foreground">{t('stockBalance.ledger.routeLabel', 'Route:')}</span>{' '}
                    <span className="font-medium">
                      {detail.transferContext.sourceWarehouseName} → {detail.transferContext.destinationWarehouseName}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t('stockBalance.ledger.transferStatusLabel', 'Transfer Status:')}</span>{' '}
                    <Badge variant="outline" className="text-[10px]">{detail.transferContext.transferStatus}</Badge>
                  </div>
                  {detail.transferContext.dispatchNumber && (
                    <div>
                      <span className="text-muted-foreground">{t('stockBalance.ledger.dispatchNumberLabel', 'Dispatch #:')}</span>{' '}
                      <span className="font-mono">{detail.transferContext.dispatchNumber}</span>
                    </div>
                  )}
                  {detail.transferContext.receiptNumber && (
                    <div>
                      <span className="text-muted-foreground">{t('stockBalance.ledger.receiptNumberLabel', 'Receipt #:')}</span>{' '}
                      <span className="font-mono">{detail.transferContext.receiptNumber}</span>
                    </div>
                  )}
                  {detail.transferContext.carrierName && (
                    <div>
                      <span className="text-muted-foreground">{t('stockBalance.ledger.carrierLabel', 'Carrier:')}</span>{' '}
                      <span>{detail.transferContext.carrierName}</span>
                    </div>
                  )}
                  {detail.transferContext.vehicleNumber && (
                    <div>
                      <span className="text-muted-foreground">{t('stockBalance.ledger.vehicleLabel', 'Vehicle:')}</span>{' '}
                      <span className="font-mono">{detail.transferContext.vehicleNumber}</span>
                    </div>
                  )}
                  {detail.transferContext.trackingNumber && (
                    <div className="col-span-2">
                      <span className="text-muted-foreground">{t('stockBalance.ledger.trackingLabel', 'Tracking #:')}</span>{' '}
                      <span className="font-mono">{detail.transferContext.trackingNumber}</span>
                    </div>
                  )}
                </div>
                {detail.transferContext.exceptionId && (
                  <div className="pt-2 border-t border-blue-500/20 flex items-center justify-between">
                    <span className="text-amber-600 dark:text-amber-300 font-medium">
                      {t('stockBalance.ledger.exceptionSummary', {
                        number: detail.transferContext.exceptionNumber,
                        category: detail.transferContext.exceptionCategory,
                        status: detail.transferContext.exceptionStatus,
                      })}
                    </span>
                    <Link
                      to="/inventory/transfers/exceptions/$exceptionId"
                      params={{ exceptionId: detail.transferContext.exceptionId }}
                      className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                    >
                      <span>{t('inventory.movementsPage.drawer.viewException', 'Inspect Case')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Sibling / Paired Counterparty Legs */}
            {detail.siblingEntries.length > 1 && (
              <div className="rounded-lg border p-3.5 space-y-2 text-xs">
                <div className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                  {t('inventory.movementsPage.drawer.pairedLegs', 'Paired Transaction Legs ({{count}})', {
                    count: detail.siblingEntries.length,
                  })}
                </div>
                <div className="space-y-1.5">
                  {detail.siblingEntries.map((leg) => {
                    const isCurrent = leg.id === detail.id;
                    const legQty = leg.direction === 'IN' ? `+${fmtNum(leg.quantityIn, 2)}` : `-${fmtNum(leg.quantityOut, 2)}`;
                    return (
                      <div
                        key={leg.id}
                        className={`flex items-center justify-between rounded px-2.5 py-1.5 border ${
                          isCurrent ? 'border-primary/50 bg-primary/5' : 'bg-muted/20'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium">{leg.warehouseName}</span>
                          {leg.isVirtualTransit && (
                            <Badge className="bg-blue-500/15 text-blue-500 text-[9px] px-1 py-0">
                              {t('stockBalance.ledger.transitBadge', 'Transit')}
                            </Badge>
                          )}
                          <Badge variant="outline" className="text-[9px] px-1 py-0">
                            {t(`stockBalance.statuses.${leg.stockStatus}`, leg.stockStatus)}
                          </Badge>
                          {leg.locationCode && <span className="font-mono text-[10px] text-muted-foreground">{leg.locationCode}</span>}
                        </div>
                        <div className="font-mono font-semibold flex items-center gap-2">
                          <span className={leg.direction === 'IN' ? 'text-emerald-500' : 'text-rose-500'}>
                            {legQty}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            ({fmtNum(leg.quantityBefore, 0)}→{fmtNum(leg.quantityAfter, 0)})
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Source Document & Reversal Chain */}
            {(detail.sourceDocument || detail.reversedTransaction || detail.reversedByTransaction) && (
              <div className="rounded-lg border p-3.5 space-y-1.5 text-xs">
                <div className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                  {t('inventory.movementsPage.drawer.documentLinks', 'Document & Reversal Lineage')}
                </div>
                {detail.sourceDocument && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{detail.sourceDocument.entityType}:</span>
                    {detail.sourceDocument.routePath ? (
                      <Link
                        to={detail.sourceDocument.routePath as any}
                        className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                      >
                        <span>{detail.sourceDocument.documentNumber}</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    ) : (
                      <span className="font-mono">{detail.sourceDocument.documentNumber}</span>
                    )}
                  </div>
                )}
                {detail.reversedTransaction && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{t('stockBalance.ledger.reversesOriginalLabel', 'Reverses Original Tx:')}</span>
                    <span className="font-mono">{detail.reversedTransaction.transactionNumber}</span>
                  </div>
                )}
                {detail.reversedByTransaction && (
                  <div className="flex items-center justify-between text-purple-600 dark:text-purple-300">
                    <span>{t('stockBalance.ledger.reversedByLabel', 'Reversed By:')}</span>
                    <span className="font-mono font-semibold">{detail.reversedByTransaction.transactionNumber}</span>
                  </div>
                )}
              </div>
            )}

            {/* Actor Trail & Notes */}
            <div className="rounded-lg border p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                <UserCheck className="h-3.5 w-3.5" />
                <span>{t('inventory.movementsPage.drawer.actorTrail', 'Accountability & Audit Metadata')}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {detail.actors.createdBy && (
                  <div>
                    <span className="text-muted-foreground">{t('stockBalance.ledger.createdByLabel', 'Created By:')}</span> {detail.actors.createdBy}
                  </div>
                )}
                {detail.actors.postedBy && (
                  <div>
                    <span className="text-muted-foreground">{t('stockBalance.ledger.postedByLabel', 'Posted By:')}</span> {detail.actors.postedBy}
                  </div>
                )}
                {detail.actors.approvedBy && (
                  <div>
                    <span className="text-muted-foreground">{t('stockBalance.ledger.approvedByLabel', 'Approved By:')}</span> {detail.actors.approvedBy}
                  </div>
                )}
                {detail.idempotencyKey && (
                  <div className="col-span-2 font-mono text-[11px] text-muted-foreground truncate">
                    {t('stockBalance.ledger.idempotencyLabel', { key: detail.idempotencyKey })}
                  </div>
                )}
              </div>
              {(detail.notes || detail.lineNotes) && (
                <div className="pt-1.5 border-t text-muted-foreground">
                  {detail.notes && <div>{detail.notes}</div>}
                  {detail.lineNotes && detail.lineNotes !== detail.notes && (
                    <div className="italic mt-0.5">{detail.lineNotes}</div>
                  )}
                </div>
              )}
            </div>

            {detail.reversalBlockedReason && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{detail.reversalBlockedReason}</span>
              </div>
            )}
          </div>
        ) : null}

        <SheetFooter className="border-t pt-3 flex-row justify-between gap-2 sm:justify-between">
          {detail && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  onReconstruct({
                    inventoryItemId: detail.inventoryItemId,
                    warehouseId: detail.warehouseId,
                    locationId: detail.locationId,
                    batchId: detail.batchId,
                    stockStatus: detail.stockStatus as StockStatus,
                    inventoryCode: detail.inventoryCode,
                    itemName: detail.itemName,
                    warehouseName: detail.warehouseName,
                    locationCode: detail.locationCode,
                    batchNumber: detail.batchNumber,
                    timestamp: detail.transactionDate,
                  })
                }
              >
                <History className="h-4 w-4 me-1.5" />
                {t('inventory.movementsPage.drawer.reconstructBtn', 'Reconstruct At Time')}
              </Button>

              {canReversePermission && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!detail.canReverse}
                  title={detail.reversalBlockedReason ?? undefined}
                  onClick={() =>
                    onRequestReversal({
                      id: detail.transactionId,
                      transactionNumber: detail.transactionNumber,
                      transactionType: detail.transactionType,
                      warehouseName: detail.warehouseName,
                    })
                  }
                  className="border-amber-500/50 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                >
                  <RotateCcw className="h-4 w-4 me-1.5" />
                  {t('inventory.movementsPage.drawer.reverseBtn', 'Reverse Transaction')}
                </Button>
              )}
            </>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
