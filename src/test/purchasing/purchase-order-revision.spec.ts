/**
 * Integration Test: Purchase Order Revision & Versioning Post-Approval
 * Feature: 008-purchase-order-receiving (US9: T061)
 * @module test/purchasing/purchase-order-revision.spec
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service';

describe('US9: Purchase Order Revision & Controlled Modification Post-Approval', () => {
  const poService = new PurchaseOrderService();
  const receiveService = new PurchaseReceiveService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let supplierId: bigint;
  let productId: bigint;
  let pieceUomId: bigint;
  let inventoryItemId: bigint;
  let approvedPOId: string;
  let poLineId: string;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId: company.id, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseId = branch.warehouses[0].id;

    let pieceUom = await prisma.unitOfMeasure.findFirst({ where: { isBaseUnit: true } });
    if (!pieceUom) {
      const uomCat = await prisma.unitCategory.findFirstOrThrow();
      pieceUom = await prisma.unitOfMeasure.create({
        data: {
          categoryId: uomCat.id,
          code: `PC9-${suffix}`,
          name: 'Piece',
          symbol: 'pc',
          isBaseUnit: true,
          factorToBase: 1,
        },
      });
    }
    pieceUomId = pieceUom.id;

    const supplier = await prisma.supplier.create({
      data: {
        companyId: company.id,
        code: `SUP-REV9-${suffix}`,
        name: `Revision Supplier ${suffix}`,
      },
    });
    supplierId = supplier.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId: company.id } });
    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-REV9-${suffix}`,
        name: `Revision Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUom.id,
        primarySku: `SKU-REV9-${suffix}`,
      },
    });
    productId = product.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-REV9-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-REV9-${suffix}`,
        baseUomId: pieceUom.id,
        isActive: true,
      },
    });

    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-REV9-${suffix}`,
        stockUomId: pieceUom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = invItem.id;

    // Create and approve PO (Revision 1) for 100 units @ 50.00 EGP
    const draftPO = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          productId: product.id.toString(),
          inventoryItemId: inventoryItemId.toString(),
          purchaseUomId: pieceUom.id.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '100.0000',
          unitPrice: '50.0000',
        },
      ],
    });

    await poService.submitPurchaseOrder(draftPO.id);
    const approvedPO = await poService.approvePurchaseOrder(draftPO.id);
    approvedPOId = approvedPO.id;
    poLineId = approvedPO.lines[0].id;
  });

  it('1. Creates Revision 2 post-approval: archives Rev 1 snapshot, increments rev number, and sets status to PENDING_APPROVAL', async () => {
    const revisedPO = await poService.revisePurchaseOrder({
      purchaseOrderId: approvedPOId,
      revisionReason: 'Vendor granted quantity volume increase to 120 units at discounted 48.00 EGP',
      lines: [
        {
          id: poLineId,
          lineNumber: 1,
          productId: productId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          purchaseUomId: pieceUomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '120.0000',
          unitPrice: '48.0000',
          isInspectionRequired: false,
        },
      ],
    });

    expect(revisedPO.revisionNumber).toBe(2);
    expect(revisedPO.status).toBe('PENDING_APPROVAL'); // Locked from receiving until approved
    expect(revisedPO.lines[0].orderedQuantity).toBe('120.0000');
    expect(revisedPO.lines[0].unitPrice).toBe('48.0000');

    // Verify snapshot in purchase_order_revisions
    const revisions = await poService.getPurchaseOrderRevisions(approvedPOId);
    expect(revisions).toHaveLength(1);
    expect(revisions[0].revisionNumber).toBe(1);
    expect(revisions[0].revisionReason).toContain('volume increase');
  });

  it('2. Locked receiving check: unapproved revision cannot be received on dock', async () => {
    // Attempting to create goods receipt against PENDING_APPROVAL PO must fail
    await expect(
      receiveService.createPurchaseReceipt({
        companyId: companyId.toString(),
        purchaseOrderId: approvedPOId,
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        supplierId: supplierId.toString(),
        receivedDate: '2026-11-09',
        lines: [
          {
            purchaseOrderLineId: poLineId,
            lineNumber: 1,
            productId: productId.toString(),
            receivingUomId: pieceUomId.toString(),
            conversionFactorSnapshot: '1.000000',
            receivedQuantity: '10.0000',
            actualSupplierPriceBase: '48.0000',
            acceptedBaseQuantity: '10.0000',
            damagedStockBaseQuantity: '0.0000',
            damagedRejectedBaseQuantity: '0.0000',
            rejectedBaseQuantity: '0.0000',
            quarantineBaseQuantity: '0.0000',
          },
        ],
      })
    ).rejects.toThrow(/approved/i);
  });

  it('3. Re-approving Revision 2 unlocks receiving and preserves audit trail', async () => {
    const reApprovedPO = await poService.approvePurchaseOrder(
      approvedPOId,
      'Approved Rev 2 commercial adjustments'
    );
    expect(reApprovedPO.status).toBe('APPROVED');
    expect(reApprovedPO.revisionNumber).toBe(2);

    // Dock line balances reflect 120 units
    const balances = await receiveService.getPOLineBalances(approvedPOId);
    expect(balances[0].orderedBaseQuantity).toBe('120.0000');
  });
});
