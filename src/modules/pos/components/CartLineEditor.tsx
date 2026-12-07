import React from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, Percent, DollarSign, Warehouse } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { NumberStepperInput } from '@/components/ui/number-stepper-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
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
  const { t } = useTranslation('pos');
  const { updateItemQuantity, updateItemWarehouse, removeItem } = usePOSCartStore();
  const activeWarehouseId = item.warehouseId || defaultWarehouseId;
  const activeWarehouse = warehouses.find((w) => w.warehouseId === activeWarehouseId);
  const warehouseLabel = activeWarehouse
    ? `${activeWarehouse.warehouseCode ? `${activeWarehouse.warehouseCode} - ` : ''}${activeWarehouse.warehouseName}`
    : t('registerOps.cartLine.selectWarehouse');

  return (
    <div className="rounded-lg border bg-card p-3 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm truncate">{item.name}</span>
            {item.isManualPriceOverride && (
              <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-600">
                {t('registerOps.cartLine.overrideBadge')}
              </Badge>
            )}
          </div>
          <p className="text-xs font-mono text-muted-foreground">
            {t('registerOps.cartLine.unitPriceMeta', {
              sku: item.sku,
              price: Number(item.unitPrice).toFixed(2),
              unit: item.unitSymbol,
            })}
            {item.isManualPriceOverride && item.basePrice && (
              <span className="ms-2 text-amber-500">
                {t('registerOps.cartLine.refPriceMeta', {
                  price: Number(item.basePrice).toFixed(2),
                })}
              </span>
            )}
          </p>
          {(() => {
            const minPriceStr =
              item.minimumSellingPrice ??
              item.pricingSnapshot?.minimumSellingPrice?.effectiveMinimumPrice ??
              null;
            if (!minPriceStr) return null;
            const qty = Math.max(1, Number(item.quantity) || 1);
            const netUnit = (Number(item.unitPrice) * qty - Number(item.discountAmount || 0)) / qty;
            if (netUnit >= Number(minPriceStr)) return null;
            return (
              <p className="text-[11px] font-medium text-destructive">
                {t('registerOps.cartLine.belowMinPrice', {
                  minPrice: Number(minPriceStr).toFixed(2),
                })}
              </p>
            );
          })()}
          {item.isManualPriceOverride && item.manualPriceReason && (
            <p className="text-[11px] text-amber-600 truncate">
              {t('registerOps.cartLine.reasonPrefix', { reason: item.manualPriceReason })}
            </p>
          )}
        </div>

        <div className="text-end shrink-0">
          <p className="font-semibold text-sm tabular-nums">${Number(item.lineTotal).toFixed(2)}</p>
          {Number(item.discountAmount) > 0 && (
            <p className="text-[11px] text-emerald-600 tabular-nums">
              {t('registerOps.cartLine.discountMeta', {
                amount: Number(item.discountAmount).toFixed(2),
              })}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t">
        <div className="w-32">
          <NumberStepperInput
            size="sm"
            min={1}
            step={1}
            value={item.quantity}
            ariaLabel={t('registerOps.cartLine.quantityAria', { name: item.name })}
            onChange={(val) => updateItemQuantity(item.inventoryItemId, val)}
          />
        </div>

        {warehouses.length > 0 && (
          <Select
            value={activeWarehouseId}
            onValueChange={(val) => updateItemWarehouse(item.inventoryItemId, val)}
          >
            <SelectTrigger className="h-8 w-full sm:w-[170px] text-xs">
              <span className="flex items-center gap-1 truncate">
                <Warehouse className="h-3 w-3 shrink-0" />
                <span className="truncate">{warehouseLabel}</span>
              </span>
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
              title={t('registerOps.cartLine.discountTooltip')}
            >
              <Percent className="h-3 w-3 me-1" />
              {t('registerOps.cartLine.discButton')}
            </Button>
          )}
          {onRequestOverride && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => onRequestOverride(item, 'PRICE_OVERRIDE')}
              title={t('registerOps.cartLine.priceOverrideTooltip')}
            >
              <DollarSign className="h-3 w-3 me-1" />
              {t('registerOps.cartLine.priceButton')}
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

