/**
 * POS Active Cart & Discount Overrides Zustand Store
 * Feature: 010-transactions-management (US1: T017)
 */

import { create } from 'zustand';
import Decimal from 'decimal.js';
import type { TaxCalculationResult } from '@/modules/taxes/types/tax.types';

export interface POSCartItem {
  inventoryItemId: string;
  warehouseId?: string | null;
  productId?: string;
  productVariantId?: string | null;
  sku: string;
  barcode?: string | null;
  name: string;
  variantName?: string;
  unitOfMeasureId: string;
  unitSymbol: string;
  quantity: string;
  unitPrice: string;
  basePrice?: string;
  discountAmount: string;
  taxRatePercent: string;
  taxAmount: string;
  lineTotal: string;
  availableStock: string;
  isManualPriceOverride?: boolean;
  manualPriceReason?: string | null;
  minimumSellingPrice?: string | null;
  approvedByUserId?: string | null;
  approvalId?: string | null;
  priceListId?: string | null;
  priceListVersionId?: string | null;
  priceListCode?: string | null;
  priceListName?: string | null;
  priceSource?: 'VARIANT' | 'PRODUCT_FALLBACK' | 'DEFAULT_PRICE_LIST' | 'MANUAL_OVERRIDE';
  pricingSnapshot?: any | null;
  notes?: string;
}

export interface PendingCustomerChangeState {
  customerId: string | null;
  customerName: string | null;
  diff: {
    hasPriceChanges: boolean;
    totalOldSubtotal: string;
    totalNewSubtotal: string;
    totalVariance: string;
    linesDiff: Array<{
      inventoryItemId: string;
      name: string;
      quantity: string;
      oldUnitPrice: string;
      newUnitPrice: string;
      priceDiff: string;
      oldLineTotal: string;
      newLineTotal: string;
      percentChange: string;
      oldPriceListCode: string | null;
      newPriceListCode: string | null;
      newSnapshot: any | null;
      status: 'RESOLVED' | 'UNRESOLVED' | 'CONFLICT';
    }>;
  };
}

interface POSCartState {
  selectedTerminalId: string | null;
  selectedSessionId: string | null;
  selectedWarehouseId: string | null;
  selectedRegisterSessionId: string | null;
  selectedEmployeeShiftId: string | null;
  resumedFromSuspendedCartId: string | null;
  customerId: string | null;
  customerName: string | null;
  customerDiscountPercent: string;
  availableStoreCredit: string;
  items: POSCartItem[];
  overrideReason: string;
  approvedByEmployeeId: string;
  overrideApprovalId: string | null;
  pendingCustomerChange: PendingCustomerChangeState | null;
  appliedCoupons: string[];
  appliedPromotionCodes: string[];
  linePromotionAllocations: Record<
    string,
    {
      discountAmount: string;
      appliedPromotions: Array<{
        promotionId: string;
        code: string;
        allocatedDiscount: string;
      }>;
    }
  >;
  appliedPromotions: Array<{
    promotionId: string;
    code: string;
    name: string;
    discountAmount: string;
    uncappedDiscountAmount?: string;
    wasCapped?: boolean;
    capAmount?: string | null;
    couponCode?: string | null;
  }>;
  giftLines: Array<{
    promotionId: string;
    giftInventoryItemId?: string | null;
    giftQuantity: string;
    stockSufficient: boolean;
    giftPolicyApplied: string;
  }>;
  rejectedPromotions: Array<{
    promotionId: string;
    code: string;
    name: string;
    reason: string;
    couponCode?: string | null;
  }>;
  couponValidationResults: Array<{
    code: string;
    codeNormalized: string;
    isValid: boolean;
    couponId?: string;
    promotionId?: string;
    reason?: string;
  }>;
  promotionDiscountTotal: string;
  promotionFallbackUsed: boolean;
  isPreviewLoading: boolean;
  previewError: string | null;
  taxPreview: TaxCalculationResult | null;

