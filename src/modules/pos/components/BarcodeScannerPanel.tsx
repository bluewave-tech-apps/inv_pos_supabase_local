import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Barcode, CheckCircle2, AlertTriangle, Loader2, ScanLine } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { lookupPOSProductsServerFn, resolvePOSProductPriceServerFn } from '../api/pos-checkout.api';
import { usePOSCartStore } from '../stores/pos-cart.store';

export interface BarcodeScannerPanelProps {
  terminalId: string;
  warehouseId: string;
  storeId?: string;
  branchId?: string;
  onScanSuccess?: (itemName: string, barcode: string) => void;
}

export function BarcodeScannerPanel({
  terminalId,
  warehouseId,
  storeId,
  branchId,
  onScanSuccess,
}: BarcodeScannerPanelProps) {
  const { t } = useTranslation('pos');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [code, setCode] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const { customerId, addItem } = usePOSCartStore();

  const handleScan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const query = code.trim();
    if (!query || !warehouseId) return;

    setIsScanning(true);
    setLastFeedback(null);
    try {
      const results = await lookupPOSProductsServerFn({
        data: { warehouseId, search: query, limit: 10 },
      });

      const exact =
        results.find(
          (r) =>
            r.barcode?.toLowerCase() === query.toLowerCase() ||
            r.sku?.toLowerCase() === query.toLowerCase() ||
            r.inventoryCode?.toLowerCase() === query.toLowerCase()
        ) ?? results[0];

      if (!exact) {
        setLastFeedback({
          type: 'error',
          message: t('registerOps.scanner.noMatch', { query }),
        });
        return;
      }

      let resolvedPrice = exact.unitPrice;
      let basePrice = exact.unitPrice;
      let priceListId: string | null = null;
      let priceListVersionId: string | null = null;
      let priceListCode: string | null = null;
      let priceListName: string | null = null;
      let priceSource: 'VARIANT' | 'PRODUCT_FALLBACK' | 'DEFAULT_PRICE_LIST' = 'DEFAULT_PRICE_LIST';
      let pricingSnapshot: any = null;

      try {
        const priceRes = await resolvePOSProductPriceServerFn({
          data: {
            productId: exact.productId,
            productVariantId: exact.productVariantId,
            unitOfMeasureId: exact.unitOfMeasureId,
            quantity: '1',
            customerId,
            posTerminalId: terminalId,
            storeId,
            branchId,
          },
        });
        if (priceRes.status === 'RESOLVED') {
          resolvedPrice = priceRes.finalUnitPrice;
          basePrice = priceRes.baseUnitPrice;
          priceListId = priceRes.priceListId ?? null;
          priceListVersionId = priceRes.versionId ?? null;
          priceListCode = priceRes.priceListCode ?? null;
          priceListName = priceRes.priceListName ?? null;
          priceSource = (priceRes.priceSource as typeof priceSource) ?? 'DEFAULT_PRICE_LIST';
          pricingSnapshot = priceRes.snapshot ?? null;
        }
      } catch {
        // Fallback to catalog unitPrice when no price list rule applies
      }

      addItem({
        inventoryItemId: exact.inventoryItemId,
        productId: exact.productId,
        productVariantId: exact.productVariantId,
        sku: exact.sku,
        name: exact.name,
        unitOfMeasureId: exact.unitOfMeasureId,
        unitSymbol: exact.unitSymbol,
        unitPrice: resolvedPrice,
        basePrice,
        availableStock: exact.quantityAvailable,
        priceListId,
        priceListVersionId,
        priceListCode,
        priceListName,
        priceSource,
        pricingSnapshot,
      });

      setLastFeedback({
        type: 'success',
        message: t('registerOps.scanner.scannedSuccess', {
          name: exact.name,
          sku: exact.sku,
          price: resolvedPrice,
        }),
      });
      setCode('');
      onScanSuccess?.(exact.name, query);
      inputRef.current?.focus();
    } catch (err) {
      setLastFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : t('registerOps.scanner.lookupFailed'),
      });
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <ScanLine className="h-4 w-4 text-primary" />
            {t('registerOps.scanner.title')}
          </span>
          <Badge variant="outline" className="text-[11px]">
            {t('registerOps.scanner.hidReady')}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <form onSubmit={handleScan} className="flex gap-2">
          <div className="relative flex-1">
            <Barcode className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              ref={inputRef}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t('registerOps.scanner.placeholder')}
              className="ps-9 font-mono"
              autoFocus
            />
          </div>
          <Button type="submit" disabled={isScanning || !code.trim()}>
            {isScanning ? <Loader2 className="h-4 w-4 animate-spin" /> : t('registerOps.scanner.addButton')}
          </Button>
        </form>

        {lastFeedback && (
          <div
            className={`flex items-center gap-2 rounded-md px-3 py-2 text-xs border ${
              lastFeedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-destructive/10 border-destructive/30 text-destructive'
            }`}
          >
            {lastFeedback.type === 'success' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{lastFeedback.message}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

