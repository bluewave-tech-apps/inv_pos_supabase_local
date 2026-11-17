/**
 * Zustand Store for Goods Receiving Dock Session
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/stores/purchase-receive.store
 */

import { create } from 'zustand';
import Decimal from 'decimal.js';
import { calculateBaseQuantity } from '../utils/purchasing-calculations';
import type { TrackingItemInput } from '../schemas/purchase-receipt.schema';

export interface ReceivingLineState {
  purchaseOrderLineId: string;
  lineNumber: number;
  productId: string;
  productName: string;
  sku: string;
  variantId?: string | null;
  inventoryItemId?: string | null;
  inventoryCode?: string | null;
  baseUomId?: string | null;
  baseUomCode?: string | null;
  baseUomName?: string | null;
  trackBatchLot?: boolean;
  trackSerialNumber?: boolean;
  trackExpiration?: boolean;
  receivingUomId: string;
  receivingUomName: string;
  conversionFactorSnapshot: string;
  orderedBaseQuantity: string;
  remainingBaseQuantity: string;
  receivedQuantity: string;
  receivedBaseQuantity: string;
  actualSupplierPriceBase: string;
  poUnitPriceBase: string;
  acceptedBaseQuantity: string;
  damagedStockBaseQuantity: string;
  damagedRejectedBaseQuantity: string;
  rejectedBaseQuantity: string;
  quarantineBaseQuantity: string;
  destinationLocationId?: string | null;
  damagedLocationId?: string | null;
  isInspectionRequired: boolean;
  notes?: string | null;
  trackingItems: TrackingItemInput[];
}

export interface PurchaseReceiveStoreState {
  // Header
  purchaseOrderId: string;
  poNumber: string;
  branchId: string;
  warehouseId: string;
  supplierId: string;
  supplierName: string;
  deliveryNoteNumber: string;
  receivedDate: string;
  notes: string;

  // Lines
  lines: ReceivingLineState[];

  // Actions
  setHeader: (fields: Partial<{
    purchaseOrderId: string;
    poNumber: string;
    branchId: string;
    warehouseId: string;
    supplierId: string;
    supplierName: string;
    deliveryNoteNumber: string;
    receivedDate: string;
    notes: string;
  }>) => void;
  initFromPOLines: (
    po: {
      id: string;
      poNumber: string;
      branchId: string;
      warehouseId: string;
      supplierId: string;
      supplierName: string;
    },
    balances: Array<{
      id: string;
      lineNumber: number;
      productId: string;
      productName: string;
      sku: string;
      variantId?: string | null;
      inventoryItemId?: string | null;
      inventoryCode?: string | null;
      baseUomId?: string | null;
      baseUomCode?: string | null;
      baseUomName?: string | null;
      trackBatchLot?: boolean;
      trackSerialNumber?: boolean;
      trackExpiration?: boolean;
      purchaseUomId: string;
      purchaseUomName: string;
      conversionFactor: string;
      orderedBaseQuantity: string;
      remainingBaseQuantity: string;
      poUnitPriceBase: string;
      isInspectionRequired: boolean;
    }>
  ) => void;
  updateLineQuantity: (index: number, receivedQuantity: string) => void;
  updateLineUom: (index: number, uomId: string, uomName: string, conversionFactor: string) => void;
  updateLinePrice: (index: number, actualSupplierPriceBase: string) => void;
  updateLineClassifications: (
    index: number,
    classifications: {
      acceptedBaseQuantity?: string;
      damagedStockBaseQuantity?: string;
      damagedRejectedBaseQuantity?: string;
      rejectedBaseQuantity?: string;
      quarantineBaseQuantity?: string;
    }
  ) => void;
  setLineTrackingItems: (index: number, trackingItems: TrackingItemInput[]) => void;
  setLineInventoryItem: (
    index: number,
    payload: {
      inventoryItemId: string;
      inventoryCode: string;
      variantId?: string | null;
    }
  ) => void;
  clearStore: () => void;
}

const getTodayDateString = () => new Date().toISOString().split('T')[0];

