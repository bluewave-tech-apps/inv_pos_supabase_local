/**
 * Point of Sale (POS) Terminal Cashier Route
 * Features: 010-transactions-management & 014-pos-management-module
 * @module routes/pos/index
 */

import React, { useState, useEffect, useMemo } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Monitor,
  Clock,
  Receipt,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Settings2,
  Lock,
  Printer,
  ShoppingCart,
  Tag,
  Store,
} from 'lucide-react';
import i18nInstance from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  lookupPOSProductsServerFn,
  listCustomersServerFn,
  executePOSCheckoutServerFn,
  listSuspendedPOSCartsServerFn,
} from '@/modules/pos/api/pos-checkout.api';
import { resolveEffectivePosSettingsServerFn } from '@/modules/pos/api/pos-settings.api';
import { usePosActiveTerminalSession } from '@/modules/pos/hooks/usePosActiveTerminalSession';
import { usePosChannelPaymentMethods } from '@/modules/pos/hooks/usePosChannelPaymentMethods';
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store';
import { POSProductGrid, type ActivePosPriceListSummary } from '@/modules/pos/components/POSProductGrid';
import { POSCart } from '@/modules/pos/components/POSCart';
import { PosSessionLockOverlay } from '@/modules/pos/components/PosSessionLockOverlay';
import {
  POSPaymentModal,
  type SplitPaymentLine,
} from '@/modules/pos/components/POSPaymentModal';
import { PosReturnExchangeWorkbench } from '@/modules/pos/components/PosReturnExchangeWorkbench';
import { PosCheckoutReceiptModal } from '@/modules/pos/components/receipt/PosCheckoutReceiptModal';
import { formatPosMoney } from '@/modules/pos/utils/pos-format';
import type { POSCheckoutResult } from '@/modules/pos/services/pos-sales.service';
import { PermissionGate, ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';

export const Route = createFileRoute('/pos/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.indexTitle'),
      description: i18nInstance.t('pos:opsSeo.indexDesc'),
    }),
  }),
  component: POSTerminalCashierPage,
});

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EGP: 'EGP ',
  EUR: '€',
  GBP: '£',
  SAR: 'SAR ',
  AED: 'AED ',
};

