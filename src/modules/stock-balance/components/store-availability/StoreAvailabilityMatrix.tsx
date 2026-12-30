/**
 * Store Availability Matrix Component
 * Feature: 007-stock-balance-engine (US2 / T019)
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { Input } from '@/components/ui/input';
import { Eye, Layers, Search, Warehouse as WarehouseIcon } from 'lucide-react';
import { formatLocaleNumber } from '@/lib/i18n/format';
import type { ItemStoreAvailability } from '../../types/stock-balance.types';

interface StoreAvailabilityMatrixProps {
  items: ItemStoreAvailability[];
  storeName?: string;
  onSelectWarehouseBreakdown?: (item: ItemStoreAvailability) => void;
}

export function StoreAvailabilityMatrix({
  items,
  onSelectWarehouseBreakdown,
}: StoreAvailabilityMatrixProps) {
  const { t, i18n } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');

  const filteredItems = items.filter(
    (item) =>
      item.inventoryCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.stockUomName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const fmtQty = (val: string | number, minFrac = 2, maxFrac = 4) => {
    const num = typeof val === 'string' ? parseFloat(val) : val;
    if (!Number.isFinite(num)) return formatLocaleNumber(0, i18n.language);
    return formatLocaleNumber(num, i18n.language, {
      minimumFractionDigits: minFrac,
      maximumFractionDigits: maxFrac,
    });
  };

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute start-3 top-2.5 text-muted-foreground" />
          <Input
            placeholder={t(
              'stockBalance.storeAvailability.matrix.searchPlaceholder',
              'Search items by code or UOM...'
            )}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="ps-9 h-9 text-xs"
          />
        </div>
        <div className="text-xs text-muted-foreground">
          {t('stockBalance.storeAvailability.matrix.showingCount', {
            count: formatLocaleNumber(filteredItems.length, i18n.language),
          })}
        </div>
      </div>

      {/* Sellable Matrix Table */}
      <div className="border rounded-lg overflow-hidden bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('stockBalance.storeAvailability.matrix.itemColumn', 'Inventory Code')}</TableHead>
              <TableHead>{t('stockBalance.storeAvailability.matrix.uomColumn', 'Stock UOM')}</TableHead>
              <TableHead className="text-end">
                {t('stockBalance.storeAvailability.matrix.sellableAtp', 'Total Available')}
              </TableHead>
              <TableHead className="text-end">
                {t('stockBalance.storeAvailability.matrix.totalOnHand', 'Physical On-Hand')}
              </TableHead>
              <TableHead className="text-end">
                {t('stockBalance.storeAvailability.matrix.totalReserved', 'Reserved')}
              </TableHead>
              <TableHead>
                {t('stockBalance.storeAvailability.matrix.routingSources', 'Assigned Warehouses')}
              </TableHead>
              <TableHead className="text-center w-24">
                {t('stockBalance.storeAvailability.matrix.actions', 'Routing')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground text-sm">
                  <div className="flex flex-col items-center justify-center gap-1">
                    <Layers className="w-6 h-6 text-muted-foreground/60" />
                    <p>
                      {t(
                        'stockBalance.storeAvailability.matrix.emptyTitle',
                        'No inventory items found matching filter.'
                      )}
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              filteredItems.map((item) => (
                <TableRow key={item.inventoryItemId} className="hover:bg-muted/30">
                  <TableCell className="font-mono font-medium text-xs">
                    {item.inventoryCode}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {item.stockUomName}
                  </TableCell>
                  <TableCell className="text-end">
                    <span
                      className={`text-xs font-bold ${
                        parseFloat(item.totalStoreAvailable) > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {fmtQty(item.totalStoreAvailable)}
                    </span>
                  </TableCell>
                  <TableCell className="text-end text-xs">
                    {fmtQty(item.totalStoreOnHand)}
                  </TableCell>
                  <TableCell className="text-end text-xs text-muted-foreground">
                    {fmtQty(item.totalStoreReserved)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {item.warehouseBreakdown?.map((wh) => (
                        <Badge
                          key={wh.warehouseId}
                          variant="secondary"
                          className="text-[10px] px-1.5 py-0.5"
                          title={t('stockBalance.storeAvailability.matrix.routingBadgeTitle', {
                            priority: formatLocaleNumber(wh.priority, i18n.language),
                            available: fmtQty(wh.quantityAvailable, 0, 2),
                          })}
                        >
                          <WarehouseIcon className="w-3 h-3 me-1" />
                          {wh.warehouseCode}: {fmtQty(wh.quantityAvailable, 0, 0)}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-center">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => onSelectWarehouseBreakdown?.(item)}
                    >
                      <Eye className="w-3.5 h-3.5 me-1" />
                      {t('stockBalance.storeAvailability.matrix.viewBreakdown', 'Details')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

