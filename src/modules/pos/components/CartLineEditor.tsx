import React from 'react';
import { Trash2, Minus, Plus, Percent, DollarSign, Warehouse } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { usePOSCartStore, type POSCartItem } from '../stores/pos-cart.store';

export interface CartWarehouseOption {
  warehouseId: string;
  warehouseName: string;
  warehouseCode?: string;
}

export interface CartLineEditorProps {
  item: POSCartItem;
  defaultWarehouseId: string;
  warehouses?: CartWarehouseOption[];
  allowDiscounts?: boolean;
  onRequestOverride?: (item: POSCartItem, mode: 'MANUAL_DISCOUNT' | 'PRICE_OVERRIDE') => void;
}

export function CartLineEditor({
  item,
  defaultWarehouseId,
  warehouses = [],
  allowDiscounts = true,
  onRequestOverride,
}: CartLineEditorProps) {
  const { updateItemQuantity, updateItemWarehouse, removeItem } = usePOSCartStore();
  const qtyNum = Number(item.quantity);

  return (
    <div className="rounded-lg border bg-card p-3 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm truncate">{item.name}</span>
            {item.isManualPriceOverride && (
              <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-600">
                Override
              </Badge>
            )}
          </div>
          <p className="text-xs font-mono text-muted-foreground">
            {item.sku} · Unit ${Number(item.unitPrice).toFixed(2)} / {item.unitSymbol}
          </p>
        </div>

        <div className="text-right shrink-0">
          <p className="font-semibold text-sm tabular-nums">${Number(item.lineTotal).toFixed(2)}</p>
          {Number(item.discountAmount) > 0 && (
            <p className="text-[11px] text-emerald-600 tabular-nums">
              -${Number(item.discountAmount).toFixed(2)} disc
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-7 w-7"
            onClick={() =>
              qtyNum > 1
                ? updateItemQuantity(item.inventoryItemId, (qtyNum - 1).toFixed(4))
                : removeItem(item.inventoryItemId)
            }
          >
            <Minus className="h-3 w-3" />
          </Button>
          <Input
            type="number"
            min="0.0001"
            step="1"
            value={Number(item.quantity)}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (val > 0) updateItemQuantity(item.inventoryItemId, val.toFixed(4));
            }}
            className="h-7 w-16 text-center text-xs tabular-nums"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-7 w-7"
            onClick={() => updateItemQuantity(item.inventoryItemId, (qtyNum + 1).toFixed(4))}
          >
            <Plus className="h-3 w-3" />
          </Button>
        </div>

        {warehouses.length > 0 && (
          <Select
            value={item.warehouseId || defaultWarehouseId}
            onValueChange={(val) => updateItemWarehouse(item.inventoryItemId, val)}
          >
            <SelectTrigger className="h-7 w-[150px] text-xs">
              <Warehouse className="h-3 w-3 mr-1 shrink-0" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {warehouses.map((w) => (
                <SelectItem key={w.warehouseId} value={w.warehouseId}>
                  {w.warehouseCode ? `${w.warehouseCode} - ` : ''}
                  {w.warehouseName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <div className="flex items-center gap-1">
          {allowDiscounts && onRequestOverride && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => onRequestOverride(item, 'MANUAL_DISCOUNT')}
              title="Apply / Request Discount"
            >
              <Percent className="h-3 w-3 mr-1" />
              Disc
            </Button>
          )}
          {onRequestOverride && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => onRequestOverride(item, 'PRICE_OVERRIDE')}
              title="Price Override"
            >
              <DollarSign className="h-3 w-3 mr-1" />
              Price
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            onClick={() => removeItem(item.inventoryItemId)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}