function POSTerminalCashierPage() {
  const { t, i18n } = useTranslation('pos');
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [isIdleLocked, setIsIdleLocked] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<POSCheckoutResult | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [pendingAutoPrint, setPendingAutoPrint] = useState(false);
  const [printRequestNonce, setPrintRequestNonce] = useState(0);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const { roles, hasPermission } = useAuthorization();

  const {
    selectedTerminalId,
    selectedSessionId,
    selectedWarehouseId,
    selectedRegisterSessionId,
    resumedFromSuspendedCartId,
    customerId,
    availableStoreCredit,
    items,
    appliedCoupons,
    appliedPromotionCodes,
    overrideReason,
    approvedByEmployeeId,
    overrideApprovalId,
    taxPreview,
    clearCart,
    getTotals,
  } = usePOSCartStore();

  const {
    terminals,
    activeTerminal,
    activeTerminalId,
    activeSessionId,
    activeWarehouseId,
    isLoadingTerminals,
    hasOpenSession,
    isSessionBlocked,
    refetchTerminals,
    selectTerminal,
    openSession,
    isOpeningSession,
    openSessionError,
    resetOpenSessionError,
  } = usePosActiveTerminalSession();

  const effectiveTerminalId = activeTerminalId ?? selectedTerminalId;
  const effectiveSessionId = activeSessionId ?? selectedSessionId;
  const effectiveWarehouseId = activeWarehouseId ?? selectedWarehouseId;

  useEffect(() => {
    if (!hasOpenSession) {
      setIsPaymentModalOpen(false);
      setIsRefundModalOpen(false);
      setIsMobileCartOpen(false);
    }
  }, [hasOpenSession]);

  const terminalOptions = useMemo<ComboboxOption[]>(
    () =>
      terminals.map((term) => ({
        value: term.id,
        label: `${term.code} — ${term.name}`,
        subLabel: term.defaultWarehouseName || undefined,
        keywords: [term.code, term.name, term.defaultWarehouseName || ''],
      })),
    [terminals]
  );

  // Load effective hierarchical POS settings for active terminal (TERMINAL -> STORE -> BRANCH -> COMPANY -> DEFAULT)
  const { data: resolvedSettings } = useQuery({
    queryKey: [
      'pos-effective-settings',
      selectedTerminalId,
      activeTerminal?.branchId,
      activeTerminal?.storeId,
    ],
    enabled: Boolean(selectedTerminalId || activeTerminal?.id),
    queryFn: () =>
      resolveEffectivePosSettingsServerFn({
        data: {
          posTerminalId: selectedTerminalId || activeTerminal?.id || undefined,
          branchId: activeTerminal?.branchId || undefined,
          storeId: activeTerminal?.storeId || undefined,
        },
      }),
  });

  // Load effective Sales Channel & Terminal payment methods
  const channelPayments = usePosChannelPaymentMethods(effectiveTerminalId);
  const canManageChannelPayments =
    hasPermission('sales_channels.payments.manage') ||
    hasPermission('sales_channels.payments.view');
  const activeChannelDisplayName = useMemo(() => {
    const isAr = i18n.language.toLowerCase().startsWith('ar');
    const name = isAr
      ? channelPayments.salesChannelNameAr ||
        activeTerminal?.salesChannelNameAr ||
        channelPayments.salesChannelName ||
        activeTerminal?.salesChannelName
      : channelPayments.salesChannelName ||
        activeTerminal?.salesChannelName ||
        channelPayments.salesChannelNameAr ||
        activeTerminal?.salesChannelNameAr;
    return name || channelPayments.salesChannelCode || activeTerminal?.salesChannelCode || null;
  }, [i18n.language, channelPayments, activeTerminal]);

  // Load suspended/held carts count for top panel badge
  const { data: suspendedCarts = [] } = useQuery({
    queryKey: ['pos-suspended-carts', selectedTerminalId],
    enabled: Boolean(selectedTerminalId),
    queryFn: () =>
      listSuspendedPOSCartsServerFn({
        data: {
          terminalId: selectedTerminalId || undefined,
          status: 'SUSPENDED',
        },
      }),
  });

  // Extract resolved POS settings with fallback defaults
  const generalSettings = resolvedSettings?.values?.GENERAL ?? {};
  const checkoutSettings = resolvedSettings?.values?.CHECKOUT ?? {};
  const paymentSettings = resolvedSettings?.values?.PAYMENT ?? {};
  const inventorySettings = resolvedSettings?.values?.INVENTORY ?? {};
  const receiptSettings = resolvedSettings?.values?.RECEIPT ?? {};

  const settingsCurrencyCode = String(generalSettings.default_currency_code ?? 'USD').toUpperCase();
  const requireCustomerOnSale = Boolean(generalSettings.require_customer_on_sale ?? false);
  const autoLogoutMinutes = Number(generalSettings.auto_logout_minutes ?? 0);
  const maxCashierRefundAmount = Number(generalSettings.max_cashier_refund_amount ?? 1000);
  const maxRefundWithoutApproval = Number(generalSettings.max_refund_without_approval ?? 500);

  const maxCashierDiscountPercent = Number(checkoutSettings.max_cashier_discount_percent ?? 15);
  const requirePriceList = Boolean(checkoutSettings.require_price_list ?? false);
  const allowPriceOverride = Boolean(checkoutSettings.allow_price_override ?? true);
  const requireReasonOnDiscount = Boolean(checkoutSettings.require_reason_on_discount ?? true);
  const allowSuspendedCarts = Boolean(checkoutSettings.allow_suspended_carts ?? true);
  const enableBarcodeAutoAdd = Boolean(checkoutSettings.enable_barcode_auto_add ?? true);
  const roundingIncrement = Number(checkoutSettings.rounding_increment ?? 0);

  const allowSplitPayments = Boolean(paymentSettings.allow_split_payments ?? true);
  const maxPaymentMethodsPerSale = Number(paymentSettings.max_payment_methods_per_sale ?? 4);
  const allowOverTenderCashOnly = Boolean(paymentSettings.allow_over_tender_cash_only ?? true);
  const requireReferenceForCard = Boolean(paymentSettings.require_reference_for_card ?? false);

  const returnWindowDays = Number(inventorySettings.return_window_days ?? 30);
  const stockCheckMode: 'STRICT' | 'WARN' =
    inventorySettings.default_stock_check_mode === 'WARN' ? 'WARN' : 'STRICT';
  const allowCrossBranchWarehouseView = Boolean(
    inventorySettings.allow_cross_branch_warehouse_view ?? false
  );

  const autoPrintAfterCheckout = Boolean(receiptSettings.auto_print_after_checkout ?? false);

  // Inactivity Auto-Lock timer driven by GENERAL.auto_logout_minutes
  useEffect(() => {
    if (!autoLogoutMinutes || autoLogoutMinutes <= 0) return;
    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setIsIdleLocked(true);
      }, autoLogoutMinutes * 60 * 1000);
    };
    resetTimer();
    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('pointerdown', resetTimer);
    window.addEventListener('touchstart', resetTimer);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('touchstart', resetTimer);
    };
  }, [autoLogoutMinutes]);

  const {
    data: products = [],
    isLoading: isProductsLoading,
    refetch: refetchProducts,
  } = useQuery({
    queryKey: [
      'pos-products',
      selectedWarehouseId,
      searchQuery,
      inStockOnly,
      allowCrossBranchWarehouseView,
      selectedTerminalId,
      customerId,
    ],
    enabled: Boolean(selectedWarehouseId),
    queryFn: () =>
      lookupPOSProductsServerFn({
        data: {
          warehouseId: selectedWarehouseId!,
          search: searchQuery || undefined,
          limit: 40,
          inStockOnly,
          includeOtherWarehouses: allowCrossBranchWarehouseView,
          posTerminalId: selectedTerminalId || undefined,
          customerId: customerId ?? null,
        },
      }),
  });

  const activePriceList = useMemo<ActivePosPriceListSummary | null>(() => {
    const fromProducts = products[0];
    if (fromProducts?.activePriceListCode) {
      return {
        code: fromProducts.activePriceListCode,
        name: fromProducts.activePriceListName || fromProducts.activePriceListCode,
        versionNumber: fromProducts.activePriceListVersionNumber,
        scope: fromProducts.activePriceListScope,
        currencyCode: fromProducts.activePriceListCurrencyCode,
        currencySymbol: fromProducts.activePriceListCurrencySymbol,
        taxInclusive: fromProducts.activePriceListTaxInclusive,
      };
    }
    const termPl = activeTerminal?.defaultPriceList;
    if (termPl?.isEffectiveActive) {
      return {
        code: termPl.code,
        name: termPl.name,
        versionNumber: termPl.activeVersionNumber,
        scope: 'POS_TERMINAL',
        currencyCode: termPl.currencyCode,
        currencySymbol: termPl.currencySymbol,
        taxInclusive: termPl.taxInclusive,
      };
    }
    return null;
  }, [products, activeTerminal]);

  const currencyCode = (
    activePriceList?.currencyCode ||
    activeTerminal?.defaultCurrencyCode ||
    settingsCurrencyCode ||
    'USD'
  ).toUpperCase();

  const currencySymbol =
    activePriceList?.currencySymbol ||
    activeTerminal?.defaultCurrencySymbol ||
    CURRENCY_SYMBOLS[currencyCode] ||
    `${currencyCode} `;

  const { data: customers = [] } = useQuery({
    queryKey: ['pos-customers'],
    queryFn: () => listCustomersServerFn({ data: { onlyActive: true, limit: 100 } }),
  });

  const checkoutMutation = useMutation({
    mutationFn: (payments: SplitPaymentLine[]) => {
      if (!effectiveTerminalId || !effectiveSessionId) {
        throw new Error(t('opsRoutes.index.sessionRequiredError'));
      }
      return executePOSCheckoutServerFn({
        data: {
          posTerminalId: effectiveTerminalId,
          posSessionId: effectiveSessionId,
          registerSessionId: selectedRegisterSessionId || null,
          customerId,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          salesChannelId:
            channelPayments.salesChannelId ?? activeTerminal?.salesChannelId ?? null,
          couponCodes: appliedCoupons,
          promotionCodes: appliedPromotionCodes,
          resumedFromSuspendedCartId: resumedFromSuspendedCartId || null,
          overrideReason: overrideReason || null,
          approvedByEmployeeId: approvedByEmployeeId || null,
          approvalId: overrideApprovalId || null,
          idempotencyKey: `POS-${effectiveTerminalId}-${crypto.randomUUID()}`,
          items: items.map((i) => ({
            inventoryItemId: i.inventoryItemId,
            warehouseId: i.warehouseId || effectiveWarehouseId || null,
            quantity: i.quantity,
            unitOfMeasureId: i.unitOfMeasureId,
            unitPrice: i.unitPrice,
            discountAmount: i.discountAmount,
            taxRatePercent: i.taxRatePercent,
            taxAmount: i.taxAmount,
            priceListId: i.priceListId,
            priceListVersionId: i.priceListVersionId,
            basePrice: i.basePrice,
            priceSource: i.priceSource,
            pricingSnapshot: i.pricingSnapshot,
            isManualPriceOverride: i.isManualPriceOverride,
            manualPriceReason: i.manualPriceReason,
            approvedByUserId: i.approvedByUserId,
            approvalId: i.approvalId ?? null,
          })),
          payments: payments.map((p) => ({
            paymentMethod: p.paymentMethod,
            paymentMethodCode: p.paymentMethodCode ?? null,
            paymentMethodId: p.paymentMethodId ?? null,
            salesChannelPaymentMethodId: p.salesChannelPaymentMethodId ?? null,
            amount: p.amount,
            paymentReference: p.paymentReference || null,
          })),
        },
      });
    },
    onSuccess: (res) => {
      setLastReceipt(res);
      setCheckoutError(null);
      setIsPaymentModalOpen(false);
      setIsReceiptModalOpen(true);
      const shouldAutoPrint =
        res.printPayload?.receiptSettings?.autoPrintAfterCheckout ?? autoPrintAfterCheckout;
      setPendingAutoPrint(Boolean(shouldAutoPrint));
      clearCart();
      refetchProducts();
      queryClient.invalidateQueries({ queryKey: ['pos-suspended-carts'] });
    },
    onError: (err: any) => {
      setCheckoutError(err?.message || t('opsRoutes.index.checkoutFailed'));
      void refetchTerminals();
    },
  });

  const totals = getTotals();

  const grandTotalNum = Number(taxPreview?.grandTotal ?? totals.grandTotal);
  const roundedGrandTotal =
    roundingIncrement > 0
      ? Math.round(grandTotalNum / roundingIncrement) * roundingIncrement
      : grandTotalNum;
  const roundedGrandTotalStr = roundedGrandTotal.toFixed(2);

  const totalItemUnits = useMemo(
    () => items.reduce((sum, i) => sum + Number(i.quantity || 0), 0),
    [items]
  );

  const roleCheckItems = [
    { label: t('opsRoutes.index.permChecks.saleCreate'), perm: 'pos.sale.create' },
    { label: t('opsRoutes.index.permChecks.productLookup'), perm: 'pos.product.lookup' },
    { label: t('opsRoutes.index.permChecks.customerSelect'), perm: 'pos.customer.select' },
    { label: t('opsRoutes.index.permChecks.customerQuickCreate'), perm: 'pos.customer.quick_create' },
    { label: t('opsRoutes.index.permChecks.cartSuspend'), perm: 'pos.cart.suspend' },
    { label: t('opsRoutes.index.permChecks.cartResume'), perm: 'pos.cart.resume' },
    { label: t('opsRoutes.index.permChecks.discountApply'), perm: 'pos.discount.apply' },
    { label: t('opsRoutes.index.permChecks.priceOverride'), perm: 'pos.price.override' },
    { label: t('opsRoutes.index.permChecks.returnCreate'), perm: 'pos.return.create' },
    { label: t('opsRoutes.index.permChecks.returnOverride'), perm: 'pos.return.override' },
  ];

  return (
    <ScreenGuard screenKey="pos.terminal">
      <div className="p-3 sm:p-4 md:p-6 pb-24 lg:pb-6 space-y-4 max-w-[1600px] mx-auto">
        {/* Inactivity Auto-Lock Overlay (Non-Dismissible; must verify PIN) */}
        <Dialog open={isIdleLocked} onOpenChange={() => {}}>
          <DialogContent
            className="sm:max-w-md text-center [&>button]:hidden"
            onInteractOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => e.preventDefault()}
          >
            <DialogHeader>
              <DialogTitle className="flex items-center justify-center gap-2">
                <Lock className="w-5 h-5 text-amber-500" />
                {t('opsRoutes.index.autoLockedTitle')}
              </DialogTitle>
              <DialogDescription>
                {t('opsRoutes.index.autoLockedDesc', { minutes: autoLogoutMinutes })}
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-center gap-2 pt-2">
              <Button asChild>
                <Link to="/pos/pin">{t('opsRoutes.index.verifyOperatorPin')}</Link>
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Returns & Refunds Modal (Permission + Terminal Capability + Session Gated) */}
        <Dialog open={isRefundModalOpen && hasOpenSession} onOpenChange={setIsRefundModalOpen}>
          <DialogContent className="w-[95vw] max-w-6xl sm:max-w-6xl max-h-[92dvh] flex flex-col gap-0 p-0 overflow-hidden">
            <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pe-12">
              <DialogTitle className="flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-primary" />
                {t('opsRoutes.index.returnsModalTitle')}
              </DialogTitle>
              <DialogDescription>
                {t('opsRoutes.index.returnsModalDesc', {
                  terminal: activeTerminal?.code || selectedTerminalId || '',
                })}
              </DialogDescription>
            </DialogHeader>
            <div className="flex-1 overflow-y-auto px-6 py-5">
              <PosReturnExchangeWorkbench
                terminalId={selectedTerminalId || activeTerminal?.id || ''}
                posSessionId={selectedSessionId || activeTerminal?.activeSessionId || ''}
                registerSessionId={selectedRegisterSessionId}
                defaultWarehouseId={
                  selectedWarehouseId || activeTerminal?.defaultWarehouseId || ''
                }
                returnWindowDays={returnWindowDays}
                maxCashierRefundAmount={maxCashierRefundAmount}
                maxRefundWithoutApproval={maxRefundWithoutApproval}
                currencySymbol={currencySymbol}
              />
            </div>
          </DialogContent>
        </Dialog>

        {/* Terminal Top Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b pb-4">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
              <Monitor className="w-5 h-5 sm:w-6 sm:h-6 text-primary shrink-0" />
              <span className="truncate">{t('opsRoutes.index.headerTitle')}</span>
            </h1>
            <p className="text-xs text-muted-foreground">
              {t('opsRoutes.index.headerSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PermissionGate anyOf={['pos.terminal.view', 'pos.sale.create']}>
              <div className="w-full sm:w-[260px]">
                <Combobox
                  options={terminalOptions}
                  value={effectiveTerminalId || ''}
                  onChange={(val) => {
                    selectTerminal(val);
                  }}
                  placeholder={
                    terminals.length === 0
                      ? t('opsRoutes.index.noActiveTerminals')
                      : t('opsRoutes.index.selectTerminalPlaceholder')
                  }
                  searchPlaceholder={t('opsRoutes.index.searchTerminalPlaceholder')}
                  emptyText={t('opsRoutes.index.emptyTerminals')}
                  triggerClassName="h-9 text-xs font-medium"
                />
              </div>
            </PermissionGate>

            <Badge
              variant={hasOpenSession ? 'default' : 'destructive'}
              className="flex items-center gap-1 py-1"
            >
              <Clock className="w-3.5 h-3.5" />
              {hasOpenSession
                ? t('opsRoutes.index.sessionOpenBadge', { id: effectiveSessionId })
                : t('opsRoutes.index.noOpenSessionBadge')}
            </Badge>

            {activeChannelDisplayName && (
              <Badge
                variant="outline"
                className="flex items-center gap-1 py-1 border-emerald-500/30 bg-emerald-500/5 text-xs"
                title={t('opsRoutes.index.activeChannelBadge', {
                  channel: activeChannelDisplayName,
                })}
              >
                <Store className="w-3 h-3 text-emerald-600" />
                <span className="truncate max-w-[160px]">{activeChannelDisplayName}</span>
              </Badge>
            )}

            {activePriceList && (
              <Badge
                variant="outline"
                className="flex items-center gap-1 py-1 border-primary/30 bg-primary/5 text-xs"
                title={t('opsRoutes.index.activePriceListTitle', {
                  name: activePriceList.name,
                  code: activePriceList.code,
                })}
              >
                <Tag className="w-3 h-3 text-primary" />
                <span className="font-mono">{activePriceList.code}</span>
                {activePriceList.currencyCode && (
                  <span className="text-muted-foreground">· {activePriceList.currencyCode}</span>
                )}
              </Badge>
            )}

            {/* Returns & Refunds Modal Trigger (gated by role/permission, terminal capability & open session) */}
            {activeTerminal?.allowReturns !== false && (
              <PermissionGate anyOf={['pos.return.create', 'refunds.request.create_pos']}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!hasOpenSession}
                  title={
                    !hasOpenSession
                      ? t('opsRoutes.index.openSessionBeforeReturns')
                      : undefined
                  }
                  onClick={() => {
                    if (hasOpenSession) {
                      setIsRefundModalOpen(true);
                    }
                  }}
                  className="gap-1.5 text-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-primary" />
                  {t('opsRoutes.index.returnsRefundsButton')}
                </Button>
              </PermissionGate>
            )}

            <PermissionGate anyOf={['pos.session.view', 'pos.session.open', 'pos.sale.create']}>
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link to="/pos/sessions">
                  {t('opsRoutes.index.manageDrawerSession')}
                </Link>
              </Button>
            </PermissionGate>

            {/* Role Checker & Active POS Settings Inspector Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  title={t('opsRoutes.index.inspectRolesTitle')}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  {t('opsRoutes.index.rolesPolicyButton')}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[min(20rem,calc(100vw-1.5rem))] p-3 space-y-3 text-xs" align="end">
                <div className="space-y-1 border-b pb-2">
                  <div className="font-semibold flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                      {t('opsRoutes.index.activeOperatorRoles')}
                    </span>
                    <Badge variant="secondary" className="text-[10px]">
                      {t('opsRoutes.index.rolesCount', { count: roles.length })}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {roles.length === 0 ? (
                      <span className="text-muted-foreground">
                        {t('opsRoutes.index.noRolesAssigned')}
                      </span>
                    ) : (
                      roles.map((r) => (
                        <Badge key={r.roleKey} variant="outline" className="text-[10px]">
                          {r.roleName}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>

                <div className="space-y-1 border-b pb-2">
                  <div className="font-semibold text-[11px] uppercase tracking-wider text-muted-foreground">
                    {t('opsRoutes.index.permissionChecksTitle')}
                  </div>
                  <div className="grid grid-cols-1 gap-1 pt-1">
                    {roleCheckItems.map((rc) => {
                      const allowed = hasPermission(rc.perm);
                      return (
                        <div key={rc.perm} className="flex items-center justify-between">
                          <span className="text-muted-foreground">{rc.label}</span>
                          <Badge
                            variant={allowed ? 'default' : 'destructive'}
                            className="text-[9px] px-1.5 py-0 h-4"
                          >
                            {allowed ? t('opsRoutes.index.allowed') : t('opsRoutes.index.denied')}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="font-semibold text-[11px] uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Settings2 className="w-3.5 h-3.5" />
                      {t('opsRoutes.index.appliedSettingsTitle')}
                    </span>
                    <PermissionGate anyOf={['pos.settings.view', 'pos.settings.manage']}>
                      <Link
                        to="/pos/admin/settings/general"
                        className="text-[10px] text-primary hover:underline"
                      >
                        {t('opsRoutes.index.configure')}
                      </Link>
                    </PermissionGate>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] pt-1">
                    <span className="text-muted-foreground">{t('opsRoutes.index.settingCurrency')}</span>
                    <span className="font-mono font-medium text-end">{currencyCode}</span>
                    <span className="text-muted-foreground">{t('opsRoutes.index.settingStockCheck')}</span>
                    <span className="font-mono font-medium text-end">{stockCheckMode}</span>
                    <span className="text-muted-foreground">{t('opsRoutes.index.settingBarcodeAutoAdd')}</span>
                    <span className="font-mono font-medium text-end">
                      {enableBarcodeAutoAdd ? t('opsRoutes.index.on') : t('opsRoutes.index.off')}
                    </span>
                    <span className="text-muted-foreground">{t('opsRoutes.index.settingRequireCustomer')}</span>
                    <span className="font-mono font-medium text-end">
                      {requireCustomerOnSale ? t('opsRoutes.common.yes') : t('opsRoutes.common.no')}
                    </span>
                    <span className="text-muted-foreground">{t('opsRoutes.index.settingMaxCashierDisc')}</span>
                    <span className="font-mono font-medium text-end">
                      {maxCashierDiscountPercent}%
                    </span>
                    <span className="text-muted-foreground">{t('opsRoutes.index.settingReturnWindow')}</span>
                    <span className="font-mono font-medium text-end">
                      {t('opsRoutes.index.daysShort', { days: returnWindowDays })}
                    </span>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            <Button
              variant="ghost"
              size="icon"
              aria-label={t('common.refresh', 'Refresh')}
              title={t('common.refresh', 'Refresh')}
              onClick={() => {
                refetchTerminals();
                refetchProducts();
              }}
              className="h-9 w-9"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {checkoutError && (
          <div role="alert" className="p-3 rounded-lg border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-[var(--status-rose-text)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{checkoutError}</span>
          </div>
        )}

        {lastReceipt && (
          <Card role="status" aria-live="polite" className="border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] print:hidden">
            <CardContent className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--status-emerald-text)]" aria-hidden="true" />
                <span className="flex flex-wrap items-center gap-x-1.5">
                  {t('opsRoutes.index.postedInvoice')}{' '}
                  <strong>{lastReceipt.invoiceNumber}</strong> — {t('opsRoutes.index.totalLabel')}{' '}
                  <strong className="font-mono-numbers">
                    {formatPosMoney(
                      lastReceipt.totalAmount,
                      lastReceipt.printPayload?.currency ?? { code: currencyCode, symbol: currencySymbol.trim() }
                    )}
                  </strong>{' '}
                  | {t('opsRoutes.index.changeDueLabel')}{' '}
                  <strong className="font-mono-numbers">
                    {formatPosMoney(
                      lastReceipt.changeDue,
                      lastReceipt.printPayload?.currency ?? { code: currencyCode, symbol: currencySymbol.trim() }
                    )}
                  </strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => setIsReceiptModalOpen(true)}
                >
                  <Receipt className="w-3.5 h-3.5 me-1" />
                  {t('opsRoutes.index.viewReceipt')}
                </Button>
                <PermissionGate anyOf={['pos.receipt.print', 'pos.sale.create']}>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPrintRequestNonce((n) => n + 1)}
                  >
                    <Printer className="w-3.5 h-3.5 me-1" />
                    {t('opsRoutes.index.printReceipt')}
                  </Button>
                </PermissionGate>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/pos/receipt/$invoiceId" params={{ invoiceId: lastReceipt.invoiceId }}>
                    {t('opsRoutes.index.fullReceipt')}
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setLastReceipt(null);
                    setIsReceiptModalOpen(false);
                  }}
                >
                  {t('opsRoutes.index.dismiss')}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Main Split View: Product Grid (Left) + Sticky Active Cart (Right on lg+), blocked until OPEN session */}
        <PosSessionLockOverlay
          isLocked={isSessionBlocked}
          isLoading={isLoadingTerminals}
          terminal={activeTerminal}
          terminals={terminals}
          currencySymbol={currencySymbol}
          onOpenSession={openSession}
          isOpeningSession={isOpeningSession}
          openSessionError={openSessionError}
          onResetOpenSessionError={resetOpenSessionError}
          onRefresh={() => {
            void refetchTerminals();
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-6 items-start">
            <div className="lg:col-span-7 xl:col-span-8 min-w-0">
              <POSProductGrid
                products={products}
                isLoading={isProductsLoading}
                onSearchChange={setSearchQuery}
                warehouseId={effectiveWarehouseId}
                terminalId={effectiveTerminalId}
                storeId={activeTerminal?.storeId}
                branchId={activeTerminal?.branchId}
                currencySymbol={currencySymbol}
                enableBarcodeAutoAdd={enableBarcodeAutoAdd}
                stockCheckMode={stockCheckMode}
                requirePriceList={requirePriceList}
                allowPriceOverride={allowPriceOverride}
                activePriceList={activePriceList}
                inStockOnly={inStockOnly}
                onInStockOnlyChange={setInStockOnly}
                disabled={!hasOpenSession}
              />
            </div>
            <div className="hidden lg:block lg:col-span-5 xl:col-span-4 lg:sticky lg:top-4 min-w-0">
              <POSCart
                customers={customers}
                storeId={activeTerminal?.storeId}
                branchId={activeTerminal?.branchId}
                onProceedToPayment={() => {
                  if (hasOpenSession) {
                    setIsPaymentModalOpen(true);
                  }
                }}
                heldOrdersCount={suspendedCarts.length}
                currencySymbol={currencySymbol}
                requireCustomerOnSale={requireCustomerOnSale}
                allowSuspendedCarts={allowSuspendedCarts}
                allowPriceOverride={allowPriceOverride}
                allowDiscounts={activeTerminal?.allowDiscounts !== false}
                maxCashierDiscountPercent={maxCashierDiscountPercent}
                requireReasonOnDiscount={requireReasonOnDiscount}
                stockCheckMode={stockCheckMode}
                roundingIncrement={roundingIncrement}
                disabled={!hasOpenSession}
              />
            </div>
          </div>
        </PosSessionLockOverlay>

        {/* Mobile / Tablet Sticky Bottom Cart Summary Bar (< lg) */}
        <div
          aria-live="polite"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border apple-glass px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-(--shadow-md)"
        >
          <div className="flex items-center justify-between gap-3 max-w-[1600px] mx-auto">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {!hasOpenSession ? (
                  <Badge variant="destructive" className="text-xs font-semibold gap-1">
                    <Lock className="w-3 h-3" />
                    {t('opsRoutes.index.noOpenSessionBadge')}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-xs font-semibold tabular-nums">
                    {t('opsRoutes.index.mobileCartSummary', {
                      count: items.length,
                      qty: Number.isInteger(totalItemUnits) ? totalItemUnits : totalItemUnits.toFixed(2),
                    })}
                  </Badge>
                )}
              </div>
              <div className="text-sm font-bold text-primary tabular-nums truncate pt-0.5">
                {hasOpenSession ? (
                  <>
                    {currencySymbol}
                    {roundedGrandTotalStr}
                  </>
                ) : (
                  <span className="text-xs font-normal text-muted-foreground">
                    {t('opsRoutes.index.openSessionEnableCheckout')}
                  </span>
                )}
              </div>
            </div>
            <Button
              type="button"
              size="lg"
              disabled={!hasOpenSession}
              onClick={() => {
                if (hasOpenSession) {
                  setIsMobileCartOpen(true);
                }
              }}
              className="shrink-0 gap-2"
            >
              {hasOpenSession ? (
                <>
                  <ShoppingCart className="w-4 h-4" />
                  <span>{t('opsRoutes.index.viewCartAndPay')}</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>{t('opsRoutes.index.sessionLocked')}</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Mobile / Tablet Slide-Over Cart Sheet (< lg) */}
        <Sheet open={isMobileCartOpen} onOpenChange={setIsMobileCartOpen}>
          <SheetContent
            side={i18n.language.startsWith('ar') ? 'left' : 'right'}
            className="w-full sm:max-w-md p-0 flex flex-col overflow-hidden"
          >
            <SheetTitle className="sr-only">{t('opsRoutes.index.sheetTitle')}</SheetTitle>
            <SheetDescription className="sr-only">
              {t('opsRoutes.index.sheetDescription')}
            </SheetDescription>
            <div className="flex-1 min-h-0 flex flex-col pt-8">
              <POSCart
                isDrawer
                customers={customers}
                storeId={activeTerminal?.storeId}
                branchId={activeTerminal?.branchId}
                onProceedToPayment={() => {
                  if (!hasOpenSession) return;
                  setIsMobileCartOpen(false);
                  setIsPaymentModalOpen(true);
                }}
                heldOrdersCount={suspendedCarts.length}
                currencySymbol={currencySymbol}
                requireCustomerOnSale={requireCustomerOnSale}
                allowSuspendedCarts={allowSuspendedCarts}
                allowPriceOverride={allowPriceOverride}
                allowDiscounts={activeTerminal?.allowDiscounts !== false}
                maxCashierDiscountPercent={maxCashierDiscountPercent}
                requireReasonOnDiscount={requireReasonOnDiscount}
                stockCheckMode={stockCheckMode}
                roundingIncrement={roundingIncrement}
                disabled={!hasOpenSession}
              />
            </div>
          </SheetContent>
        </Sheet>

        <POSPaymentModal
          isOpen={isPaymentModalOpen && hasOpenSession}
          grandTotal={roundedGrandTotalStr}
          availableStoreCredit={availableStoreCredit}
          hasCustomer={Boolean(customerId)}
          isSubmitting={checkoutMutation.isPending}
          onClose={() => setIsPaymentModalOpen(false)}
          onConfirmCheckout={async (payments) => {
            await checkoutMutation.mutateAsync(payments);
          }}
          currencySymbol={currencySymbol}
          allowSplitPayments={allowSplitPayments}
          maxPaymentMethodsPerSale={maxPaymentMethodsPerSale}
          allowOverTenderCashOnly={allowOverTenderCashOnly}
          requireReferenceForCard={requireReferenceForCard}
          paymentMethods={channelPayments.methods}
          channelHasConfiguredMethods={channelPayments.channelHasConfiguredMethods}
          salesChannelId={channelPayments.salesChannelId ?? activeTerminal?.salesChannelId ?? null}
          salesChannelName={activeChannelDisplayName}
          canManageChannelPayments={canManageChannelPayments}
          isLoadingPaymentMethods={channelPayments.isLoading}
          taxSummary={taxPreview?.taxSummary}
          taxTotal={taxPreview?.taxTotal ?? totals.taxTotal}
        />

        <PosCheckoutReceiptModal
          receipt={lastReceipt}
          open={isReceiptModalOpen}
          onOpenChange={setIsReceiptModalOpen}
          autoPrint={pendingAutoPrint}
          onAutoPrintConsumed={() => setPendingAutoPrint(false)}
          printRequestNonce={printRequestNonce}
        />
      </div>
    </ScreenGuard>
  );
}
