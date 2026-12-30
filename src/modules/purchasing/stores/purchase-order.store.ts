/**
 * Zustand Store for Purchase Order Creation Wizard
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/stores/purchase-order.store
 */

import { create } from 'zustand';
import Decimal from 'decimal.js';
import {
  calculateLineFinancials,
  calculateOrderTotals,
} from '../utils/purchasing-calculations';
import type { PurchaseOrderLineInput } from '../schemas/purchase-order.schema';
import type { PurchaseOrderDTO } from '../types/purchasing.types';

export interface DraftPOLine extends PurchaseOrderLineInput {
  productName?: string;
  variantName?: string | null;
  sku?: string;
  inventoryCode?: string | null;
  uomName?: string;
  grossAmount?: string;
  discountAmount?: string;
  taxAmount?: string;
  lineTotal?: string;
  orderedBaseQuantity?: string;
}

export interface PurchaseOrderStoreState {
  // Header
  branchId: string;
  warehouseId: string;
  supplierId: string;
  orderDate: string;
  expectedDeliveryDate: string;
  paymentTerms: string;
  referenceNumber: string;
  notes: string;
  currencyId: string | null;
  exchangeRate: string;

  // Hydration & dirty tracking
  hydratedOrderId: string | null;
  hydratedVersion: string | null;
  isDirty: boolean;

  // Lines
  lines: DraftPOLine[];

  // Totals
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  grandTotal: string;

  // Loading/Validation states
  isSubmitting: boolean;

  // Actions
  setHeader: (fields: Partial<{
    branchId: string;
    warehouseId: string;
    supplierId: string;
    orderDate: string;
    expectedDeliveryDate: string;
    paymentTerms: string;
    referenceNumber: string;
    notes: string;
  }>) => void;
  addLine: (line: Omit<DraftPOLine, 'lineNumber'>) => void;
  updateLine: (index: number, line: Partial<DraftPOLine>) => void;
  removeLine: (index: number) => void;
  hydrateFromPO: (po: PurchaseOrderDTO) => void;
  syncFromPO: (po: PurchaseOrderDTO) => 'hydrated' | 'unchanged' | 'conflict';
  clearStore: () => void;
  recalculateTotals: () => void;
}

const getTodayDateString = () => new Date().toISOString().split('T')[0];

