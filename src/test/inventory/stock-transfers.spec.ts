/**
 * Integration Tests: Inter-Warehouse Stock Transfers & In-Transit Control
 * Feature: 007-stock-balance-engine (US6 / T043)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';

describe('US6: Inter-Warehouse Transfers with Virtual In-Transit Control', () => {
  let companyId: bigint;
  let warehouseAId: bigint;
  let warehouseBId: bigint;
  let inventoryItemId: bigint;
  let dispatchTxId: string;

  const postingEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    // Find two distinct warehouses for transfer
    const warehouses = await prisma.warehouse.findMany({
      where: { branch: { companyId: company.id } },
      take: 2,
    });

    if (warehouses.length < 2) {
      throw new Error('At least two warehouses are required for transfer testing');
    }

    warehouseAId = warehouses[0].id;
    warehouseBId = warehouses[1].id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: company.id, deletedAt: null },
    });

    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-TRF-${suffix}`,
        name: `Transfer Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-TRF-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-TRF-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-TRF-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-TRF-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // 1. Setup Opening Stock: 100 units in Warehouse A
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseAId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-trf-open-a-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: warehouseAId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '100.0000',
          direction: 'IN',
        },
      ],
    });

    // 2. Setup Opening Stock: 20 units in Warehouse B
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseBId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-trf-open-b-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: warehouseBId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '20.0000',
          direction: 'IN',
        },
      ],
    });
  });

  it('T043: should reject transfer dispatch when origin warehouse stock is insufficient', async () => {
    // Attempt to dispatch 150 units from Warehouse A (which only has 100)
    await expect(
      postingEngine.postTransferDispatch({
        companyId: companyId.toString(),
        originWarehouseId: warehouseAId.toString(),
        destinationWarehouseId: warehouseBId.toString(),
        idempotencyKey: `idemp-trf-excess-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            quantity: '150.0000',
          },
        ],
      })
    ).rejects.toThrow(/Insufficient stock/);
  });

  it('T043: should execute TRANSFER_DISPATCH, reducing origin on-hand and creating destination in-transit balance', async () => {
    // Dispatch 30 units from Warehouse A to Warehouse B
    const result = await postingEngine.postTransferDispatch({
      companyId: companyId.toString(),
      originWarehouseId: warehouseAId.toString(),
      destinationWarehouseId: warehouseBId.toString(),
      referenceType: 'TRANSFER_ORDER',
      referenceId: `TO-${suffix}`,
      notes: 'Transfer dispatch of 30 units',
      idempotencyKey: `idemp-trf-disp-1-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          quantity: '30.0000',
        },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.status).toBe('POSTED');
    dispatchTxId = result.transactionId;

    // Verify Warehouse A Balance: 100 - 30 = 70 on hand
    const balanceA = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseAId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balanceA.quantityOnHand)).toBe(70.0);

    // Verify Destination In-Transit Balance: 30 units
    const balanceTransit = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(Number(balanceTransit.quantityOnHand)).toBe(30.0);

    // Verify Destination Physical Available Balance: unchanged at 20 units
    const balanceBAvail = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balanceBAvail.quantityOnHand)).toBe(20.0);
  });

  it('T043: should execute TRANSFER_RECEIPT, moving intact stock to Available, clearing In-Transit, and isolating Damaged stock', async () => {
    // Receive 28 units intact and 2 units damaged at Warehouse B
    const receiptResult = await postingEngine.postTransferReceipt({
      companyId: companyId.toString(),
      dispatchTransactionId: dispatchTxId,
      destinationWarehouseId: warehouseBId.toString(),
      idempotencyKey: `idemp-trf-recv-1-${suffix}`,
      notes: 'Transfer received with 2 damaged items',
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          quantityReceivedIntact: '28.0000',
          quantityDamaged: '2.0000',
          damageNotes: '2 units broken in transit',
        },
      ],
    });

    expect(receiptResult.success).toBe(true);
    expect(receiptResult.status).toBe('POSTED');

    // 1. Warehouse B AVAILABLE should now be 20 + 28 = 48
    const balanceBAvail = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balanceBAvail.quantityOnHand)).toBe(48.0);

    // 2. Warehouse B IN_TRANSIT should now be 0
    const balanceTransit = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(Number(balanceTransit.quantityOnHand)).toBe(0.0);

    // 3. Warehouse B DAMAGED should now be 2
    const balanceDamaged = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'DAMAGED',
      },
    });
    expect(Number(balanceDamaged.quantityOnHand)).toBe(2.0);

    // 4. Warehouse A should remain unaffected at 70
    const balanceA = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseAId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balanceA.quantityOnHand)).toBe(70.0);
  });

  it('T044: should reject over-receipt once dispatch in-transit balance is exhausted', async () => {
    await expect(
      postingEngine.postTransferReceipt({
        companyId: companyId.toString(),
        dispatchTransactionId: dispatchTxId,
        destinationWarehouseId: warehouseBId.toString(),
        idempotencyKey: `idemp-trf-over-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            quantityReceivedIntact: '1.0000',
          },
        ],
      })
    ).rejects.toThrow(/Over-receipt blocked/);
  });

  it('T045: should reject destination warehouse mismatch and missing damage/shortage notes', async () => {
    const secondDispatch = await postingEngine.postTransferDispatch({
      companyId: companyId.toString(),
      originWarehouseId: warehouseAId.toString(),
      destinationWarehouseId: warehouseBId.toString(),
      referenceType: 'TRANSFER_ORDER',
      referenceId: `TO-2-${suffix}`,
      notes: 'Second dispatch of 20 units',
      idempotencyKey: `idemp-trf-disp-2-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          quantity: '20.0000',
        },
      ],
    });

    // Destination mismatch
    await expect(
      postingEngine.postTransferReceipt({
        companyId: companyId.toString(),
        dispatchTransactionId: secondDispatch.transactionNumber,
        destinationWarehouseId: warehouseAId.toString(),
        idempotencyKey: `idemp-trf-wh-mismatch-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            quantityReceivedIntact: '5.0000',
          },
        ],
      })
    ).rejects.toThrow(/Destination warehouse mismatch/);

    // Missing damage notes
    await expect(
      postingEngine.postTransferReceipt({
        companyId: companyId.toString(),
        dispatchTransactionId: secondDispatch.transactionNumber,
        destinationWarehouseId: warehouseBId.toString(),
        idempotencyKey: `idemp-trf-dmg-notes-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            quantityReceivedIntact: '5.0000',
            quantityDamaged: '2.0000',
            damageNotes: '',
          },
        ],
      })
    ).rejects.toThrow(/Damage notes/);

    // Missing shortage notes
    await expect(
      postingEngine.postTransferReceipt({
        companyId: companyId.toString(),
        dispatchTransactionId: secondDispatch.transactionNumber,
        destinationWarehouseId: warehouseBId.toString(),
        idempotencyKey: `idemp-trf-short-notes-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            quantityReceivedIntact: '5.0000',
            quantityShortage: '2.0000',
            shortageNotes: '  ',
          },
        ],
      })
    ).rejects.toThrow(/Shortage notes/);

    // Partial receipt #1: 12 intact via transactionNumber lookup
    const partial1 = await postingEngine.postTransferReceipt({
      companyId: companyId.toString(),
      dispatchTransactionId: secondDispatch.transactionNumber,
      destinationWarehouseId: warehouseBId.toString(),
      idempotencyKey: `idemp-trf-part1-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          quantityReceivedIntact: '12.0000',
        },
      ],
    });
    expect(partial1.success).toBe(true);

    // Over-receipt check on remaining 8 units
    await expect(
      postingEngine.postTransferReceipt({
        companyId: companyId.toString(),
        dispatchTransactionId: secondDispatch.transactionId,
        destinationWarehouseId: warehouseBId.toString(),
        idempotencyKey: `idemp-trf-part-over-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            quantityReceivedIntact: '9.0000',
          },
        ],
      })
    ).rejects.toThrow(/only 8\.0000 remain in transit/);

    // Partial receipt #2: 5 intact + 3 shortage write-off
    const partial2 = await postingEngine.postTransferReceipt({
      companyId: companyId.toString(),
      dispatchTransactionId: secondDispatch.transactionId,
      destinationWarehouseId: warehouseBId.toString(),
      idempotencyKey: `idemp-trf-part2-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          quantityReceivedIntact: '5.0000',
          quantityShortage: '3.0000',
          shortageNotes: 'Carrier lost 3 units in transit',
        },
      ],
    });
    expect(partial2.success).toBe(true);

    // IN_TRANSIT must now be back to 0
    const balanceTransit = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(Number(balanceTransit.quantityOnHand)).toBe(0.0);

    // Warehouse B AVAILABLE should be 48 + 12 + 5 = 65 (shortage of 3 was written off, not added to available)
    const balanceBAvail = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: warehouseBId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balanceBAvail.quantityOnHand)).toBe(65.0);

    // Audit log must record the shortage write-off
    const auditLog = await prisma.securityAuditLog.findFirst({
      where: {
        eventType: 'TRANSFER_RECEIPT_SHORTAGE_WRITEOFF',
        targetEntityId: partial2.transactionId,
      },
    });
    expect(auditLog).not.toBeNull();
    expect(auditLog?.reason).toContain('Carrier lost 3 units in transit');
  });
});