export const usePurchaseReceiveStore = create<PurchaseReceiveStoreState>((set, get) => ({
  purchaseOrderId: '',
  poNumber: '',
  branchId: '',
  warehouseId: '',
  supplierId: '',
  supplierName: '',
  deliveryNoteNumber: '',
  receivedDate: getTodayDateString(),
  notes: '',
  lines: [],

  setHeader: (fields) => set((state) => ({ ...state, ...fields })),

  initFromPOLines: (po, balances) => {
    const lines: ReceivingLineState[] = balances
      .filter((b) => Number(b.remainingBaseQuantity) > 0)
      .map((b) => {
        const factor = b.conversionFactor || '1.000000';
        // Default received qty to remaining converted
        const remainingQty = new Decimal(b.remainingBaseQuantity).dividedBy(factor);

        return {
          purchaseOrderLineId: b.id,
          lineNumber: b.lineNumber,
          productId: b.productId,
          productName: b.productName,
          sku: b.sku,
          variantId: b.variantId ?? null,
          inventoryItemId: b.inventoryItemId ?? null,
          inventoryCode: b.inventoryCode ?? null,
          baseUomId: b.baseUomId ?? null,
          baseUomCode: b.baseUomCode ?? null,
          baseUomName: b.baseUomName ?? null,
          trackBatchLot: Boolean(b.trackBatchLot),
          trackSerialNumber: Boolean(b.trackSerialNumber),
          trackExpiration: Boolean(b.trackExpiration),
          receivingUomId: b.purchaseUomId,
          receivingUomName: b.purchaseUomName,
          conversionFactorSnapshot: factor,
          orderedBaseQuantity: b.orderedBaseQuantity,
          remainingBaseQuantity: b.remainingBaseQuantity,
          receivedQuantity: remainingQty.toFixed(4),
          receivedBaseQuantity: b.remainingBaseQuantity,
          actualSupplierPriceBase: b.poUnitPriceBase,
          poUnitPriceBase: b.poUnitPriceBase,
          acceptedBaseQuantity: b.isInspectionRequired ? '0.0000' : b.remainingBaseQuantity,
          damagedStockBaseQuantity: '0.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: b.isInspectionRequired ? b.remainingBaseQuantity : '0.0000',
          isInspectionRequired: b.isInspectionRequired,
          trackingItems: [],
        };
      });

    set({
      purchaseOrderId: po.id,
      poNumber: po.poNumber,
      branchId: po.branchId,
      warehouseId: po.warehouseId,
      supplierId: po.supplierId,
      supplierName: po.supplierName,
      lines,
    });
  },

  updateLineQuantity: (index, receivedQuantity) => {
    const { lines } = get();
    if (index < 0 || index >= lines.length) return;

    const line = { ...lines[index] };
    line.receivedQuantity = receivedQuantity;
    const baseQty = calculateBaseQuantity({
      receivedQuantity,
      conversionFactorSnapshot: line.conversionFactorSnapshot,
    });
    line.receivedBaseQuantity = baseQty;

    // Adjust classification: if inspection required, quarantine = baseQty; otherwise accepted = baseQty
    if (line.isInspectionRequired) {
      line.quarantineBaseQuantity = baseQty;
      line.acceptedBaseQuantity = '0.0000';
    } else {
      line.acceptedBaseQuantity = baseQty;
      line.quarantineBaseQuantity = '0.0000';
    }

    const updated = [...lines];
    updated[index] = line;
    set({ lines: updated });
  },

  updateLineUom: (index, uomId, uomName, conversionFactor) => {
    const { lines } = get();
    if (index < 0 || index >= lines.length) return;

    const line = { ...lines[index] };
    line.receivingUomId = uomId;
    line.receivingUomName = uomName;
    line.conversionFactorSnapshot = conversionFactor;

    const baseQty = calculateBaseQuantity({
      receivedQuantity: line.receivedQuantity,
      conversionFactorSnapshot: conversionFactor,
    });
    line.receivedBaseQuantity = baseQty;

    if (line.isInspectionRequired) {
      line.quarantineBaseQuantity = baseQty;
      line.acceptedBaseQuantity = '0.0000';
    } else {
      line.acceptedBaseQuantity = baseQty;
      line.quarantineBaseQuantity = '0.0000';
    }

    const updated = [...lines];
    updated[index] = line;
    set({ lines: updated });
  },

  updateLinePrice: (index, actualSupplierPriceBase) => {
    const { lines } = get();
    if (index < 0 || index >= lines.length) return;

    const line = { ...lines[index], actualSupplierPriceBase };
    const updated = [...lines];
    updated[index] = line;
    set({ lines: updated });
  },

  updateLineClassifications: (index, classifications) => {
    const { lines } = get();
    if (index < 0 || index >= lines.length) return;

    const line = { ...lines[index], ...classifications };
    const updated = [...lines];
    updated[index] = line;
    set({ lines: updated });
  },

  setLineTrackingItems: (index, trackingItems) => {
    const { lines } = get();
    if (index < 0 || index >= lines.length) return;

    const line = { ...lines[index], trackingItems };
    const updated = [...lines];
    updated[index] = line;
    set({ lines: updated });
  },

  setLineInventoryItem: (index, payload) => {
    const { lines } = get();
    if (index < 0 || index >= lines.length) return;

    const line = {
      ...lines[index],
      inventoryItemId: payload.inventoryItemId,
      inventoryCode: payload.inventoryCode,
      variantId: payload.variantId !== undefined ? payload.variantId : lines[index].variantId,
    };
    const updated = [...lines];
    updated[index] = line;
    set({ lines: updated });
  },

  clearStore: () => {
    set({
      purchaseOrderId: '',
      poNumber: '',
      branchId: '',
      warehouseId: '',
      supplierId: '',
      supplierName: '',
      deliveryNoteNumber: '',
      receivedDate: getTodayDateString(),
      notes: '',
      lines: [],
    });
  },
}));