  setTerminalSession: (params: {
    terminalId: string | null;
    sessionId: string | null;
    warehouseId: string | null;
  }) => void;
  setCustomer: (params: {
    customerId: string | null;
    customerName: string | null;
    discountPercent?: string;
    availableStoreCredit?: string;
    applyGroupDiscountToCart?: boolean;
  }) => void;
  setPendingCustomerChange: (pending: PendingCustomerChangeState | null) => void;
  applyPendingCustomerChange: () => void;
  revertPendingCustomerChange: () => void;
  addItem: (item: {
    inventoryItemId: string;
    productId?: string;
    productVariantId?: string | null;
    sku: string;
    barcode?: string | null;
    name: string;
    variantName?: string;
    unitOfMeasureId: string;
    unitSymbol: string;
    unitPrice: string;
    basePrice?: string;
    availableStock: string;
    taxRatePercent?: string;
    priceListId?: string | null;
    priceListVersionId?: string | null;
    priceListCode?: string | null;
    priceListName?: string | null;
    priceSource?: 'VARIANT' | 'PRODUCT_FALLBACK' | 'DEFAULT_PRICE_LIST' | 'MANUAL_OVERRIDE';
    pricingSnapshot?: any | null;
  }) => void;
  updateItemQuantity: (inventoryItemId: string, quantity: string) => void;
  updateItemWarehouse: (inventoryItemId: string, warehouseId: string | null) => void;
  setRegisterAndShift: (params: {
    registerSessionId: string | null;
    employeeShiftId: string | null;
  }) => void;
  setResumedFromSuspendedCartId: (cartId: string | null) => void;
  updateItemDiscount: (inventoryItemId: string, discountAmount: string) => void;
  updateItemPrice: (inventoryItemId: string, unitPrice: string) => void;
  updateItemPriceOverride: (
    inventoryItemId: string,
    unitPrice: string,
    reason: string,
    approvedByUserId?: string,
    approvalId?: string | null
  ) => void;
  setCartItemSnapshot: (
    inventoryItemId: string,
    snapshot: any,
    priceListCode?: string,
    priceListName?: string,
    priceSource?: any
  ) => void;
  removeItem: (inventoryItemId: string) => void;
  setOverrideApproval: (
    reason: string,
    approvedByEmployeeId: string,
    overrideApprovalId?: string | null
  ) => void;
  addCouponCode: (code: string) => void;
  removeCouponCode: (code: string) => void;
  addPromotionCode: (code: string) => void;
  removePromotionCode: (code: string) => void;
  setPromotionPreview: (preview: {
    appliedPromotions: POSCartState['appliedPromotions'];
    giftLines: POSCartState['giftLines'];
    rejectedPromotions: POSCartState['rejectedPromotions'];
    couponValidationResults?: POSCartState['couponValidationResults'];
    totalDiscount: string;
    fallbackUsed: boolean;
    lineAllocations?: Array<{
      lineId: string;
      inventoryItemId: string;
      discountAmount: string;
      appliedPromotions: Array<{
        promotionId: string;
        code: string;
        allocatedDiscount: string;
      }>;
    }>;
  }) => void;
  setPreviewLoading: (loading: boolean) => void;
  setPreviewError: (error: string | null) => void;
  setTaxPreview: (taxPreview: TaxCalculationResult | null) => void;
  clearPromotions: () => void;
  clearCart: () => void;
  getTotals: () => {
    subtotal: string;
    manualDiscountTotal: string;
    discountTotal: string;
    promotionDiscountTotal: string;
    taxTotal: string;
    grandTotal: string;
  };
}

