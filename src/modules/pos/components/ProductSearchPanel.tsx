import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Search, Plus, Warehouse, PackageCheck, AlertCircle, Tag } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { lookupPOSProductsServerFn, resolvePOSProductPriceServerFn } from '../api/pos-checkout.api';
import { usePOSCartStore } from '../stores/pos-cart.store';

export interface ProductSearchPanelProps {
  terminalId: string;
  warehouseId: string;
  storeId?: string;
  branchId?: string;
}

export function ProductSearchPanel({
  terminalId,
  warehouseId,
  storeId,
  branchId,
}: ProductSearchPanelProps) {
  const { t } = useTranslation('pos');
  const [search, setSearch] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);
  const { customerId, addItem } = usePOSCartStore();

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['pos-catalog-search', warehouseId, terminalId, customerId, search],
    enabled: Boolean(warehouseId),
    queryFn: () =>
      lookupPOSProductsServerFn({
        data: {
          warehouseId,
          search: search.trim() || undefined,
          limit: 48,
          posTerminalId: terminalId || undefined,
          customerId: customerId ?? null,
        },
      }),
  });

  const handleAdd = async (prod: (typeof products)[number]) => {
    setAddingId(prod.inventoryItemId);
    try {
      let resolvedPrice = prod.unitPrice;
      let basePrice = prod.unitPrice;
      let priceListId: string | null = null;
      let priceListVersionId: string | null = null;
      let priceListCode: string | null = null;
      let priceListName: string | null = null;
      let priceSource: 'VARIANT' | 'PRODUCT_FALLBACK' | 'DEFAULT_PRICE_LIST' = 'DEFAULT_PRICE_LIST';
      let pricingSnapshot: any = null;

      try {
        const res = await resolvePOSProductPriceServerFn({
          data: {
            productId: prod.productId,
            productVariantId: prod.productVariantId,
            unitOfMeasureId: prod.unitOfMeasureId,
            quantity: '1',
            customerId,
            posTerminalId: terminalId,
            storeId,
            branchId,
          },
        });
        if (res.status === 'RESOLVED') {
          resolvedPrice = res.finalUnitPrice;
          basePrice = res.baseUnitPrice;
          priceListId = res.priceListId ?? null;
          priceListVersionId = res.versionId ?? null;
          priceListCode = res.priceListCode ?? null;
          priceListName = res.priceListName ?? null;
          priceSource = (res.priceSource as typeof priceSource) ?? 'DEFAULT_PRICE_LIST';
          pricingSnapshot = res.snapshot ?? null;
        }
      } catch {
        // Fallback cleanly if no explicit price list rule matches
      }

      addItem({
        inventoryItemId: prod.inventoryItemId,
        productId: prod.productId,
        productVariantId: prod.productVariantId,
        sku: prod.sku,
        name: prod.name,
        unitOfMeasureId: prod.unitOfMeasureId,
        unitSymbol: prod.unitSymbol,
        unitPrice: resolvedPrice,
        basePrice,
        availableStock: prod.quantityAvailable,
        priceListId,
        priceListVersionId,
        priceListCode,
        priceListName,
        priceSource,
        pricingSnapshot,
      });
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('cartOps.productSearch.searchPlaceholder')}
            className="ps-9"
          />
        </div>
        <Badge variant="outline" className="gap-1 py-1.5 px-3">
          <Warehouse className="h-3.5 w-3.5" />
          {t('cartOps.productSearch.warehouseBadge', { id: warehouseId })}
        </Badge>
        {products[0]?.activePriceListCode && (
          <Badge variant="outline" className="gap-1 py-1.5 px-3 border-primary/30 bg-primary/5">
            <Tag className="h-3.5 w-3.5 text-primary" />
            <span>{products[0].activePriceListName || products[0].activePriceListCode}</span>
            <span className="font-mono text-muted-foreground">({products[0].activePriceListCode})</span>
          </Badge>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-28 rounded-lg border bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {t('cartOps.productSearch.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {products.map((prod) => {
            const avail = Number(prod.quantityAvailable);
            const safety = Number(prod.safetyStock || '0');
            return (
              <Card key={prod.inventoryItemId} className="hover:border-primary/50 transition-colors">
                <CardContent className="p-4 flex flex-col justify-between gap-3 h-full">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-sm line-clamp-1">{prod.name}</p>
                        <p className="text-xs font-mono text-muted-foreground">{prod.sku}</p>
                      </div>
                      <Badge variant={avail > 0 ? 'default' : 'destructive'} className="text-[11px] shrink-0">
                        {avail > 0 ? (
                          <span className="flex items-center gap-1">
                            <PackageCheck className="h-3 w-3" /> {avail.toFixed(0)} {prod.unitSymbol}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> {t('cartOps.productSearch.outBadge')}
                          </span>
                        )}
                      </Badge>
                    </div>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {t('cartOps.productSearch.stockMeta', {
                        onHand: Number(prod.quantityOnHand).toFixed(0),
                        reserved: Number(prod.quantityReserved).toFixed(0),
                      })}
                      {safety > 0 ? ` · ${t('cartOps.productSearch.safetyMeta', { safety: safety.toFixed(0) })}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t">
                    {prod.hasPublishedPrice === false ? (
                      <Badge
                        variant="outline"
                        className="text-[10px] px-1.5 py-0 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300"
                      >
                        {t('cartOps.productSearch.unpricedBadge')}
                      </Badge>
                    ) : (
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold tabular-nums">
                          {prod.currencySymbol || '$'}
                          {Number(prod.unitPrice).toFixed(2)}
                        </span>
                        {prod.priceListCode && (
                          <span className="text-[10px] font-mono text-muted-foreground">
                            {prod.priceListCode}
                          </span>
                        )}
                      </div>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={addingId === prod.inventoryItemId || prod.hasPublishedPrice === false}
                      onClick={() => handleAdd(prod)}
                    >
                      <Plus className="h-3.5 w-3.5 me-1" />
                      {t('cartOps.productSearch.addButton')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

