/**
 * Vitest Integration Suite: 3-Stage Stock Transfer, In-Transit Company Stock Balance & Shortage Logging
 * Feature: 010-transactions-management (US7: T050)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferPostingService } from '@/modules/transactions/services/transfer-posting.service';
import { transferShortageService } from '@/modules/transactions/services/transfer-shortage.service';

describe('US7: Multi-Stage Stock Transfers with In-Transit Accountability', () => {
  const stockEngine = new StockPostingEngine();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseAId: bigint;
  let warehouseBId: bigint;
  let inventoryItemId: bigint;
  let actorEmployeeId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId: company.id, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseAId = branch.warehouses[0].id;

    if (branch.warehouses.length > 1) {
      warehouseBId = branch.warehouses[1].id;
    } else {
      const whB = await prisma.warehouse.create({
        data: {
          branchId: branch.id,
          code: `WHB-TRF-${suffix}`,
          name: `Transfer Destination Warehouse ${suffix}`,
          warehouseType: 'MAIN',
          status: 'ACTIVE',
        },
      });
      warehouseBId = whB.id;
    }

    const emp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    actorEmployeeId = emp.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-TRF-${suffix}`,
        name: `Transfer Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-TRF-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-TRF-${suffix}`,
        variantName: 'Standard',
        sku: `VSKU-TRF-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-TRF-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Seed 100 units at Warehouse A
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseAId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_US7',
        referenceId: `SEED-TRF-${suffix}`,
        idempotencyKey: `SEED-TRF-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: warehouseAId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '100.0000',
            direction: 'IN',
            unitCost: '15.0000',
          },
        ],
      },
      actorEmployeeId.toString()
    );
  });

  it('1. Dispatches 100 units from Warehouse A to IN_TRANSIT, receives 95 units at Warehouse B, clears IN_TRANSIT to 0, and generates a 5-unit shortage investigation record', async () => {
    // Stage 2: Dispatch 100 units from Warehouse A -> Warehouse B IN_TRANSIT
    const dispatchRes = await transferPostingService.dispatchTransfer(
      {
        companyId: companyId.toString(),
        originWarehouseId: warehouseAId.toString(),
        destinationWarehouseId: warehouseBId.toString(),
        referenceNumber: `TO-US7-${suffix}`,
        idempotencyKey: `DISP-US7-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            quantity: '100.0000',
            unitCost: '15.0000',
          },
        ],
      },
      actorEmployeeId.toString()
    );

    expect(dispatchRes.success).toBe(true);

    // Verify Warehouse A AVAILABLE is now 0, and company IN_TRANSIT at Warehouse B is 100
    const whAAvailAfterDispatch = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseAId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(new Decimal(whAAvailAfterDispatch.quantityOnHand.toString()).toNumber()).toBe(0);

    const whBTransitAfterDispatch = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(new Decimal(whBTransitAfterDispatch.quantityOnHand.toString()).toNumber()).toBe(100);

    // Stage 3: Receive 95 units intact at Warehouse B (5 units shortage)
    const receiptRes = await transferPostingService.receiveTransfer(
      {
        companyId: companyId.toString(),
        dispatchTransactionId: dispatchRes.transactionId,
        destinationWarehouseId: warehouseBId.toString(),
        idempotencyKey: `RECV-US7-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            receivedIntactQuantity: '95.0000',
            damagedQuantity: '0.0000',
            notes: '5 units missing upon carrier unsealing',
          },
        ],
      },
      actorEmployeeId.toString()
    );

    expect(receiptRes.success).toBe(true);
    expect(receiptRes.shortageInvestigation).not.toBeNull();
    expect(receiptRes.shortageInvestigation!.status).toBe('DISCREPANCY_DETECTED');
    expect(receiptRes.shortageInvestigation!.lines[0].shortageQuantity).toBe('5.0000');

    // Verify Warehouse B AVAILABLE is 95 and IN_TRANSIT is 0
    const whBAvailAfterReceipt = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(new Decimal(whBAvailAfterReceipt.quantityOnHand.toString()).toNumber()).toBe(95);

    const whBTransitAfterReceipt = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(new Decimal(whBTransitAfterReceipt.quantityOnHand.toString()).toNumber()).toBe(0);

    // Resolve the 5-unit shortage investigation via LOCATED_LATE_RECEIPT -> Warehouse B AVAILABLE becomes 100
    const resolved = await transferShortageService.resolveShortageInvestigation({
      investigationId: receiptRes.shortageInvestigation!.id,
      resolutionAction: 'LOCATED_LATE_RECEIPT',
      resolutionNotes: 'Carrier located 5 missing units in secondary van compartment',
      approverEmployeeId: actorEmployeeId.toString(),
      idempotencyKey: `RESV-US7-${suffix}`,
    });
    expect(resolved.status).toBe('RESOLVED');

    const whBAvailAfterResolution = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(new Decimal(whBAvailAfterResolution.quantityOnHand.toString()).toNumber()).toBe(100);
  });
});

