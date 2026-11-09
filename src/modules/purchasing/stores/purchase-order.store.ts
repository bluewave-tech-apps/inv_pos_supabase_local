/**
 * Zustand Store for Purchase Order Creation Wizard
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/stores/purchase-order.store
 */

import { create } from 'zustand';
import Decimal from 'decimal.js';
import { PurchaseOrderService } from '../services/purchase-order.service';
import type { PurchaseOrderLineInput } from '../schemas/purchase-order.schema';

export interface DraftPOLine extends PurchaseOrderLineInput {
  productName?: string;
  sku?: string;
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
  lines: [],
  subtotal: '0.0000',
  discountAmount: '0.0000',
  taxAmount: '0.0000',
  grandTotal: '0.0000',
  isSubmitting: false,

  setHeader: (fields) => set((state) => ({ ...state, ...fields })),

  addLine: (lineData) => {
    const { lines } = get();
    const nextLineNumber = lines.length + 1;

    const calc = PurchaseOrderService.calculateLineFinancials({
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
    set({ lines: newLines });
    get().recalculateTotals();
  },

  updateLine: (index, updatedFields) => {
    const { lines } = get();
    if (index < 0 || index >= lines.length) return;

    const target = { ...lines[index], ...updatedFields };

    const calc = PurchaseOrderService.calculateLineFinancials({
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

    set({ lines: newLines });
    get().recalculateTotals();
  },

  removeLine: (index) => {
    const { lines } = get();
    const filtered = lines.filter((_, idx) => idx !== index);
    // Re-index line numbers
    const reindexed = filtered.map((l, idx) => ({ ...l, lineNumber: idx + 1 }));
    set({ lines: reindexed });
    get().recalculateTotals();
  },

  recalculateTotals: () => {
    const { lines } = get();
    const totals = PurchaseOrderService.calculateOrderTotals(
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
      lines: [],
      subtotal: '0.0000',
      discountAmount: '0.0000',
      taxAmount: '0.0000',
      grandTotal: '0.0000',
      isSubmitting: false,
    });
  },
}));