export function computeCartLineNetFinancials(
  item: Pick<POSCartItem, 'quantity' | 'unitPrice' | 'discountAmount' | 'taxRatePercent'>,
  allocatedPromoDiscount: string | number = '0'
): {
  gross: Decimal;
  manualDiscount: Decimal;
  promoDiscount: Decimal;
  totalDiscount: Decimal;
  taxable: Decimal;
  taxAmount: Decimal;
  netLineTotal: Decimal;
} {
  const qty = new Decimal(item.quantity || '0');
  const price = new Decimal(item.unitPrice || '0');
  const rawManualDisc = Decimal.max(0, new Decimal(item.discountAmount || '0'));
  const rawPromoDisc = Decimal.max(0, new Decimal(allocatedPromoDiscount || '0'));
  const taxPct = Decimal.max(0, new Decimal(item.taxRatePercent || '0'));

  const gross = qty.times(price);
  const manualDiscount = Decimal.min(rawManualDisc, gross);
  const remainingAfterManual = Decimal.max(0, gross.minus(manualDiscount));
  const promoDiscount = Decimal.min(rawPromoDisc, remainingAfterManual);
  const totalDiscount = manualDiscount.plus(promoDiscount);
  const taxable = Decimal.max(0, gross.minus(totalDiscount));
  const taxAmount = taxable
    .times(taxPct)
    .dividedBy(100)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const netLineTotal = taxable.plus(taxAmount).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

  return {
    gross,
    manualDiscount,
    promoDiscount,
    totalDiscount,
    taxable,
    taxAmount,
    netLineTotal,
  };
}

function recalcItem(item: POSCartItem): POSCartItem {
  const qty = new Decimal(item.quantity || '0');
  const price = new Decimal(item.unitPrice || '0');
  const disc = new Decimal(item.discountAmount || '0');
  const taxPct = new Decimal(item.taxRatePercent || '0');

  const gross = qty.times(price);
  const cappedDisc = Decimal.min(disc, gross);
  const taxable = Decimal.max(0, gross.minus(cappedDisc));
  const tax = taxable.times(taxPct).dividedBy(100).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const total = taxable.plus(tax).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

  return {
    ...item,
    quantity: qty.toFixed(4),
    unitPrice: price.toFixed(4),
    discountAmount: cappedDisc.toFixed(4),
    taxAmount: tax.toFixed(4),
    lineTotal: total.toFixed(4),
  };
}

