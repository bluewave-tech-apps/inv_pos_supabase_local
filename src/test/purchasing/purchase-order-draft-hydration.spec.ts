/**
 * Unit Tests: Purchase Order Store Draft Hydration & StrictMode Lifecycle
 * Validates hydrateFromPO, syncFromPO, clearStore, dirty-state conflict protection,
 * and React StrictMode double-effect resilience.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { usePurchaseOrderStore } from '@/modules/purchasing/stores/purchase-order.store';
import type { PurchaseOrderDTO } from '@/modules/purchasing/types/purchasing.types';

function makeDraftPOFixture(overrides: Partial<PurchaseOrderDTO> = {}): PurchaseOrderDTO {
  return {
    id: '311',
    companyId: '1',
    branchId: '10',
    branchName: 'Cairo Main Branch',
    warehouseId: '20',
    warehouseName: 'Central Receiving Warehouse',
    warehouseCode: 'WH-CAI-01',
    isVirtualTransitWarehouse: false,
    supplierId: '30',
    supplierName: 'Al-Nile Distributors',
    supplierCode: 'SUP-001',
    poNumber: 'PO-202612-0011-497601BZ3W',
    status: 'DRAFT',
    orderDate: '2026-12-05',
    expectedDeliveryDate: '2026-12-12',
    currencyId: '2',
    currencyCode: 'EGP',
    exchangeRate: '1.000000',
    paymentTerms: 'NET 30',
    referenceNumber: 'QT-8891',
    subtotal: '900.0000',
    discountAmount: '50.0000',
    taxAmount: '119.0000',
    grandTotal: '969.0000',
    revisionNumber: 1,
    notes: 'Deliver to Dock B before 2 PM',
    closureReason: null,
    createdByEmployeeId: '100',
    createdByName: 'Buyer User',
    approvedByEmployeeId: null,
    approvedByName: null,
    approvedAt: null,
    submittedAt: '2026-12-05T10:00:00.000Z',
    closedAt: null,
    lines: [
      {
        id: '1001',
        purchaseOrderId: '311',
        lineNumber: 1,
        productId: '501',
        productName: 'Arabica Coffee Beans',
        sku: 'COF-ARB-1KG',
        variantId: null,
        variantName: null,
        inventoryItemId: '9001',
        inventoryCode: 'INV-501',
        purchaseUomId: '5',
        purchaseUomName: 'Carton (12x1kg)',
        conversionFactor: '12.000000',
        orderedQuantity: '2.0000',
        orderedBaseQuantity: '24.0000',
        receivedBaseQuantity: '0.0000',
        remainingBaseQuantity: '24.0000',
        unitPrice: '300.0000',
        discountType: null,
        discountValue: '0.0000',
        discountAmount: '0.0000',
        taxRatePercent: '14.0000',
        taxAmount: '84.0000',
        lineTotal: '684.0000',
        isInspectionRequired: true,
        notes: 'Fresh roast batch',
      },
      {
        id: '1002',
        purchaseOrderId: '311',
        lineNumber: 2,
        productId: '502',
        productName: 'Paper Cups',
        sku: 'CUP-12OZ-WHT',
        variantId: '702',
        variantName: '12oz White',
        inventoryItemId: '9002',
        inventoryCode: 'INV-502',
        purchaseUomId: '6',
        purchaseUomName: 'Box',
        conversionFactor: '1.000000',
        orderedQuantity: '1.0000',
        orderedBaseQuantity: '1.0000',
        receivedBaseQuantity: '0.0000',
        remainingBaseQuantity: '1.0000',
        unitPrice: '300.0000',
        discountType: 'FIXED_AMOUNT',
        discountValue: '50.0000',
        discountAmount: '50.0000',
        taxRatePercent: '14.0000',
        taxAmount: '35.0000',
        lineTotal: '285.0000',
        isInspectionRequired: false,
        notes: null,
      },
    ],
    approvals: [
      {
        id: '1',
        stepNumber: 1,
        decision: 'SUBMITTED',
        approverEmployeeId: '100',
        approverName: 'Buyer User',
        comments: 'Submitted for review',
        decidedAt: '2026-12-05T10:00:00.000Z',
      },
      {
        id: '2',
        stepNumber: 2,
        decision: 'RETURNED_FOR_CORRECTION',
        approverEmployeeId: '1',
        approverName: 'System Administrator',
        comments: 'correct values please',
        decidedAt: '2026-12-06T20:58:52.000Z',
      },
    ],
    createdAt: '2026-12-05T09:50:00.000Z',
    updatedAt: '2026-12-06T20:58:52.000Z',
    ...overrides,
  };
}

describe('usePurchaseOrderStore Draft Hydration & StrictMode Lifecycle', () => {
  beforeEach(() => {
    usePurchaseOrderStore.getState().clearStore();
  });

  it('hydrates all header fields, currency/exchangeRate, line items (including variantName), and totals', () => {
    const po = makeDraftPOFixture();
    usePurchaseOrderStore.getState().hydrateFromPO(po);

    const state = usePurchaseOrderStore.getState();
    expect(state.branchId).toBe('10');
    expect(state.warehouseId).toBe('20');
    expect(state.supplierId).toBe('30');
    expect(state.orderDate).toBe('2026-12-05');
    expect(state.expectedDeliveryDate).toBe('2026-12-12');
    expect(state.paymentTerms).toBe('NET 30');
    expect(state.referenceNumber).toBe('QT-8891');
    expect(state.notes).toBe('Deliver to Dock B before 2 PM');
    expect(state.currencyId).toBe('2');
    expect(state.exchangeRate).toBe('1.000000');

    expect(state.hydratedOrderId).toBe('311');
    expect(state.hydratedVersion).toBe('311:2026-12-06T20:58:52.000Z');
    expect(state.isDirty).toBe(false);

    expect(state.lines).toHaveLength(2);
    expect(state.lines[0].productName).toBe('Arabica Coffee Beans');
    expect(state.lines[0].conversionFactor).toBe('12.000000');
    expect(state.lines[1].variantId).toBe('702');
    expect(state.lines[1].variantName).toBe('12oz White');

    expect(state.subtotal).toBe('900.0000');
    expect(state.discountAmount).toBe('50.0000');
    expect(state.taxAmount).toBe('119.0000');
    expect(state.grandTotal).toBe('969.0000');
  });

  it('clearStore atomically resets form fields along with hydration and dirty tracking', () => {
    const po = makeDraftPOFixture();
    const store = usePurchaseOrderStore.getState();
    store.hydrateFromPO(po);
    store.setHeader({ notes: 'Edited note' });
    expect(usePurchaseOrderStore.getState().isDirty).toBe(true);

    store.clearStore();
    const cleared = usePurchaseOrderStore.getState();
    expect(cleared.branchId).toBe('');
    expect(cleared.warehouseId).toBe('');
    expect(cleared.supplierId).toBe('');
    expect(cleared.expectedDeliveryDate).toBe('');
    expect(cleared.paymentTerms).toBe('');
    expect(cleared.referenceNumber).toBe('');
    expect(cleared.notes).toBe('');
    expect(cleared.currencyId).toBeNull();
    expect(cleared.exchangeRate).toBe('1.000000');
    expect(cleared.hydratedOrderId).toBeNull();
    expect(cleared.hydratedVersion).toBeNull();
    expect(cleared.isDirty).toBe(false);
    expect(cleared.lines).toHaveLength(0);
    expect(cleared.grandTotal).toBe('0.0000');
  });

  it('re-hydrates reliably across React StrictMode mount -> cleanup -> remount', () => {
    const po = makeDraftPOFixture();

    // StrictMode Mount #1
    expect(usePurchaseOrderStore.getState().syncFromPO(po)).toBe('hydrated');
    expect(usePurchaseOrderStore.getState().lines).toHaveLength(2);

    // StrictMode Simulated Unmount cleanup
    usePurchaseOrderStore.getState().clearStore();
    expect(usePurchaseOrderStore.getState().lines).toHaveLength(0);
    expect(usePurchaseOrderStore.getState().hydratedVersion).toBeNull();

    // StrictMode Simulated Remount
    expect(usePurchaseOrderStore.getState().syncFromPO(po)).toBe('hydrated');

    const remounted = usePurchaseOrderStore.getState();
    expect(remounted.branchId).toBe('10');
    expect(remounted.warehouseId).toBe('20');
    expect(remounted.supplierId).toBe('30');
    expect(remounted.paymentTerms).toBe('NET 30');
    expect(remounted.lines).toHaveLength(2);
    expect(remounted.grandTotal).toBe('969.0000');
  });

  it('is idempotent for the same PO version even after local edits', () => {
    const po = makeDraftPOFixture();
    expect(usePurchaseOrderStore.getState().syncFromPO(po)).toBe('hydrated');

    usePurchaseOrderStore.getState().setHeader({ notes: 'Local unsaved change' });
    expect(usePurchaseOrderStore.getState().isDirty).toBe(true);

    // Re-running syncFromPO with same PO version must not overwrite local edit
    expect(usePurchaseOrderStore.getState().syncFromPO(po)).toBe('unchanged');
    expect(usePurchaseOrderStore.getState().notes).toBe('Local unsaved change');
  });

  it('protects unsaved edits on newer server version and allows explicit reload', () => {
    const po = makeDraftPOFixture();
    usePurchaseOrderStore.getState().syncFromPO(po);

    // Mark dirty via line update
    usePurchaseOrderStore.getState().updateLine(0, { orderedQuantity: '5.0000' });
    expect(usePurchaseOrderStore.getState().isDirty).toBe(true);

    const newerPo = makeDraftPOFixture({
      updatedAt: '2026-12-06T21:10:00.000Z',
      notes: 'Server updated note',
    });

    // Background refetch detects conflict and preserves local edits
    expect(usePurchaseOrderStore.getState().syncFromPO(newerPo)).toBe('conflict');
    expect(usePurchaseOrderStore.getState().lines[0].orderedQuantity).toBe('5.0000');
    expect(usePurchaseOrderStore.getState().notes).toBe('Deliver to Dock B before 2 PM');

    // User clicks "Reload Latest" -> explicit hydrateFromPO applies server values and clears isDirty
    usePurchaseOrderStore.getState().hydrateFromPO(newerPo);
    const reloaded = usePurchaseOrderStore.getState();
    expect(reloaded.isDirty).toBe(false);
    expect(reloaded.notes).toBe('Server updated note');
    expect(reloaded.lines[0].orderedQuantity).toBe('2.0000');
    expect(reloaded.hydratedVersion).toBe('311:2026-12-06T21:10:00.000Z');
  });

  it('updates cleanly when not dirty and hydrates immediately when switching PO IDs', () => {
    const po1 = makeDraftPOFixture();
    usePurchaseOrderStore.getState().syncFromPO(po1);
    expect(usePurchaseOrderStore.getState().isDirty).toBe(false);

    // Clean store accepts newer version silently
    const po1Newer = makeDraftPOFixture({
      updatedAt: '2026-12-06T21:05:00.000Z',
      referenceNumber: 'QT-9000',
    });
    expect(usePurchaseOrderStore.getState().syncFromPO(po1Newer)).toBe('hydrated');
    expect(usePurchaseOrderStore.getState().referenceNumber).toBe('QT-9000');

    // Even if dirty, navigating to a different orderId hydrates the new order
    usePurchaseOrderStore.getState().setHeader({ notes: 'Dirty edit on 311' });
    const po2 = makeDraftPOFixture({
      id: '312',
      poNumber: 'PO-202612-0012-XYZ',
      branchId: '11',
      notes: 'Order 312 notes',
    });
    expect(usePurchaseOrderStore.getState().syncFromPO(po2)).toBe('hydrated');
    expect(usePurchaseOrderStore.getState().hydratedOrderId).toBe('312');
    expect(usePurchaseOrderStore.getState().branchId).toBe('11');
    expect(usePurchaseOrderStore.getState().notes).toBe('Order 312 notes');
    expect(usePurchaseOrderStore.getState().isDirty).toBe(false);
  });
});
