/**
 * Granular Stock Dimensions Detail Modal
 * Feature: 007-stock-balance-engine (US9 / T063)
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber } from '@/lib/i18n/format';
import {
  Layers,
  MapPin,
  Calendar,
  Hash,
  ArrowRightLeft,
  Loader2,
  Gauge,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type {
  StockBalanceDTO,
  StockBalanceDimensionsDTO,
} from '../../types/stock-balance.types';
import { formatStockQuantity } from './StockBalanceTable';

interface StockDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  balance: StockBalanceDTO | null;
  locations?: StockBalanceDimensionsDTO['locations'];
  batches?: StockBalanceDimensionsDTO['batches'];
  serials?: StockBalanceDimensionsDTO['serials'];
  reorderPolicy?: StockBalanceDimensionsDTO['reorderPolicy'];
  isLoadingDimensions?: boolean;
  onRelocate?: (balance: StockBalanceDTO) => void;
}

export function StockDetailModal({
  isOpen,
  onClose,
  balance,
  locations = [],
  batches = [],
  serials = [],
  reorderPolicy = null,
  isLoadingDimensions = false,
  onRelocate,
}: StockDetailModalProps) {
  const { t, i18n } = useTranslation();
  const [activeTab, setActiveTab] = useState<'locations' | 'batches' | 'serials'>('locations');

  if (!balance) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90dvh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" />
            <DialogTitle>{t('stockBalance.detail.title', 'Stock Dimensions & Traceability')}</DialogTitle>
          </div>
          <DialogDescription>
            {t(
              'stockBalance.detail.description',
              'Multi-dimensional physical inventory tracking by bin location, lot batch, and serial number.'
            )}
          </DialogDescription>
        </DialogHeader>

        {/* Item & Warehouse Header Summary */}
        <div className="rounded-lg border bg-muted/40 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-lg font-bold">{balance.itemName}</div>
              <div className="text-xs text-muted-foreground font-mono">
                {balance.inventoryCode} • {t('stockBalance.comboboxes.skuLabel', { sku: balance.sku })}
              </div>
            </div>
            <div className="text-start sm:text-end">
              <span className="text-sm font-semibold">{balance.warehouseName}</span>
              <span className="text-xs text-muted-foreground block font-mono">
                {balance.warehouseCode}
                {balance.branchName ? ` • ${balance.branchName}` : ''}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="bg-card border rounded p-2 text-center">
              <span className="text-xs text-muted-foreground block">
                {t('stockBalance.table.onHand', 'On Hand')}
              </span>
              <span className="text-base font-bold font-mono">
                {formatStockQuantity(balance.quantityOnHand, i18n.language)}{' '}
                <span className="text-xs font-normal text-muted-foreground">{balance.stockUomName}</span>
              </span>
            </div>
            <div className="bg-card border rounded p-2 text-center">
              <span className="text-xs text-muted-foreground block">
                {t('stockBalance.table.reserved', 'Reserved')}
              </span>
              <span className="text-base font-bold font-mono text-amber-600">
                {formatStockQuantity(balance.quantityReserved, i18n.language)}{' '}
                <span className="text-xs font-normal text-muted-foreground">{balance.stockUomName}</span>
              </span>
            </div>
            <div className="bg-card border rounded p-2 text-center">
              <span className="text-xs text-muted-foreground block">
                {t('stockBalance.table.available', 'Sellable Available')}
              </span>
              <span className="text-base font-bold font-mono text-emerald-600">
                {formatStockQuantity(balance.quantityAvailable, i18n.language)}{' '}
                <span className="text-xs font-normal text-muted-foreground">{balance.stockUomName}</span>
              </span>
            </div>
          </div>

          {reorderPolicy && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
                <Gauge className="w-3.5 h-3.5 text-primary" />
                {t('stockBalance.detail.reorderPolicy', 'Reorder Policy')} (
                {t(`stockBalance.planningMethods.${reorderPolicy.planningMethod}`, reorderPolicy.planningMethod)})
              </span>
              <div className="flex items-center gap-4 font-mono">
                <span>
                  {t('stockBalance.detail.minStock', 'Min Stock')}:{' '}
                  <strong>{formatStockQuantity(reorderPolicy.minStock, i18n.language)}</strong>
                </span>
                <span>
                  {t('stockBalance.detail.reorderPoint', 'Reorder Point')}:{' '}
                  <strong className="text-amber-600 dark:text-amber-400">
                    {formatStockQuantity(reorderPolicy.reorderPoint, i18n.language)}
                  </strong>
                </span>
                <span>
                  {t('stockBalance.detail.maxStock', 'Max Stock')}:{' '}
                  <strong>{formatStockQuantity(reorderPolicy.maxStock, i18n.language)}</strong>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Tab Controls */}
        <div className="flex border-b gap-4 text-sm font-medium">
          <button
            type="button"
            className={`pb-2 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'locations'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('locations')}
          >
            <MapPin className="w-4 h-4" />
            {t('stockBalance.detail.binLocations', 'Bin Locations')} (
            {formatLocaleNumber(locations.length || (balance.locationCode ? 1 : 0), i18n.language)})
          </button>

          <button
            type="button"
            className={`pb-2 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'batches'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('batches')}
          >
            <Calendar className="w-4 h-4" />
            {t('stockBalance.detail.batchesLots', 'Batches & Lots')} (
            {formatLocaleNumber(batches.length || (balance.batchNumber ? 1 : 0), i18n.language)})
          </button>

          <button
            type="button"
            className={`pb-2 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'serials'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('serials')}
          >
            <Hash className="w-4 h-4" />
            {t('stockBalance.detail.serialNumbers', 'Serial Numbers')} (
            {formatLocaleNumber(serials.length, i18n.language)})
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto min-h-[220px]">
          {isLoadingDimensions ? (
            <div className="flex items-center justify-center h-48 gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span>
                {t(
                  'stockBalance.detail.loadingDimensions',
                  'Loading bin locations, batches, and serial traceability...'
                )}
              </span>
            </div>
          ) : (
            <>
              {activeTab === 'locations' && (
                <div className="border rounded-md overflow-hidden bg-card">
                  <Table>
                    <TableHeader>
                      <TableRow className="text-xs">
                        <TableHead>{t('stockBalance.grid.binLabel', 'Bin Location')}</TableHead>
                        <TableHead className="text-end">
                          {t('stockBalance.table.onHand', 'On Hand')}
                        </TableHead>
                        <TableHead className="text-end">
                          {t('stockBalance.table.reserved', 'Reserved')}
                        </TableHead>
                        <TableHead className="text-end">
                          {t('stockBalance.table.available', 'Available')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {locations.length > 0 ? (
                        locations.map((loc) => (
                          <TableRow key={loc.locationId} className="text-xs">
                            <TableCell>
                              <div className="font-semibold font-mono">{loc.locationCode}</div>
                              {loc.locationName && (
                                <div className="text-muted-foreground text-[11px]">
                                  {loc.locationName}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-end font-mono font-medium">
                              {formatStockQuantity(loc.quantityOnHand, i18n.language)}
                            </TableCell>
                            <TableCell className="text-end font-mono text-amber-600">
                              {formatStockQuantity(loc.quantityReserved, i18n.language)}
                            </TableCell>
                            <TableCell className="text-end font-mono text-emerald-600 font-bold">
                              {formatStockQuantity(loc.quantityAvailable, i18n.language)}
                            </TableCell>
                          </TableRow>
                        ))
                      ) : balance.locationCode ? (
                        <TableRow className="text-xs">
                          <TableCell className="font-semibold font-mono">
                            {balance.locationCode}
                          </TableCell>
                          <TableCell className="text-end font-mono font-medium">
                            {formatStockQuantity(balance.quantityOnHand, i18n.language)}
                          </TableCell>
                          <TableCell className="text-end font-mono text-amber-600">
                            {formatStockQuantity(balance.quantityReserved, i18n.language)}
                          </TableCell>
                          <TableCell className="text-end font-mono text-emerald-600 font-bold">
                            {formatStockQuantity(balance.quantityAvailable, i18n.language)}
                          </TableCell>
                        </TableRow>
                      ) : (
                        <TableRow>
                          <TableCell
                            colSpan={4}
                            className="text-center py-6 text-muted-foreground text-xs"
                          >
                            {t(
                              'stockBalance.detail.noLocations',
                              'Stock is held in general warehouse area (no specific bin assigned).'
                            )}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}

              {activeTab === 'batches' && (
                <div className="border rounded-md overflow-hidden bg-card">
                  <Table>
                    <TableHeader>
                      <TableRow className="text-xs">
                        <TableHead>{t('stockBalance.table.lotBatch', 'Batch / Lot #')}</TableHead>
                        <TableHead>{t('stockBalance.detail.expiryDate', 'Expiry Date')}</TableHead>
                        <TableHead>{t('stockBalance.table.status', 'Status')}</TableHead>
                        <TableHead className="text-end">
                          {t('stockBalance.table.onHand', 'On Hand')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {batches.length > 0 ? (
                        batches.map((b) => (
                          <TableRow key={`${b.batchId}-${b.stockStatus}`} className="text-xs">
                            <TableCell className="font-mono font-medium">{b.batchNumber}</TableCell>
                            <TableCell className="text-muted-foreground">
                              {b.expiryDate ? formatLocaleDate(b.expiryDate, i18n.language) : '—'}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-xs">
                                {t(`stockBalance.statuses.${b.stockStatus}`, b.stockStatus)}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-end font-mono font-bold">
                              {formatStockQuantity(b.quantityOnHand, i18n.language)}
                            </TableCell>
                          </TableRow>
                        ))
                      ) : balance.batchNumber ? (
                        <TableRow className="text-xs">
                          <TableCell className="font-mono font-medium">
                            {balance.batchNumber}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {balance.expiryDate
                              ? formatLocaleDate(balance.expiryDate, i18n.language)
                              : '—'}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs">
                              {t(
                                `stockBalance.statuses.${balance.stockStatus}`,
                                balance.stockStatus
                              )}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-end font-mono font-bold">
                            {formatStockQuantity(balance.quantityOnHand, i18n.language)}
                          </TableCell>
                        </TableRow>
                      ) : (
                        <TableRow>
                          <TableCell
                            colSpan={4}
                            className="text-center py-6 text-muted-foreground text-xs"
                          >
                            {t(
                              'stockBalance.detail.noBatches',
                              'No batch or lot numbers tracked for this stock record.'
                            )}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}

              {activeTab === 'serials' && (
                <div className="border rounded-md overflow-hidden bg-card">
                  <Table>
                    <TableHeader>
                      <TableRow className="text-xs">
                        <TableHead>{t('stockBalance.detail.serialNumbers', 'Serial Number')}</TableHead>
                        <TableHead>{t('stockBalance.table.status', 'Status')}</TableHead>
                        <TableHead>{t('stockBalance.grid.binLabel', 'Bin Location')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {serials.length > 0 ? (
                        serials.map((s) => (
                          <TableRow key={s.id} className="text-xs">
                            <TableCell className="font-mono font-medium">
                              {s.serialNumber}
                            </TableCell>
                            <TableCell>
                              <Badge
                                className={
                                  s.status === 'IN_STOCK' || s.status === 'AVAILABLE'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                    : s.status === 'RESERVED'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                      : 'bg-muted text-muted-foreground'
                                }
                              >
                                {t(`stockBalance.serialStatuses.${s.status}`, s.status)}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-muted-foreground">
                              {s.locationCode || '—'}
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell
                            colSpan={3}
                            className="text-center py-6 text-muted-foreground text-xs"
                          >
                            {t(
                              'stockBalance.detail.noSerials',
                              'No individual serial numbers tracked for this item.'
                            )}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="pt-2 flex justify-between sm:justify-between items-center">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('stockBalance.detail.close', 'Close')}
          </Button>

          {onRelocate && (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => {
                onRelocate(balance);
                onClose();
              }}
            >
              <ArrowRightLeft className="w-3.5 h-3.5 me-1.5" />
              {t('stockBalance.detail.relocate', 'Relocate Bin Location')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