export const usePOSCartStore = create<POSCartState>((set, get) => ({
  selectedTerminalId: null,
  selectedSessionId: null,
  selectedWarehouseId: null,
  selectedRegisterSessionId: null,
  selectedEmployeeShiftId: null,
  resumedFromSuspendedCartId: null,
  customerId: null,
  customerName: null,
  customerDiscountPercent: '0.00',
  availableStoreCredit: '0.0000',
  items: [],
  overrideReason: '',
  approvedByEmployeeId: '',
  overrideApprovalId: null,
  pendingCustomerChange: null,
  appliedCoupons: [],
  appliedPromotionCodes: [],
  linePromotionAllocations: {},
  appliedPromotions: [],
  giftLines: [],
  rejectedPromotions: [],
  couponValidationResults: [],
  promotionDiscountTotal: '0.0000',
  promotionFallbackUsed: false,
  isPreviewLoading: false,
  previewError: null,
  taxPreview: null,

  setTerminalSession: ({ terminalId, sessionId, warehouseId }) =>
    set({
      selectedTerminalId: terminalId,
      selectedSessionId: sessionId,
      selectedWarehouseId: warehouseId,
    }),

  setPendingCustomerChange: (pending) => set({ pendingCustomerChange: pending }),

  applyPendingCustomerChange: () =>
    set((state) => {
      if (!state.pendingCustomerChange) return {}

      const diffMap = new Map(
        state.pendingCustomerChange.diff.linesDiff.map((l) => [l.inventoryItemId, l])
      )

      const updatedItems = state.items.map((item) => {
        if (item.isManualPriceOverride) return item
        const diffLine = diffMap.get(item.inventoryItemId)
        if (!diffLine || diffLine.status !== 'RESOLVED') return item

        return recalcItem({
          ...item,
          unitPrice: diffLine.newUnitPrice,
          priceListCode: diffLine.newPriceListCode,
          pricingSnapshot: diffLine.newSnapshot,
        })
      })

      return {
        customerId: state.pendingCustomerChange.customerId,
        customerName: state.pendingCustomerChange.customerName,
        items: updatedItems,
        pendingCustomerChange: null,
      }
    }),

  revertPendingCustomerChange: () => set({ pendingCustomerChange: null }),

  setCustomer: ({
    customerId,
    customerName,
    discountPercent = '0.00',
    availableStoreCredit = '0.0000',
    applyGroupDiscountToCart = false,
  }) =>
    set((state) => {
      const pct = new Decimal(discountPercent || '0');
      const nextItems = applyGroupDiscountToCart
        ? state.items.map((item) => {
            if (item.isManualPriceOverride) return item;
            const gross = new Decimal(item.quantity).times(new Decimal(item.unitPrice));
            const disc = gross.times(pct).dividedBy(100).toFixed(4);
            return recalcItem({ ...item, discountAmount: disc });
          })
        : state.items;

      return {
        customerId,
        customerName,
        customerDiscountPercent: pct.toFixed(2),
        availableStoreCredit,
        items: nextItems,
      };
    }),

  addItem: (input) =>
    set((state) => {
      const existingIdx = state.items.findIndex(
        (i) => i.inventoryItemId === input.inventoryItemId
      );
      const pct = new Decimal(state.customerDiscountPercent || '0');

      if (existingIdx >= 0) {
        const current = state.items[existingIdx];
        const nextQty = new Decimal(current.quantity).plus(1);
        const gross = nextQty.times(new Decimal(current.unitPrice));
        const disc = current.isManualPriceOverride
          ? current.discountAmount
          : gross.times(pct).dividedBy(100).toFixed(4);

        const updated = recalcItem({
          ...current,
          quantity: nextQty.toFixed(4),
          discountAmount: disc,
        });

        const nextList = [...state.items];
        nextList[existingIdx] = updated;
        return { items: nextList };
      }

      const gross = new Decimal(input.unitPrice);
      const disc = gross.times(pct).dividedBy(100).toFixed(4);
      const newItem = recalcItem({
        inventoryItemId: input.inventoryItemId,
        productId: input.productId,
        productVariantId: input.productVariantId,
        sku: input.sku,
        barcode: input.barcode ?? null,
        name: input.name,
        variantName: input.variantName,
        unitOfMeasureId: input.unitOfMeasureId,
        unitSymbol: input.unitSymbol,
        quantity: '1.0000',
        unitPrice: input.unitPrice,
        basePrice: input.basePrice,
        discountAmount: disc,
        taxRatePercent: input.taxRatePercent || '0.00',
        taxAmount: '0.0000',
        lineTotal: input.unitPrice,
        availableStock: input.availableStock,
        isManualPriceOverride: false,
        priceListId: input.priceListId,
        priceListVersionId: input.priceListVersionId,
        priceListCode: input.priceListCode,
        priceListName: input.priceListName,
        priceSource: input.priceSource,
        pricingSnapshot: input.pricingSnapshot,
      });

      return { items: [...state.items, newItem] };
    }),

  updateItemQuantity: (inventoryItemId, quantity) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.inventoryItemId === inventoryItemId
          ? recalcItem({ ...item, quantity })
          : item
      ),
    })),

  updateItemWarehouse: (inventoryItemId, warehouseId) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.inventoryItemId === inventoryItemId ? { ...item, warehouseId } : item
      ),
    })),

  setRegisterAndShift: ({ registerSessionId, employeeShiftId }) =>
    set({
      selectedRegisterSessionId: registerSessionId,
      selectedEmployeeShiftId: employeeShiftId,
    }),

  setResumedFromSuspendedCartId: (cartId) => set({ resumedFromSuspendedCartId: cartId }),

  updateItemDiscount: (inventoryItemId, discountAmount) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.inventoryItemId === inventoryItemId
          ? recalcItem({ ...item, discountAmount, isManualPriceOverride: true })
          : item
      ),
    })),

  updateItemPrice: (inventoryItemId, unitPrice) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.inventoryItemId === inventoryItemId
          ? recalcItem({ ...item, unitPrice, isManualPriceOverride: true })
          : item
      ),
    })),

  updateItemPriceOverride: (inventoryItemId, unitPrice, reason, approvedByUserId, approvalId) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.inventoryItemId === inventoryItemId
          ? recalcItem({
              ...item,
              unitPrice,
              isManualPriceOverride: true,
              manualPriceReason: reason,
              approvedByUserId: approvedByUserId ?? null,
              approvalId: approvalId ?? item.approvalId ?? null,
              priceSource: 'MANUAL_OVERRIDE',
            })
          : item
      ),
    })),

  setCartItemSnapshot: (inventoryItemId, snapshot, priceListCode, priceListName, priceSource) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.inventoryItemId === inventoryItemId
          ? {
              ...item,
              pricingSnapshot: snapshot,
              priceListCode: priceListCode ?? item.priceListCode,
              priceListName: priceListName ?? item.priceListName,
              priceSource: priceSource ?? item.priceSource,
            }
          : item
      ),
    })),

  removeItem: (inventoryItemId) =>
    set((state) => ({
      items: state.items.filter((i) => i.inventoryItemId !== inventoryItemId),
    })),

  setOverrideApproval: (overrideReason, approvedByEmployeeId, overrideApprovalId = null) =>
    set({ overrideReason, approvedByEmployeeId, overrideApprovalId }),

  addCouponCode: (code) =>
    set((state) => {
      const normalized = code.trim().toUpperCase();
      if (!normalized || state.appliedCoupons.includes(normalized)) return {};
      return { appliedCoupons: [...state.appliedCoupons, normalized] };
    }),

  removeCouponCode: (code) =>
    set((state) => {
      const normalized = code.trim().toUpperCase();
      return {
        appliedCoupons: state.appliedCoupons.filter((c) => c !== normalized),
      };
    }),

  addPromotionCode: (code) =>
    set((state) => {
      const normalized = code.trim().toUpperCase();
      if (!normalized || state.appliedPromotionCodes.includes(normalized)) return {};
      return { appliedPromotionCodes: [...state.appliedPromotionCodes, normalized] };
    }),

  removePromotionCode: (code) =>
    set((state) => {
      const normalized = code.trim().toUpperCase();
      return {
        appliedPromotionCodes: state.appliedPromotionCodes.filter((c) => c !== normalized),
      };
    }),

  setPromotionPreview: (preview) =>
    set(() => {
      const allocMap: POSCartState['linePromotionAllocations'] = {};
      for (const la of preview.lineAllocations ?? []) {
        if (Number(la.discountAmount) > 0) {
          allocMap[la.inventoryItemId] = {
            discountAmount: la.discountAmount,
            appliedPromotions: la.appliedPromotions ?? [],
          };
        }
      }
      return {
        appliedPromotions: preview.appliedPromotions,
        giftLines: preview.giftLines,
        rejectedPromotions: preview.rejectedPromotions,
        couponValidationResults: preview.couponValidationResults ?? [],
        promotionDiscountTotal: preview.totalDiscount,
        promotionFallbackUsed: preview.fallbackUsed,
        linePromotionAllocations: allocMap,
        previewError: null,
      };
    }),

  setPreviewLoading: (isPreviewLoading) => set({ isPreviewLoading }),

  setPreviewError: (previewError) => set({ previewError }),

  setTaxPreview: (taxPreview) => set({ taxPreview }),

  clearPromotions: () =>
    set({
      appliedCoupons: [],
      appliedPromotionCodes: [],
      linePromotionAllocations: {},
      appliedPromotions: [],
      giftLines: [],
      rejectedPromotions: [],
      couponValidationResults: [],
      promotionDiscountTotal: '0.0000',
      promotionFallbackUsed: false,
      isPreviewLoading: false,
      previewError: null,
      taxPreview: null,
    }),

  clearCart: () =>
    set({
      items: [],
      resumedFromSuspendedCartId: null,
      customerId: null,
      customerName: null,
      customerDiscountPercent: '0.00',
      availableStoreCredit: '0.0000',
      overrideReason: '',
      approvedByEmployeeId: '',
      overrideApprovalId: null,
      pendingCustomerChange: null,
      appliedCoupons: [],
      appliedPromotionCodes: [],
      linePromotionAllocations: {},
      appliedPromotions: [],
      giftLines: [],
      rejectedPromotions: [],
      couponValidationResults: [],
      promotionDiscountTotal: '0.0000',
      promotionFallbackUsed: false,
      isPreviewLoading: false,
      previewError: null,
      taxPreview: null,
    }),

  getTotals: () => {
    const { items, promotionDiscountTotal, linePromotionAllocations } = get();
    let subtotal = new Decimal(0);
    let manualDiscountTotal = new Decimal(0);
    let effectivePromoTotal = new Decimal(0);
    let taxTotal = new Decimal(0);
    let grandTotal = new Decimal(0);

    const promoDiscGlobal = Decimal.max(0, new Decimal(promotionDiscountTotal || '0'));
    const hasLineAllocations = Object.keys(linePromotionAllocations).length > 0;

    // Pre-compute fallback proportional shares if preview returned a total without per-line allocations
    let fallbackRemainingSum = new Decimal(0);
    if (!hasLineAllocations && promoDiscGlobal.gt(0)) {
      for (const item of items) {
        const gross = new Decimal(item.quantity || '0').times(new Decimal(item.unitPrice || '0'));
        const manual = Decimal.min(Decimal.max(0, new Decimal(item.discountAmount || '0')), gross);
        fallbackRemainingSum = fallbackRemainingSum.plus(Decimal.max(0, gross.minus(manual)));
      }
    }

    let fallbackAllocatedSoFar = new Decimal(0);

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      let linePromoAlloc = new Decimal(0);

      if (hasLineAllocations) {
        linePromoAlloc = new Decimal(
          linePromotionAllocations[item.inventoryItemId]?.discountAmount ?? '0'
        );
      } else if (promoDiscGlobal.gt(0) && fallbackRemainingSum.gt(0)) {
        const gross = new Decimal(item.quantity || '0').times(new Decimal(item.unitPrice || '0'));
        const manual = Decimal.min(Decimal.max(0, new Decimal(item.discountAmount || '0')), gross);
        const remAfterManual = Decimal.max(0, gross.minus(manual));
        if (idx === items.length - 1) {
          linePromoAlloc = Decimal.min(
            remAfterManual,
            Decimal.max(0, promoDiscGlobal.minus(fallbackAllocatedSoFar))
          );
        } else {
          linePromoAlloc = Decimal.min(
            remAfterManual,
            promoDiscGlobal
              .times(remAfterManual)
              .dividedBy(fallbackRemainingSum)
              .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
          );
          fallbackAllocatedSoFar = fallbackAllocatedSoFar.plus(linePromoAlloc);
        }
      }

      const fin = computeCartLineNetFinancials(item, linePromoAlloc.toFixed(4));
      subtotal = subtotal.plus(fin.gross);
      manualDiscountTotal = manualDiscountTotal.plus(fin.manualDiscount);
      effectivePromoTotal = effectivePromoTotal.plus(fin.promoDiscount);
      taxTotal = taxTotal.plus(fin.taxAmount);
      grandTotal = grandTotal.plus(fin.netLineTotal);
    }

    const totalDiscount = manualDiscountTotal.plus(effectivePromoTotal);

    return {
      subtotal: subtotal.toFixed(4),
      manualDiscountTotal: manualDiscountTotal.toFixed(4),
      discountTotal: totalDiscount.toFixed(4),
      promotionDiscountTotal: effectivePromoTotal.toFixed(4),
      taxTotal: taxTotal.toFixed(4),
      grandTotal: Decimal.max(0, grandTotal).toFixed(4),
    };
  },
}));

