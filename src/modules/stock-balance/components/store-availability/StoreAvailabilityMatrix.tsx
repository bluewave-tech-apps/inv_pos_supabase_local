/**
 * Store Availability Matrix Component
 * Feature: 007-stock-balance-engine (US2 / T019)
 */

import React, { useState } from 'react';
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
import type { ItemStoreAvailability } from '../../types/stock-balance.types';

interface StoreAvailabilityMatrixProps {
  items: ItemStoreAvailability[];
  storeName?: string;
  onSelectWarehouseBreakdown?: (item: ItemStoreAvailability) => void;
}

export function StoreAvailabilityMatrix({
  items,
  storeName,
  onSelectWarehouseBreakdown,
}: StoreAvailabilityMatrixProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredItems = items.filter(
    (item) =>
      item.inventoryCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.stockUomName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
          <Input
            placeholder="Search items by code or UOM..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>
        <div className="text-xs text-muted-foreground">
          Showing <span className="font-semibold">{filteredItems.length}</span> items
        </div>
      </div>

      {/* Sellable Matrix Table */}
      <div className="border rounded-lg overflow-hidden bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Inventory Code</TableHead>
              <TableHead>Stock UOM</TableHead>
              <TableHead className="text-right">Total Available</TableHead>
              <TableHead className="text-right">Physical On-Hand</TableHead>
              <TableHead className="text-right">Reserved</TableHead>
              <TableHead>Assigned Warehouses</TableHead>
              <TableHead className="text-center w-24">Routing</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground text-sm">
                  <div className="flex flex-col items-center justify-center gap-1">
                    <Layers className="w-6 h-6 text-muted-foreground/60" />
                    <p>No inventory items found matching filter.</p>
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
                  <TableCell className="text-right">
                    <span
                      className={`text-xs font-bold ${
                        parseFloat(item.totalStoreAvailable) > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {parseFloat(item.totalStoreAvailable).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 4,
                      })}
                    </span>
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {parseFloat(item.totalStoreOnHand).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 4,
                    })}
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground">
                    {parseFloat(item.totalStoreReserved).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 4,
                    })}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {item.warehouseBreakdown?.map((wh) => (
                        <Badge
                          key={wh.warehouseId}
                          variant="secondary"
                          className="text-[10px] px-1.5 py-0.5"
                          title={`Priority ${wh.priority} | ${wh.quantityAvailable} available`}
                        >
                          <WarehouseIcon className="w-3 h-3 mr-1" />
                          {wh.warehouseCode}: {parseFloat(wh.quantityAvailable).toFixed(0)}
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
                      <Eye className="w-3.5 h-3.5 mr-1" />
                      Details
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