export const usePurchaseOrderStore = create<PurchaseOrderStoreState>((set, get) => ({
  branchId: '',
  warehouseId: '',
  supplierId: '',
  orderDate: getTodayDateString(),
  expectedDeliveryDate: '',
  paymentTerms: '',
  referenceNumber: '',
  notes: '',
  currencyId: null,
  exchangeRate: '1.000000',
  hydratedOrderId: null,
  hydratedVersion: null,
  isDirty: false,
  lines: [],
  subtotal: '0.0000',
  discountAmount: '0.0000',
  taxAmount: '0.0000',
  grandTotal: '0.0000',
  isSubmitting: false,

  setHeader: (fields) => set((state) => ({ ...state, ...fields, isDirty: true })),

  addLine: (lineData) => {
    const { lines } = get();
    const nextLineNumber = lines.length + 1;

    const calc = calculateLineFinancials({
      orderedQuantity: lineData.orderedQuantity,
      unitPrice: lineData.unitPrice,
      conversionFactor: lineData.conversionFactor,
      discountType: lineData.discountType,
      discountValue: lineData.discountValue,
      taxRatePercent: lineData.taxRatePercent,
    });

    const fullLine: DraftPOLine = {
      ...lineData,
      lineNumber: nextLineNumber,
      orderedBaseQuantity: calc.orderedBaseQuantity,
      grossAmount: calc.grossAmount,
      discountAmount: calc.discountAmount,
      taxAmount: calc.taxAmount,
      lineTotal: calc.lineTotal,
    };

    const newLines = [...lines, fullLine];
    set({ lines: newLines, isDirty: true });
    get().recalculateTotals();
  },

  updateLine: (index, updatedFields) => {
    const { lines } = get();
    if (index < 0 || index >= lines.length) return;

    const target = { ...lines[index], ...updatedFields };

    const calc = calculateLineFinancials({
      orderedQuantity: target.orderedQuantity,
      unitPrice: target.unitPrice,
      conversionFactor: target.conversionFactor,
      discountType: target.discountType,
      discountValue: target.discountValue,
      taxRatePercent: target.taxRatePercent,
    });

    target.orderedBaseQuantity = calc.orderedBaseQuantity;
    target.grossAmount = calc.grossAmount;
    target.discountAmount = calc.discountAmount;
    target.taxAmount = calc.taxAmount;
    target.lineTotal = calc.lineTotal;

    const newLines = [...lines];
    newLines[index] = target;

    set({ lines: newLines, isDirty: true });
    get().recalculateTotals();
  },

  removeLine: (index) => {
    const { lines } = get();
    const filtered = lines.filter((_, idx) => idx !== index);
    // Re-index line numbers
    const reindexed = filtered.map((l, idx) => ({ ...l, lineNumber: idx + 1 }));
    set({ lines: reindexed, isDirty: true });
    get().recalculateTotals();
  },

  recalculateTotals: () => {
    const { lines } = get();
    const totals = calculateOrderTotals(
      lines.map((l) => ({
        grossAmount: l.grossAmount || '0',
        discountAmount: l.discountAmount || '0',
        taxAmount: l.taxAmount || '0',
        lineTotal: l.lineTotal || '0',
      }))
    );

    set({
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
    });
  },

  hydrateFromPO: (po) => {
    const mappedLines: DraftPOLine[] = (po.lines || []).map((l, idx) => {
      const calc = calculateLineFinancials({
        orderedQuantity: l.orderedQuantity,
        unitPrice: l.unitPrice,
        conversionFactor: l.conversionFactor,
        discountType: (l.discountType as 'PERCENTAGE' | 'FIXED_AMOUNT' | null) ?? null,
        discountValue: l.discountValue,
        taxRatePercent: l.taxRatePercent,
      });

      return {
        id: l.id,
        lineNumber: l.lineNumber || idx + 1,
        productId: l.productId,
        productName: l.productName,
        variantName: l.variantName ?? null,
        sku: l.sku,
        variantId: l.variantId ?? null,
        inventoryItemId: l.inventoryItemId ?? null,
        inventoryCode: l.inventoryCode ?? null,
        purchaseUomId: l.purchaseUomId,
        uomName: l.purchaseUomName,
        conversionFactor: l.conversionFactor,
        orderedQuantity: l.orderedQuantity,
        orderedBaseQuantity: l.orderedBaseQuantity,
        unitPrice: l.unitPrice,
        discountType: (l.discountType as 'PERCENTAGE' | 'FIXED_AMOUNT' | null) ?? null,
        discountValue: l.discountValue,
        taxRatePercent: l.taxRatePercent,
        isInspectionRequired: l.isInspectionRequired,
        notes: l.notes ?? null,
        grossAmount: calc.grossAmount,
        discountAmount: calc.discountAmount,
        taxAmount: calc.taxAmount,
        lineTotal: calc.lineTotal,
      };
    });

    set({
      branchId: po.branchId,
      warehouseId: po.warehouseId,
      supplierId: po.supplierId,
      orderDate: po.orderDate,
      expectedDeliveryDate: po.expectedDeliveryDate ?? '',
      paymentTerms: po.paymentTerms ?? '',
      referenceNumber: po.referenceNumber ?? '',
      notes: po.notes ?? '',
      currencyId: po.currencyId ?? null,
      exchangeRate: po.exchangeRate || '1.000000',
      hydratedOrderId: po.id,
      hydratedVersion: `${po.id}:${po.updatedAt}`,
      isDirty: false,
      lines: mappedLines,
      isSubmitting: false,
    });
    get().recalculateTotals();
  },

  syncFromPO: (po) => {
    const state = get();
    const versionKey = `${po.id}:${po.updatedAt}`;

    if (state.hydratedOrderId !== po.id || state.hydratedVersion === null) {
      state.hydrateFromPO(po);
      return 'hydrated';
    }
    if (state.hydratedVersion === versionKey) {
      return 'unchanged';
    }
    if (state.isDirty) {
      return 'conflict';
    }
    state.hydrateFromPO(po);
    return 'hydrated';
  },

  clearStore: () => {
    set({
      branchId: '',
      warehouseId: '',
      supplierId: '',
      orderDate: getTodayDateString(),
      expectedDeliveryDate: '',
      paymentTerms: '',
      referenceNumber: '',
      notes: '',
      currencyId: null,
      exchangeRate: '1.000000',
      hydratedOrderId: null,
      hydratedVersion: null,
      isDirty: false,
      lines: [],
      subtotal: '0.0000',
      discountAmount: '0.0000',
      taxAmount: '0.0000',
      grandTotal: '0.0000',
      isSubmitting: false,
    });
  },
}));

