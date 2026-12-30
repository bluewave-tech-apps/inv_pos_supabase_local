/**
 * Warehouse Routing Breakdown Drawer / Detail Dialog
 * Feature: 007-stock-balance-engine (US2 / T020)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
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
import { Warehouse } from 'lucide-react';
import { formatLocaleNumber } from '@/lib/i18n/format';
import type { ItemStoreAvailability } from '../../types/stock-balance.types';

interface WarehouseRoutingBreakdownProps {
  item: ItemStoreAvailability | null;
  isOpen: boolean;
  onClose: () => void;
  storeName?: string;
}

export function WarehouseRoutingBreakdown({
  item,
  isOpen,
  onClose,
  storeName,
}: WarehouseRoutingBreakdownProps) {
  const { t, i18n } = useTranslation();
  if (!item) return null;

  const totalAvailableNum = parseFloat(item.totalStoreAvailable) || 1;
  const fmtQty = (val: string | number, minFrac = 2, maxFrac = 2) => {
    const num = typeof val === 'string' ? parseFloat(val) : val;
    if (!Number.isFinite(num)) return formatLocaleNumber(0, i18n.language);
    return formatLocaleNumber(num, i18n.language, {
      minimumFractionDigits: minFrac,
      maximumFractionDigits: maxFrac,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Warehouse className="w-5 h-5 text-primary" />
            <DialogTitle>
              {t('stockBalance.storeAvailability.routingModal.title', 'Warehouse Routing Breakdown')}
            </DialogTitle>
          </div>
          <DialogDescription>
            {t(
              'stockBalance.storeAvailability.routingModal.descriptionBefore',
              'Multi-warehouse sellable inventory allocation priorities for'
            )}{' '}
            <span className="font-mono font-semibold text-foreground">{item.inventoryCode}</span>
            {storeName && (
              <>
                {' '}
                {t('stockBalance.storeAvailability.routingModal.descriptionAt', 'at')}{' '}
                <span className="font-semibold text-foreground">{storeName}</span>
              </>
            )}
            .
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Item High-Level Metric Tiles */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 bg-muted/40 rounded-lg border">
              <span className="text-[11px] text-muted-foreground uppercase font-medium">
                {t('stockBalance.storeAvailability.routingModal.totalSellable', 'Total Available')}
              </span>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                {fmtQty(item.totalStoreAvailable, 2, 4)}
              </p>
            </div>

            <div className="p-3 bg-muted/40 rounded-lg border">
              <span className="text-[11px] text-muted-foreground uppercase font-medium">
                {t('stockBalance.storeAvailability.routingModal.physicalOnHand', 'Physical On-Hand')}
              </span>
              <p className="text-xl font-bold text-foreground">
                {fmtQty(item.totalStoreOnHand, 2, 4)}
              </p>
            </div>

            <div className="p-3 bg-muted/40 rounded-lg border">
              <span className="text-[11px] text-muted-foreground uppercase font-medium">
                {t('stockBalance.storeAvailability.routingModal.reservedQty', 'Reserved Quantity')}
              </span>
              <p className="text-xl font-bold text-muted-foreground">
                {fmtQty(item.totalStoreReserved, 2, 4)}
              </p>
            </div>
          </div>

          {/* Breakdown Table */}
          <div className="border rounded-md overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-20">
                    {t('stockBalance.storeAvailability.routingModal.priorityColumn', 'Priority')}
                  </TableHead>
                  <TableHead>
                    {t('stockBalance.storeAvailability.routingModal.warehouseColumn', 'Warehouse')}
                  </TableHead>
                  <TableHead className="text-end">
                    {t('stockBalance.storeAvailability.routingModal.onHandColumn', 'On-Hand')}
                  </TableHead>
                  <TableHead className="text-end">
                    {t('stockBalance.storeAvailability.routingModal.reservedColumn', 'Reserved')}
                  </TableHead>
                  <TableHead className="text-end">
                    {t('stockBalance.storeAvailability.routingModal.availableColumn', 'Available')}
                  </TableHead>
                  <TableHead className="text-end w-24">
                    {t('stockBalance.storeAvailability.routingModal.shareColumn', 'Share')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {item.warehouseBreakdown?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-6 text-muted-foreground text-xs">
                      {t(
                        'stockBalance.storeAvailability.routingModal.noSources',
                        'No active warehouse balances contributing stock.'
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  item.warehouseBreakdown?.map((wh) => {
                    const whAvail = parseFloat(wh.quantityAvailable);
                    const sharePercent =
                      totalAvailableNum > 0
                        ? formatLocaleNumber((whAvail / totalAvailableNum) * 100, i18n.language, {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          })
                        : formatLocaleNumber(0, i18n.language, {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          });

                    return (
                      <TableRow key={wh.warehouseId} className="hover:bg-muted/30">
                        <TableCell>
                          <Badge variant="outline" className="text-xs font-mono">
                            #{formatLocaleNumber(wh.priority, i18n.language)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs">
                            <span className="font-medium text-foreground">{wh.warehouseName}</span>
                            <span className="text-muted-foreground ms-1.5 font-mono">
                              ({wh.warehouseCode})
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-end text-xs">
                          {fmtQty(wh.quantityOnHand)}
                        </TableCell>
                        <TableCell className="text-end text-xs text-muted-foreground">
                          {fmtQty(wh.quantityReserved)}
                        </TableCell>
                        <TableCell className="text-end text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {fmtQty(whAvail)}
                        </TableCell>
                        <TableCell className="text-end text-xs text-muted-foreground">
                          {sharePercent}%
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('stockBalance.storeAvailability.routingModal.close', 'Close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

