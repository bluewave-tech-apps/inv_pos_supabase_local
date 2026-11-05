/**
 * Stock Balance Filter Drawer / Popover Component
 * Feature: 007-stock-balance-engine (US11 / T074)
 */

import React from 'react';
import { Filter, X, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useStockBalancesStore } from '../../stores/stock-balances-store';

interface StockBalanceFilterDrawerProps {
  warehouses: Array<{ id: string; name: string; warehouseCode: string }>;
  isOpen: boolean;
  onClose: () => void;
}

export function StockBalanceFilterDrawer({
  warehouses,
  isOpen,
  onClose,
}: StockBalanceFilterDrawerProps) {
  const {
    warehouseId,
    setWarehouseId,
    stockStatus,
    setStockStatus,
    outOfStockOnly,
    setOutOfStockOnly,
    lowStockOnly,
    setLowStockOnly,
    resetFilters,
  } = useStockBalancesStore();

  if (!isOpen) return null;

  return (
    <div className="rounded-lg border bg-card p-4 space-y-4 shadow-sm">
      <div className="flex items-center justify-between border-b pb-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Filter className="w-4 h-4 text-primary" />
          Filter Stock Balances
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={resetFilters} className="h-7 text-xs">
            <RotateCcw className="w-3 h-3 mr-1" />
            Reset
          </Button>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-7 w-7">
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
        {/* Warehouse Selection */}
        <div className="space-y-1.5">
          <Label className="text-xs">Warehouse Facility</Label>
          <select
            className="w-full h-8 px-2 rounded-md border text-xs bg-background"
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
          >
            <option value="ALL">All Warehouses</option>
            {warehouses.map((wh) => (
              <option key={wh.id} value={wh.id}>
                {wh.name} ({wh.warehouseCode})
              </option>
            ))}
          </select>
        </div>

        {/* Stock Status Selection */}
        <div className="space-y-1.5">
          <Label className="text-xs">Inventory Status</Label>
          <select
            className="w-full h-8 px-2 rounded-md border text-xs bg-background"
            value={stockStatus}
            onChange={(e) => setStockStatus(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            <option value="AVAILABLE">AVAILABLE (Sellable)</option>
            <option value="IN_TRANSIT">IN TRANSIT</option>
            <option value="QUARANTINED">QUARANTINED</option>
            <option value="DAMAGED">DAMAGED</option>
            <option value="EXPIRED">EXPIRED</option>
            <option value="BLOCKED">BLOCKED</option>
          </select>
        </div>

        {/* Toggles */}
        <div className="flex items-center justify-between p-2 border rounded-md">
          <span className="font-medium">Out of Stock Only</span>
          <Switch checked={outOfStockOnly} onCheckedChange={setOutOfStockOnly} />
        </div>

        <div className="flex items-center justify-between p-2 border rounded-md">
          <span className="font-medium">Low Stock Only</span>
          <Switch checked={lowStockOnly} onCheckedChange={setLowStockOnly} />
        </div>
      </div>
    </div>
  );
}

