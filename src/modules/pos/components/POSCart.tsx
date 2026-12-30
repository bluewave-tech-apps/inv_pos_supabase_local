/**
 * POS Active Cart, Held Orders Top Panel, Searchable Customer Combobox & Per-Line Promo Breakdown
 * Feature: 010-transactions-management & 014-pos-management-module
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ShoppingCart,
  Trash2,
  UserCheck,
  UserPlus,
  CreditCard,
  Tag,
  PauseCircle,
  Play,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NumberStepperInput } from '@/components/ui/number-stepper-input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { cn } from '@/lib/utils';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import {
  computeCartLineNetFinancials,
  usePOSCartStore,
  type POSCartItem,
} from '../stores/pos-cart.store';
import { CustomerChangeConfirmationModal } from './CustomerChangeConfirmationModal';
import { CustomerSelectorDrawer } from './CustomerSelectorDrawer';
import { PosPriceOverrideDialog } from './PosPriceOverrideDialog';
import { PosPromotionPanel } from './PosPromotionPanel';
import { PosHeldOrdersModal } from './PosHeldOrdersModal';
import { recalculatePOSCartForCustomerServerFn } from '../api/pos-checkout.api';
import type { TaxCalculationResult } from '@/modules/taxes/types/tax.types';

interface POSCartProps {
  customers: Array<{
    id: string;
    name: string;
    code: string;
    discountPercent: string;
    availableCreditBalance: string;
  }>;
  onProceedToPayment: () => void;
  heldOrdersCount?: number;
  currencySymbol?: string;
  requireCustomerOnSale?: boolean;
  allowSuspendedCarts?: boolean;
  allowPriceOverride?: boolean;
  allowDiscounts?: boolean;
  maxCashierDiscountPercent?: number;
  requireReasonOnDiscount?: boolean;
  stockCheckMode?: 'STRICT' | 'WARN';
  roundingIncrement?: number;
  isDrawer?: boolean;
  disabled?: boolean;
  storeId?: string | null;
  branchId?: string | null;
  className?: string;
}

export function POSCart({
  customers,
  onProceedToPayment,
  heldOrdersCount = 0,
  currencySymbol = '$',
  requireCustomerOnSale = false,
  allowSuspendedCarts = true,
  allowPriceOverride = true,
  allowDiscounts = true,
  maxCashierDiscountPercent,
  requireReasonOnDiscount = true,
  stockCheckMode = 'STRICT',
  roundingIncrement = 0,
  isDrawer = false,
  disabled = false,
  storeId,
  branchId,
  className,
}: POSCartProps) {
  const { t } = useTranslation('pos');
  const {
    items,
    customerId,
    customerName,
    availableStoreCredit,
    selectedTerminalId,
    resumedFromSuspendedCartId,
    linePromotionAllocations,
    taxPreview,
    setTaxPreview,
    setCustomer,
    setPendingCustomerChange,
    updateItemQuantity,
    updateItemDiscount,
    removeItem,
    clearCart,
    getTotals,
  } = usePOSCartStore();

  const { hasPermission } = useAuthorization();

  const [overrideItem, setOverrideItem] = useState<POSCartItem | null>(null);
  const [overrideDialogOpen, setOverrideDialogOpen] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [heldModalOpen, setHeldModalOpen] = useState(false);
  const [heldModalTab, setHeldModalTab] = useState<'hold' | 'list'>('list');
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);

  useEffect(() => {
    if (disabled) {
      setHeldModalOpen(false);
      setCustomerDrawerOpen(false);
      setOverrideDialogOpen(false);
    }
  }, [disabled]);

  const totals = getTotals();

  const taxPreviewSignature = useMemo(
    () =>
      JSON.stringify({
        terminalId: selectedTerminalId,
        branchId,
        customerId,
        resumedFromSuspendedCartId,
        lines: items.map((i) => ({
          id: i.inventoryItemId,
          productId: i.productId || i.inventoryItemId,
          variantId: i.productVariantId ?? null,
          qty: i.quantity,
          price: i.unitPrice,
          disc: i.discountAmount,
          promoDisc: linePromotionAllocations[i.inventoryItemId]?.discountAmount ?? '0',
          taxInc: Boolean(i.pricingSnapshot?.taxInclusive),
        })),
      }),
    [items, customerId, selectedTerminalId, branchId, resumedFromSuspendedCartId, linePromotionAllocations]
  );

  useEffect(() => {
    const calculableItems = items.filter((i) => Boolean(i.productId));
    if (items.length === 0 || calculableItems.length === 0) {
      setTaxPreview(null);
      return;
    }

    let isCancelled = false;
    const timer = setTimeout(async () => {
      if (isCancelled) return;
      try {
        const res = await fetch('/api/pos/calculate-taxes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            posTerminalId: selectedTerminalId ?? null,
            branchId: branchId ?? null,
            customerId: customerId ?? null,
            lines: calculableItems.map((i) => {
              const manual = Number(i.discountAmount || 0);
              const promo = Number(linePromotionAllocations[i.inventoryItemId]?.discountAmount || 0);
              return {
                lineId: i.inventoryItemId,
                productId: i.productId!,
                productVariantId: i.productVariantId ?? null,
                quantity: i.quantity,
                unitPrice: i.unitPrice,
                lineDiscountAmount: (manual + promo).toFixed(4),
                pricingModeOverride: i.pricingSnapshot?.taxInclusive ? 'INCLUSIVE' : undefined,
              };
            }),
          }),
        });
        if (isCancelled || !res.ok) return;
        const json = await res.json();
        const data = (json?.data ?? json) as TaxCalculationResult;
        if (!isCancelled && data && Array.isArray(data.lines)) {
          setTaxPreview(data);
        }
      } catch {
        // Fallback cleanly to client estimate when offline or unauthenticated
      }
    }, 150);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [taxPreviewSignature, items, selectedTerminalId, branchId, customerId, linePromotionAllocations, setTaxPreview]);

  const customerOptions = useMemo<ComboboxOption[]>(() => {
    const walkInOption: ComboboxOption = {
      value: '__WALK_IN__',
      label: t('cartOps.cart.walkInLabel'),
      subLabel: requireCustomerOnSale
        ? t('cartOps.cart.walkInBlocked')
        : t('cartOps.cart.walkInDefaultSub'),
      badge: requireCustomerOnSale
        ? t('cartOps.cart.restrictedBadge')
        : t('cartOps.cart.defaultBadge'),
      keywords: ['walk-in', 'walkin', 'anonymous', 'retail'],
    };
    const mapped = customers.map((c) => ({
      value: c.id,
      label: `${c.name} (${c.code})`,
      subLabel:
        Number(c.availableCreditBalance) > 0
          ? t('cartOps.cart.storeCreditSub', {
              currency: currencySymbol,
              amount: Number(c.availableCreditBalance).toFixed(2),
            })
          : t('cartOps.cart.customerCodeSub', { code: c.code }),
      badge:
        Number(c.discountPercent) > 0
          ? t('cartOps.cart.vipBadge', { percent: c.discountPercent })
          : undefined,
      keywords: [c.name, c.code],
    }));
    return [walkInOption, ...mapped];
  }, [customers, currencySymbol, requireCustomerOnSale, t]);

  const handleSelectCustomerValue = async (rawVal: string) => {
    if (disabled) return;
    const val = rawVal === '__WALK_IN__' ? '' : rawVal;
    if (!val) {
      if (items.length > 0) {
        setIsRecalculating(true);
        try {
          const diff = await recalculatePOSCartForCustomerServerFn({
            data: {
              customerId: null,
              posTerminalId: selectedTerminalId || undefined,
              storeId: storeId || undefined,
              branchId: branchId || undefined,
              items: items.map((i) => ({
                inventoryItemId: i.inventoryItemId,
                productId: i.productId || i.inventoryItemId,
                productVariantId: i.productVariantId,
                unitOfMeasureId: i.unitOfMeasureId,
                name: i.name,
                quantity: i.quantity,
                unitPrice: i.unitPrice,
                currentPriceListCode: i.priceListCode,
                manualPrice: i.isManualPriceOverride ? i.unitPrice : undefined,
                manualPriceReason: i.manualPriceReason,
              })),
            },
          });

          if (diff && diff.hasPriceChanges) {
            setPendingCustomerChange({
              customerId: null,
              customerName: t('cartOps.cart.walkInName'),
              diff,
            });
            return;
          }
        } catch (err) {
          console.error('Error calculating customer price diff:', err);
        } finally {
          setIsRecalculating(false);
        }
      }

      setCustomer({
        customerId: null,
        customerName: null,
        discountPercent: '0.00',
        availableStoreCredit: '0.0000',
      });
      return;
    }

    const found = customers.find((c) => c.id === val);
    if (!found) return;

    if (items.length > 0) {
      setIsRecalculating(true);
      try {
        const diff = await recalculatePOSCartForCustomerServerFn({
          data: {
            customerId: found.id,
            posTerminalId: selectedTerminalId || undefined,
            storeId: storeId || undefined,
            branchId: branchId || undefined,
            items: items.map((i) => ({
              inventoryItemId: i.inventoryItemId,
              productId: i.productId || i.inventoryItemId,
              productVariantId: i.productVariantId,
              unitOfMeasureId: i.unitOfMeasureId,
              name: i.name,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              currentPriceListCode: i.priceListCode,
              manualPrice: i.isManualPriceOverride ? i.unitPrice : undefined,
              manualPriceReason: i.manualPriceReason,
            })),
          },
        });

        if (diff && diff.hasPriceChanges) {
          setPendingCustomerChange({
            customerId: found.id,
            customerName: found.name,
            diff,
          });
          return;
        }
      } catch (err) {
        console.error('Error calculating customer price diff:', err);
      } finally {
        setIsRecalculating(false);
      }
    }

    setCustomer({
      customerId: found.id,
      customerName: found.name,
      discountPercent: found.discountPercent,
      availableStoreCredit: found.availableCreditBalance,
    });
  };

  const handleOpenOverride = (item: POSCartItem) => {
    if (disabled) return;
    setOverrideItem(item);
    setOverrideDialogOpen(true);
  };

  const canQuickCreateCustomer = hasPermission('pos.customer.quick_create');
  const canApplyLineDiscount =
    allowDiscounts && (hasPermission('pos.discount.apply') || hasPermission('pos.discount.override'));
  const isMissingRequiredCustomer = requireCustomerOnSale && !customerId;

  const effectiveGrandTotal = taxPreview?.grandTotal ?? totals.grandTotal;
  const effectiveTaxTotal = taxPreview?.taxTotal ?? totals.taxTotal;
  const effectiveTaxableSubtotal = taxPreview?.taxableSubtotal ?? null;
  const effectiveSubtotal = taxPreview
    ? (Number(taxPreview.taxableSubtotal) + Number(totals.discountTotal)).toFixed(4)
    : totals.subtotal;

  const grandTotalNum = Number(effectiveGrandTotal);
  const roundedGrandTotal =
    roundingIncrement > 0
      ? Math.round(grandTotalNum / roundingIncrement) * roundingIncrement
      : grandTotalNum;

  return (
    <Card
      className={cn(
        'flex flex-col',
        isDrawer
          ? 'h-full border-0 rounded-none shadow-none'
          : 'lg:max-h-[calc(100vh-7.5rem)]',
        className,
      )}
    >
      <CustomerChangeConfirmationModal />
      <CustomerSelectorDrawer open={customerDrawerOpen} onOpenChange={setCustomerDrawerOpen} />
      <PosPriceOverrideDialog
        item={overrideItem}
        open={overrideDialogOpen}
        onOpenChange={setOverrideDialogOpen}
        currencySymbol={currencySymbol}
      />
      <PosHeldOrdersModal
        open={heldModalOpen}
        onOpenChange={setHeldModalOpen}
        initialTab={heldModalTab}
        currencySymbol={currencySymbol}
      />

      <CardHeader className="pb-3 border-b space-y-2.5 shrink-0">
        {/* Order Top Panel: Cart Title + Hold / Held Orders + Clear */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-primary" />
            <span>{t('cartOps.cart.title', { count: items.length })}</span>
            {resumedFromSuspendedCartId && (
              <Badge variant="secondary" className="text-[10px]">
                {t('cartOps.cart.resumedBadge')}
              </Badge>
            )}
          </CardTitle>

          <div className="flex items-center gap-1">
            {allowSuspendedCarts && (
              <>
                <PermissionGate anyOf={['pos.cart.suspend', 'pos.sale.create']}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled || items.length === 0}
                    onClick={() => {
                      if (disabled) return;
                      setHeldModalTab('hold');
                      setHeldModalOpen(true);
                    }}
                    className="h-7 px-2 text-xs gap-1"
                    title={t('cartOps.cart.holdTooltip')}
                  >
                    <PauseCircle className="w-3.5 h-3.5 text-amber-500" />
                    {t('cartOps.cart.holdBtn')}
                  </Button>
                </PermissionGate>

                <PermissionGate anyOf={['pos.cart.resume', 'pos.sale.create']}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled}
                    onClick={() => {
                      if (disabled) return;
                      setHeldModalTab('list');
                      setHeldModalOpen(true);
                    }}
                    className="h-7 px-2 text-xs gap-1"
                    title={t('cartOps.cart.heldTooltip')}
                  >
                    <Play className="w-3 h-3 text-primary" />
                    {t('cartOps.cart.heldBtn', { count: heldOrdersCount })}
                  </Button>
                </PermissionGate>
              </>
            )}

            {items.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  if (!disabled) clearCart();
                }}
                className="text-destructive h-7 px-2 text-xs"
              >
                {t('cartOps.cart.clearBtn')}
              </Button>
            )}
          </div>
        </div>

        {/* Searchable Customer Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-muted-foreground shrink-0" />
            <div className="flex-1 min-w-0">
              <PermissionGate
                anyOf={['pos.customer.select', 'pos.sale.create']}
                fallback={
                  <div className="text-xs text-muted-foreground px-2 py-1 border rounded">
                    {customerName || t('cartOps.cart.walkInLabel')}
                  </div>
                }
              >
                <Combobox
                  options={customerOptions}
                  value={customerId || '__WALK_IN__'}
                  onChange={handleSelectCustomerValue}
                  disabled={disabled || isRecalculating}
                  placeholder={t('cartOps.cart.selectCustomerPlaceholder')}
                  searchPlaceholder={t('cartOps.cart.searchCustomerPlaceholder')}
                  emptyText={t('cartOps.cart.noMatchingCustomers')}
                  allowClear={!requireCustomerOnSale && Boolean(customerId)}
                  clearLabel={t('cartOps.cart.resetWalkIn')}
                  triggerClassName="h-8 text-xs"
                  error={isMissingRequiredCustomer}
                  footerAction={
                    canQuickCreateCustomer
                      ? {
                          label: t('cartOps.cart.quickCreateCustomer'),
                          icon: <UserPlus className="w-3.5 h-3.5" />,
                          onClick: () => setCustomerDrawerOpen(true),
                        }
                      : undefined
                  }
                />
              </PermissionGate>
            </div>
          </div>

          {isMissingRequiredCustomer && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-1 rounded">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{t('cartOps.cart.customerRequiredPolicy')}</span>
            </div>
          )}

          {customerId && (
            <div className="flex items-center justify-between text-xs bg-muted/50 px-2.5 py-1.5 rounded">
              <span className="truncate">
                {t('cartOps.cart.customerPrefix')} <strong>{customerName}</strong>
              </span>
              {Number(availableStoreCredit) > 0 && (
                <Badge variant="secondary" className="text-[10px] shrink-0">
                  {t('cartOps.cart.creditBadge', {
                    currency: currencySymbol,
                    amount: Number(availableStoreCredit).toFixed(2),
                  })}
                </Badge>
              )}
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent
        className={cn(
          'flex-1 overflow-y-auto p-3 space-y-2',
          isDrawer ? 'min-h-0' : 'min-h-[180px]',
        )}
      >
        {items.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground text-sm">
            {t('cartOps.cart.emptyCart')}
          </div>
        ) : (
          items.map((item) => {
            const promoAlloc = linePromotionAllocations[item.inventoryItemId];
            const promoDiscNum = Number(promoAlloc?.discountAmount ?? 0);
            const lineFin = computeCartLineNetFinancials(item, promoAlloc?.discountAmount ?? '0');
            const netAfterPromo = lineFin.netLineTotal.toNumber();
            const qtyNum = Number(item.quantity);
            const availNum = Number(item.availableStock);
            const isOverStock = qtyNum > availNum;
            const lineGross = Math.max(0, qtyNum * Number(item.unitPrice || 0));

            return (
              <div
                key={item.inventoryItemId}
                className="p-2.5 rounded-lg border bg-card space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-foreground truncate">{item.name}</div>
                    {item.variantName && item.variantName !== 'Default' && (
                      <div className="text-[11px] text-muted-foreground truncate">
                        {t('cartOps.cart.variantPrefix', { variant: item.variantName })}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span className="text-muted-foreground font-mono text-[11px]">
                        {item.sku} • {currencySymbol}
                        {Number(item.unitPrice).toFixed(2)} / {item.unitSymbol}
                      </span>
                      <Badge
                        variant={isOverStock ? 'destructive' : 'outline'}
                        className="text-[9px] px-1 py-0 h-4"
                      >
                        {t('cartOps.cart.stockBadge', {
                          avail: availNum.toFixed(0),
                          unit: item.unitSymbol,
                        })}
                      </Badge>
                      {item.priceListCode && (
                        <Badge variant="outline" className="text-[10px] px-1 py-0 h-4">
                          {item.priceListCode}
                        </Badge>
                      )}
                      {item.priceSource === 'PRODUCT_FALLBACK' && (
                        <Badge
                          variant="secondary"
                          className="text-[10px] px-1 py-0 h-4 bg-amber-500/10 text-amber-600"
                        >
                          {t('cartOps.cart.fallbackBadge')}
                        </Badge>
                      )}
                      {item.isManualPriceOverride && (
                        <Badge
                          variant="secondary"
                          className="text-[10px] px-1 py-0 h-4 bg-purple-500/10 text-purple-600"
                        >
                          {t('cartOps.cart.overrideBadge')}
                        </Badge>
                      )}
                    </div>

                    {/* Per-Item Allocated Promotion / Coupon Discount Badge */}
                    {promoDiscNum > 0 && (
                      <div className="flex items-center gap-1 flex-wrap pt-1">
                        <Badge
                          variant="secondary"
                          className="text-[10px] px-1.5 py-0 h-4 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 gap-1"
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          {t('cartOps.cart.promoBadge', {
                            currency: currencySymbol,
                            amount: promoDiscNum.toFixed(2),
                          })}
                          {promoAlloc.appliedPromotions.length > 0
                            ? ` (${promoAlloc.appliedPromotions.map((p) => p.code).join(', ')})`
                            : ''}
                        </Badge>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <div className="text-end">
                      {promoDiscNum > 0 ? (
                        <>
                          <span className="block text-[10px] line-through text-muted-foreground">
                            {currencySymbol}
                            {Number(item.lineTotal).toFixed(2)}
                          </span>
                          <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                            {currencySymbol}
                            {netAfterPromo.toFixed(2)}
                          </span>
                        </>
                      ) : (
                        <span className="font-bold text-sm">
                          {currencySymbol}
                          {Number(item.lineTotal).toFixed(2)}
                        </span>
                      )}
                    </div>

                    {allowPriceOverride && (
                      <PermissionGate permission="pos.price.override">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={disabled}
                          aria-label={`${t('cartOps.cart.priceOverrideTitle')} (${item.name})`}
                          title={t('cartOps.cart.priceOverrideTitle')}
                          onClick={() => handleOpenOverride(item)}
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-primary-text"
                        >
                          <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                        </Button>
                      </PermissionGate>
                    )}

                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={disabled}
                      aria-label={t('cartOps.cart.removeItemAria', { name: item.name })}
                      onClick={() => {
                        if (!disabled) removeItem(item.inventoryItemId);
                      }}
                      className="h-7 w-7 p-0 text-destructive"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2 pt-1.5 border-t border-border/50">
                  <div className="space-y-1">
                    <Label
                      htmlFor={`cart-qty-${item.inventoryItemId}`}
                      className="text-[10px] font-medium text-muted-foreground block"
                    >
                      {t('cartOps.cart.qtyLabel', { unit: item.unitSymbol })}
                    </Label>
                    <NumberStepperInput
                      id={`cart-qty-${item.inventoryItemId}`}
                      size="sm"
                      min={1}
                      max={stockCheckMode === 'STRICT' && availNum > 0 ? availNum : undefined}
                      step={1}
                      disabled={disabled}
                      value={item.quantity}
                      ariaLabel={t('cartOps.cart.qtyAria', { name: item.name })}
                      onChange={(val) => {
                        if (!disabled) updateItemQuantity(item.inventoryItemId, val);
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor={`cart-disc-${item.inventoryItemId}`}
                      className="text-[10px] font-medium text-muted-foreground flex items-center gap-1"
                    >
                      <Tag className="w-2.5 h-2.5" />
                      <span>{t('cartOps.cart.discountLabel', { currency: currencySymbol.trim() })}</span>
                    </Label>
                    <NumberStepperInput
                      id={`cart-disc-${item.inventoryItemId}`}
                      size="sm"
                      min={0}
                      max={lineGross}
                      step={0.5}
                      precision={2}
                      disabled={disabled || !canApplyLineDiscount}
                      value={item.discountAmount}
                      ariaLabel={t('cartOps.cart.discountAria', { name: item.name })}
                      onChange={(val) => {
                        if (!disabled) updateItemDiscount(item.inventoryItemId, val);
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </CardContent>

      {/* Totals & Checkout CTA */}
      <div className="p-3 sm:p-4 border-t bg-muted/20 space-y-3 shrink-0">
        <PosPromotionPanel
          allowDiscounts={allowDiscounts}
          maxCashierDiscountPercent={maxCashierDiscountPercent}
          requireReasonOnDiscount={requireReasonOnDiscount}
          currencySymbol={currencySymbol}
          branchId={branchId}
          storeId={storeId}
        />

        <div aria-live="polite" className="space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t('cartOps.cart.subtotal')}</span>
            <span>
              {currencySymbol}
              {Number(effectiveSubtotal).toFixed(2)}
            </span>
          </div>
          {Number(totals.manualDiscountTotal) > 0 && (
            <div className="flex justify-between text-[var(--status-amber-text)]">
              <span>{t('cartOps.cart.manualDiscounts')}</span>
              <span>
                -{currencySymbol}
                {Number(totals.manualDiscountTotal).toFixed(2)}
              </span>
            </div>
          )}
          {Number(totals.promotionDiscountTotal) > 0 && (
            <div className="flex justify-between text-[var(--status-emerald-text)]">
              <span>{t('cartOps.cart.promoDiscounts')}</span>
              <span>
                -{currencySymbol}
                {Number(totals.promotionDiscountTotal).toFixed(2)}
              </span>
            </div>
          )}
          {effectiveTaxableSubtotal !== null && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t('translation:common.pos.taxableAmount', 'Taxable Amount')}
              </span>
              <span>
                {currencySymbol}
                {Number(effectiveTaxableSubtotal).toFixed(2)}
              </span>
            </div>
          )}
          {taxPreview?.taxSummary && taxPreview.taxSummary.length > 0 ? (
            <>
              {taxPreview.taxSummary.map((ts, idx) => (
                <div key={`${ts.taxCode}-${idx}`} className="flex justify-between text-[11px] text-muted-foreground">
                  <span>
                    {ts.taxName} ({Number(ts.appliedRate).toFixed(2)}%)
                  </span>
                  <span>
                    {currencySymbol}
                    {Number(ts.taxAmount).toFixed(2)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('cartOps.cart.tax')}</span>
                <span>
                  {currencySymbol}
                  {Number(effectiveTaxTotal).toFixed(2)}
                </span>
              </div>
            </>
          ) : (
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('cartOps.cart.tax')}</span>
              <span>
                {currencySymbol}
                {Number(effectiveTaxTotal).toFixed(2)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold pt-1 border-t">
            <span>{t('cartOps.cart.grandTotal')}</span>
            <span className="text-primary">
              {currencySymbol}
              {roundedGrandTotal.toFixed(2)}
            </span>
          </div>
        </div>

        <PermissionGate
          permission="pos.sale.create"
          fallback={
            <Button className="w-full" size="lg" disabled>
              {t('cartOps.cart.missingPermission')}
            </Button>
          }
        >
          <Button
            className="w-full"
            size="lg"
            disabled={disabled || items.length === 0 || isMissingRequiredCustomer}
            onClick={() => {
              if (!disabled) onProceedToPayment();
            }}
          >
            <CreditCard className="w-4 h-4 me-2" />
            {t('cartOps.cart.settleAndPay', {
              currency: currencySymbol,
              total: roundedGrandTotal.toFixed(2),
            })}
          </Button>
        </PermissionGate>
      </div>
    </Card>
  );
}
