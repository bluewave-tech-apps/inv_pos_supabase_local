/**
 * POS Product Grid, Real Variant Stock Preview & Camera/HID Barcode-QR Search Component
 * Feature: 010-transactions-management & 014-pos-management-module
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Search,
  Barcode,
  QrCode,
  Package,
  Plus,
  Filter,
  Warehouse,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Tag,
  Layers,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { lookupPOSProductByBarcodeServerFn } from '../api/pos-checkout.api';
import { usePOSCartStore } from '../stores/pos-cart.store';
import { PosBarcodeScannerModal } from './PosBarcodeScannerModal';

export interface POSLookupItem {
  inventoryItemId: string;
  productId?: string;
  productVariantId?: string | null;
  inventoryCode: string;
  sku: string;
  variantCode?: string;
  barcode: string | null;
  allBarcodes?: string[];
  name: string;
  variantName: string;
  variantAttributes?: Array<{
    attributeName: string;
    value: string;
    colorHex?: string | null;
  }>;
  unitOfMeasureId: string;
  unitSymbol: string;
  unitPrice: string;
  basePrice?: string;
  priceSource?: 'VARIANT' | 'PRODUCT_FALLBACK' | 'DEFAULT_PRICE_LIST' | 'MANUAL_OVERRIDE';
  priceListCode?: string | null;
  priceListName?: string | null;
  priceListId?: string | null;
  priceListVersionId?: string | null;
  priceListVersionNumber?: number | null;
  currencyCode?: string | null;
  currencySymbol?: string | null;
  taxInclusive?: boolean;
  appliedScope?: string | null;
  hasPublishedPrice?: boolean;
  pricingStatus?: 'RESOLVED' | 'UNPRICED' | 'CONFLICT';
  pricingError?: string | null;
  pricingSnapshot?: any | null;
  quantityTiers?: Array<{
    minQuantity: string;
    maxQuantity: string | null;
    unitPrice: string;
  }>;
  activePriceListCode?: string | null;
  activePriceListName?: string | null;
  activePriceListVersionNumber?: number | null;
  activePriceListScope?: string | null;
  activePriceListCurrencyCode?: string | null;
  activePriceListCurrencySymbol?: string | null;
  activePriceListTaxInclusive?: boolean;
  quantityOnHand: string;
  quantityReserved: string;
  safetyStock?: string;
  quantityAvailable: string;
  otherWarehousesStock?: Array<{
    warehouseId: string;
    warehouseName: string;
    warehouseCode: string;
    quantityAvailable: string;
  }>;
}

export interface ActivePosPriceListSummary {
  code: string;
  name: string;
  versionNumber?: number | null;
  scope?: string | null;
  currencyCode?: string | null;
  currencySymbol?: string | null;
  taxInclusive?: boolean;
}

interface POSProductGridProps {
  products: POSLookupItem[];
  isLoading: boolean;
  onSearchChange: (query: string) => void;
  warehouseId?: string | null;
  terminalId?: string | null;
  storeId?: string | null;
  branchId?: string | null;
  currencySymbol?: string;
  enableBarcodeAutoAdd?: boolean;
  stockCheckMode?: 'STRICT' | 'WARN';
  requirePriceList?: boolean;
  allowPriceOverride?: boolean;
  activePriceList?: ActivePosPriceListSummary | null;
  inStockOnly?: boolean;
  onInStockOnlyChange?: (val: boolean) => void;
  disabled?: boolean;
}

export function POSProductGrid({
  products,
  isLoading,
  onSearchChange,
  warehouseId,
  terminalId,
  storeId,
  branchId,
  currencySymbol = '$',
  enableBarcodeAutoAdd = true,
  stockCheckMode = 'STRICT',
  requirePriceList = false,
  allowPriceOverride = true,
  activePriceList = null,
  inStockOnly = false,
  onInStockOnlyChange,
  disabled = false,
}: POSProductGridProps) {
  const { t } = useTranslation('pos');
  const [searchInput, setSearchInput] = useState('');
  const [localInStockOnly, setLocalInStockOnly] = useState(false);
  const [pricedOnly, setPricedOnly] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<'read' | 'show'>('read');
  const [previewItem, setPreviewItem] = useState<POSLookupItem | null>(null);
  const [isScanningEnter, setIsScanningEnter] = useState(false);
  const [scanNotice, setScanNotice] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const { items: cartItems, customerId, addItem } = usePOSCartStore();

  useEffect(() => {
    if (disabled) {
      setScannerOpen(false);
    }
  }, [disabled]);

  const effectiveInStockOnly = onInStockOnlyChange ? inStockOnly : localInStockOnly;
  const toggleInStockOnly = () => {
    if (disabled) return;
    const next = !effectiveInStockOnly;
    if (onInStockOnlyChange) {
      onInStockOnlyChange(next);
    } else {
      setLocalInStockOnly(next);
    }
  };

  const displayedProducts = products.filter((p) => {
    if (effectiveInStockOnly && Number(p.quantityAvailable) <= 0) return false;
    if (pricedOnly && p.hasPublishedPrice === false) return false;
    return true;
  });

  const resolvedBannerPriceList: ActivePosPriceListSummary | null =
    activePriceList ??
    (products[0]?.activePriceListCode
      ? {
          code: products[0].activePriceListCode,
          name: products[0].activePriceListName || products[0].activePriceListCode,
          versionNumber: products[0].activePriceListVersionNumber,
          scope: products[0].activePriceListScope,
          currencyCode: products[0].activePriceListCurrencyCode,
          currencySymbol: products[0].activePriceListCurrencySymbol,
          taxInclusive: products[0].activePriceListTaxInclusive,
        }
      : null);

  const handleAddProductToCart = (product: POSLookupItem) => {
    if (disabled) return;
    const avail = Number(product.quantityAvailable);
    const inCartQty = Number(
      cartItems.find((i) => i.inventoryItemId === product.inventoryItemId)?.quantity ?? 0
    );

    if (product.pricingStatus === 'CONFLICT') {
      setScanNotice({
        type: 'error',
        message:
          product.pricingError ||
          t('cartOps.productGrid.pricingConflictError', {
            name: product.name,
            variant: product.variantName,
          }),
      });
      return;
    }

    if (product.hasPublishedPrice === false && (requirePriceList || !allowPriceOverride)) {
      setScanNotice({
        type: 'error',
        message: t('cartOps.productGrid.unpricedBlockedError', {
          name: product.name,
          variant: product.variantName,
        }),
      });
      return;
    }

    if (stockCheckMode === 'STRICT' && avail <= inCartQty) {
      setScanNotice({
        type: 'error',
        message: t('cartOps.productGrid.insufficientStockError', {
          name: product.name,
          variant: product.variantName,
          avail: avail.toFixed(0),
          unit: product.unitSymbol,
          inCart: inCartQty,
        }),
      });
      return;
    }

    addItem({
      inventoryItemId: product.inventoryItemId,
      productId: product.productId,
      productVariantId: product.productVariantId,
      sku: product.sku,
      barcode: product.barcode,
      name: product.name,
      variantName: product.variantName,
      unitOfMeasureId: product.unitOfMeasureId,
      unitSymbol: product.unitSymbol,
      unitPrice: product.unitPrice,
      basePrice: product.basePrice ?? product.unitPrice,
      availableStock: product.quantityAvailable,
      priceListId: product.priceListId ?? null,
      priceListVersionId: product.priceListVersionId ?? null,
      priceListCode: product.priceListCode ?? null,
      priceListName: product.priceListName ?? null,
      priceSource: product.priceSource ?? 'DEFAULT_PRICE_LIST',
      pricingSnapshot: product.pricingSnapshot ?? null,
    });

    if (product.hasPublishedPrice === false) {
      setScanNotice({
        type: 'warning',
        message: t('cartOps.productGrid.addedUnpricedWarning', {
          name: product.name,
          variant: product.variantName,
        }),
      });
    } else if (avail <= inCartQty && stockCheckMode === 'WARN') {
      setScanNotice({
        type: 'warning',
        message: t('cartOps.productGrid.addedLowStockWarning', {
          name: product.name,
          variant: product.variantName,
          avail: avail.toFixed(0),
          unit: product.unitSymbol,
        }),
      });
    } else {
      setScanNotice(null);
    }
  };

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const val = e.target.value;
    setSearchInput(val);
    onSearchChange(val);
  };

  const handleBarcodeEnter = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.key !== 'Enter') return;
    const query = searchInput.trim();
    if (!query) return;

    e.preventDefault();

    // Fast path if a single product is already filtered in the grid
    const exactLocal = products.find(
      (p) =>
        p.barcode?.toLowerCase() === query.toLowerCase() ||
        (p.allBarcodes ?? []).some((b) => b.toLowerCase() === query.toLowerCase()) ||
        p.sku.toLowerCase() === query.toLowerCase() ||
        p.inventoryCode.toLowerCase() === query.toLowerCase()
    );

    if (exactLocal && enableBarcodeAutoAdd) {
      handleAddProductToCart(exactLocal);
      setSearchInput('');
      onSearchChange('');
      return;
    }

    if (!warehouseId) {
      if (products.length === 1 && enableBarcodeAutoAdd) {
        handleAddProductToCart(products[0]);
        setSearchInput('');
        onSearchChange('');
      }
      return;
    }

    // Server barcode / QR / SKU lookup from product_barcodes & product_variants
    setIsScanningEnter(true);
    try {
      const res = await lookupPOSProductByBarcodeServerFn({
        data: {
          warehouseId,
          code: query,
          posTerminalId: terminalId ?? null,
          customerId: customerId ?? null,
          storeId: storeId ?? null,
          branchId: branchId ?? null,
        },
      });
      const matched = (res.matched ??
        (res.candidates?.length === 1 ? res.candidates[0] : null)) as POSLookupItem | null;

      if (matched) {
        if (enableBarcodeAutoAdd) {
          handleAddProductToCart(matched);
          setSearchInput('');
          onSearchChange('');
        } else {
          setPreviewItem(matched);
          setScannerMode('read');
          setScannerOpen(true);
        }
      } else {
        setScanNotice({
          type: 'error',
          message: t('cartOps.productGrid.noBarcodeMatch', { query }),
        });
      }
    } catch (err: any) {
      setScanNotice({
        type: 'error',
        message: err?.message || t('cartOps.productGrid.lookupFailed'),
      });
    } finally {
      setIsScanningEnter(false);
    }
  };

  return (
    <div className="space-y-4">
      <PosBarcodeScannerModal
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        warehouseId={warehouseId || ''}
        terminalId={terminalId}
        storeId={storeId}
        branchId={branchId}
        currencyCode={currencySymbol}
        enableBarcodeAutoAdd={enableBarcodeAutoAdd}
        stockCheckMode={stockCheckMode}
        initialMode={scannerMode}
        previewItem={previewItem}
        catalogItems={products}
      />

      {/* Search & Barcode/QR Reader Bar */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
        <div className="relative flex-1 min-w-0 sm:min-w-[240px]">
          <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={handleSearch}
            onKeyDown={handleBarcodeEnter}
            disabled={disabled}
            placeholder={t('cartOps.productGrid.searchPlaceholder')}
            className="ps-9 pe-20 h-9"
          />
          <div className="absolute end-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {isScanningEnter && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
            <PermissionGate anyOf={['pos.product.lookup', 'pos.sale.create']}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                title={t('cartOps.productGrid.openScannerTitle')}
                onClick={() => {
                  if (disabled) return;
                  setPreviewItem(products[0] ?? null);
                  setScannerMode('read');
                  setScannerOpen(true);
                }}
                className="h-7 px-2 text-muted-foreground hover:text-primary gap-1"
              >
                <Barcode className="w-4 h-4" />
                <QrCode className="w-3.5 h-3.5" />
              </Button>
            </PermissionGate>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <PermissionGate anyOf={['pos.product.lookup', 'pos.sale.create']}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => {
                if (disabled) return;
                setPreviewItem(products[0] ?? null);
                setScannerMode('read');
                setScannerOpen(true);
              }}
              className="h-9 text-xs gap-1.5 flex-1 sm:flex-none"
            >
              <QrCode className="w-3.5 h-3.5 text-primary" />
              <span>{t('cartOps.productGrid.scanShowQrBtn')}</span>
            </Button>
          </PermissionGate>

          <Button
            type="button"
            variant={effectiveInStockOnly ? 'default' : 'outline'}
            size="sm"
            aria-pressed={effectiveInStockOnly}
            disabled={disabled}
            onClick={toggleInStockOnly}
            className="h-9 text-xs gap-1.5 flex-1 sm:flex-none"
          >
            <Filter className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {effectiveInStockOnly
                ? t('cartOps.productGrid.inStockOnly')
                : t('cartOps.productGrid.allVariants')}
            </span>
          </Button>

          <Button
            type="button"
            variant={pricedOnly ? 'default' : 'outline'}
            size="sm"
            aria-pressed={pricedOnly}
            disabled={disabled}
            onClick={() => setPricedOnly((prev) => !prev)}
            className="h-9 text-xs gap-1.5 flex-1 sm:flex-none"
          >
            <Tag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {pricedOnly
                ? t('cartOps.productGrid.pricedOnly')
                : t('cartOps.productGrid.allPrices')}
            </span>
          </Button>
        </div>
      </div>

      {resolvedBannerPriceList && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Tag className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="font-semibold text-foreground truncate">
              {resolvedBannerPriceList.name}
            </span>
            <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
              {resolvedBannerPriceList.code}
              {resolvedBannerPriceList.versionNumber ? ` · v${resolvedBannerPriceList.versionNumber}` : ''}
            </Badge>
            {resolvedBannerPriceList.scope && (
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                {t(`cartOps.productGrid.scopes.${resolvedBannerPriceList.scope}`, {
                  defaultValue: resolvedBannerPriceList.scope,
                })}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0 text-[11px] text-muted-foreground">
            {resolvedBannerPriceList.currencyCode && (
              <span className="font-mono font-medium text-foreground">
                {resolvedBannerPriceList.currencyCode}
              </span>
            )}
            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
              {resolvedBannerPriceList.taxInclusive
                ? t('cartOps.productGrid.taxIncl')
                : t('cartOps.productGrid.taxExcl')}
            </Badge>
          </div>
        </div>
      )}

      {scanNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            scanNotice.type === 'success'
              ? 'border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] text-[var(--status-emerald-text)]'
              : scanNotice.type === 'warning'
                ? 'border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]'
                : 'border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-[var(--status-rose-text)]'
          }`}
        >
          <div className="flex items-center gap-2">
            {scanNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{scanNotice.message}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[11px]"
            onClick={() => setScanNotice(null)}
          >
            {t('cartOps.productGrid.dismiss')}
          </Button>
        </div>
      )}

      {isLoading ? (
        <div aria-busy="true" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Card key={idx} className="animate-pulse motion-reduce:animate-none h-40 bg-muted/30" />
          ))}
        </div>
      ) : displayedProducts.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p className="text-sm">
            {effectiveInStockOnly
              ? t('cartOps.productGrid.emptyInStock')
              : t('cartOps.productGrid.emptyDefault')}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
          {displayedProducts.map((product) => {
            const avail = Number(product.quantityAvailable);
            const onHand = Number(product.quantityOnHand);
            const reserved = Number(product.quantityReserved);
            const inCartQty = Number(
              cartItems.find((i) => i.inventoryItemId === product.inventoryItemId)?.quantity ?? 0
            );
            const remainingAfterCart = Math.max(0, avail - inCartQty);
            const isOutOfStock = avail <= 0;
            const isUnpriced = product.hasPublishedPrice === false;
            const isBlockedByUnpriced =
              isUnpriced && (requirePriceList || !allowPriceOverride || product.pricingStatus === 'CONFLICT');
            const isBlockedByStock = stockCheckMode === 'STRICT' && remainingAfterCart <= 0;
            const isCardBlocked = isBlockedByStock || isBlockedByUnpriced;
            const itemCurrency = product.currencySymbol || currencySymbol;
            const nextTier = (product.quantityTiers ?? []).find(
              (t) => Number(t.minQuantity) > 1
            );
            const otherWhTotal = (product.otherWarehousesStock ?? []).reduce(
              (sum, w) => sum + Number(w.quantityAvailable),
              0
            );

            return (
              <Card
                key={product.inventoryItemId}
                className={`transition-colors ${
                  disabled || isCardBlocked
                    ? 'opacity-65'
                    : 'hover:border-primary'
                }`}
              >
                <CardContent className="p-3 flex flex-col justify-between h-full space-y-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="text-[11px] font-mono text-muted-foreground truncate"
                        title={
                          product.barcode
                            ? t('cartOps.productGrid.skuBarcodeTitle', {
                                sku: product.sku,
                                barcode: product.barcode,
                              })
                            : product.sku
                        }
                      >
                        {product.sku}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={disabled}
                          aria-label={`${t('cartOps.productGrid.showQrTitle')} (${product.name})`}
                          title={t('cartOps.productGrid.showQrTitle')}
                          onClick={() => {
                            if (disabled) return;
                            setPreviewItem(product);
                            setScannerMode('show');
                            setScannerOpen(true);
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <Badge
                          variant={
                            isOutOfStock
                              ? stockCheckMode === 'WARN'
                                ? 'secondary'
                                : 'destructive'
                              : 'outline'
                          }
                          className="text-[10px] px-1.5 py-0"
                        >
                          {avail.toFixed(0)} {product.unitSymbol}
                        </Badge>
                      </div>
                    </div>

                    <h3 className="font-medium text-sm line-clamp-1 text-foreground">
                      {product.name}
                    </h3>

                    {/* Real Product Variant Name & Attributes */}
                    <p
                      className="text-[11px] text-muted-foreground line-clamp-1 font-medium"
                      title={product.variantName}
                    >
                      {t('cartOps.productGrid.variantLabel', {
                        variant: product.variantName || t('cartOps.productGrid.defaultVariant'),
                      })}
                    </p>

                    {product.variantAttributes && product.variantAttributes.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {product.variantAttributes.slice(0, 2).map((attr, idx) => (
                          <Badge
                            key={idx}
                            variant="secondary"
                            className="text-[9px] px-1 py-0 h-4 font-normal"
                          >
                            {attr.attributeName}: {attr.value}
                          </Badge>
                        ))}
                      </div>
                    )}

                    {/* Real Stock Balance Check Breakdown */}
                    <div className="text-[10px] text-muted-foreground flex items-center justify-between pt-0.5">
                      <span>
                        {t('cartOps.productGrid.onHand')} <strong>{onHand.toFixed(0)}</strong> •{' '}
                        {t('cartOps.productGrid.reserved')} <strong>{reserved.toFixed(0)}</strong>
                      </span>
                      {inCartQty > 0 && (
                        <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4">
                          {t('cartOps.productGrid.inCartBadge', { qty: inCartQty })}
                        </Badge>
                      )}
                    </div>

                    {isOutOfStock && otherWhTotal > 0 && (
                      <div
                        className="text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1 truncate"
                        title={(product.otherWarehousesStock ?? [])
                          .map((w) => `${w.warehouseName}: ${Number(w.quantityAvailable).toFixed(0)}`)
                          .join(', ')}
                      >
                        <Warehouse className="w-3 h-3 shrink-0" />
                        <span>
                          {t('cartOps.productGrid.otherWarehouseStock', {
                            qty: otherWhTotal.toFixed(0),
                            unit: product.unitSymbol,
                            warehouse: product.otherWarehousesStock?.[0]?.warehouseName ?? '',
                          })}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t gap-2">
                    <div className="min-w-0">
                      {isUnpriced ? (
                        <div className="flex flex-col gap-0.5">
                          <Badge
                            variant="outline"
                            className="w-fit text-[10px] px-1.5 py-0 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300"
                          >
                            {product.pricingStatus === 'CONFLICT'
                              ? t('cartOps.productGrid.priceConflictBadge')
                              : t('cartOps.productGrid.unpricedBadge')}
                          </Badge>
                          <span className="text-[9px] text-muted-foreground truncate">
                            {isBlockedByUnpriced
                              ? t('cartOps.productGrid.notInActiveList')
                              : t('cartOps.productGrid.manualPriceReq')}
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-primary text-sm tabular-nums">
                              {itemCurrency}
                              {Number(product.unitPrice).toFixed(2)}
                            </span>
                            {product.taxInclusive && (
                              <span className="text-[9px] text-muted-foreground">
                                {t('cartOps.productGrid.inclSuffix')}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {product.priceListCode && (
                              <span className="text-[9px] font-mono text-muted-foreground truncate max-w-[110px]">
                                {product.priceListCode}
                              </span>
                            )}
                            {nextTier && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[9px] text-emerald-600 dark:text-emerald-400 font-medium"
                                title={t('cartOps.productGrid.volumeDiscountTitle', {
                                  qty: Number(nextTier.minQuantity),
                                  currency: itemCurrency,
                                  price: Number(nextTier.unitPrice).toFixed(2),
                                })}
                              >
                                <Layers className="w-2.5 h-2.5" />
                                {Number(nextTier.minQuantity)}+: {itemCurrency}
                                {Number(nextTier.unitPrice).toFixed(2)}
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={disabled || isCardBlocked}
                      aria-label={`${t('cartOps.productGrid.addBtn')} ${product.name}`}
                      onClick={() => handleAddProductToCart(product)}
                      className="h-8 px-2.5 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 me-1" aria-hidden="true" />
                      {t('cartOps.productGrid.addBtn')}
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
