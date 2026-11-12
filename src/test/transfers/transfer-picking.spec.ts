/**
 * Vitest Integration Suite: US3 - Warehouse Picking with Barcode, Batch, and Serial Verification
 * Feature: 011-inventory-transfers (T027)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferPickingService } from '@/modules/transfers/services/transfer-picking.service';

describe('US3: Warehouse Picking with Barcode, Batch, and Serial Verification', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = `${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

  let companyId: bigint;
  let branchId: bigint;
  let sourceWarehouseId: bigint;
  let destWarehouseId: bigint;
  let requesterEmployeeId: bigint;
  let approverEmployeeId: bigint;
  let pickerEmployeeId: bigint;
  let inventoryItemId: bigint;
  let uomId: bigint;
  let validBatchId: bigint;
  let expiredBatchId: bigint;
  let validBarcode: string;
  const serialNumbers: string[] = [];

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    const baseWh = branch.warehouses[0];

    await transferSettingsService.getOrCreateSettings(companyId);

    const srcWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US3-SRC-${suffix}`,
        name: `US3 Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US3-DST-${suffix}`,
        name: `US3 Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-US3-${roleTag}-${suffix}`,
          firstName: `US3-${roleTag}`,
          lastName: 'Tester',
          email: `us3-${roleTag.toLowerCase()}-${suffix}@example.com`,
          status: 'ACTIVE',
          primaryBranchId: branchId,
        },
      });
      return emp.id;
    };

    requesterEmployeeId = await createEmp('REQ');
    approverEmployeeId = await createEmp('APP');
    pickerEmployeeId = await createEmp('PCK');

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-US3-${suffix}`,
        name: `US3 Tracked Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US3-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US3-${suffix}`,
        variantName: 'Batch & Serial Tracked',
        sku: `VSKU-US3-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    validBarcode = `BC-US3-${suffix}`;
    await prisma.productBarcode.create({
      data: {
        companyId,
        productId: prod.id,
        variantId: variant.id,
        barcode: validBarcode,
        barcodeType: 'CODE128',
        isPrimary: true,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US3-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
        trackingPolicy: {
          create: {
            isBatchTracked: true,
            isSerialTracked: true,
            isExpiryTracked: true,
            issueStrategy: 'FEFO',
          },
        },
      },
    });
    inventoryItemId = item.id;

    // Create a valid future-expiry batch and an expired batch
    const vBatch = await prisma.inventoryBatch.create({
      data: {
        companyId,
        inventoryItemId,
        batchNumber: `LOT-VALID-${suffix}`,
        expiryDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
        status: 'ACTIVE',
      },
    });
    validBatchId = vBatch.id;

    const eBatch = await prisma.inventoryBatch.create({
      data: {
        companyId,
        inventoryItemId,
        batchNumber: `LOT-EXP-${suffix}`,
        expiryDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
        status: 'ACTIVE',
      },
    });
    expiredBatchId = eBatch.id;

    // Register 5 IN_STOCK serial numbers in validBatchId
    for (let i = 1; i <= 5; i++) {
      const sn = `SN-US3-${suffix}-0${i}`;
      serialNumbers.push(sn);
      await prisma.inventorySerialNumber.create({
        data: {
          companyId,
          inventoryItemId,
          batchId: validBatchId,
          serialNumber: sn,
          status: 'IN_STOCK',
        },
      });
    }

    // Seed 20 units into validBatchId at sourceWarehouseId
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: sourceWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_US3',
        referenceId: `SEED-US3-${suffix}`,
        idempotencyKey: `SEED-US3-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            batchId: validBatchId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '20.0000',
            direction: 'IN',
            unitCost: '40.0000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('validates barcodes, blocks expired batches & duplicate/invalid serials, and completes picking without deducting stock on hand', async () => {
    // 1. Create & Approve Transfer for 5 units
    const trf = await transferRequestService.createTransferRequest({
      companyId: companyId.toString(),
      sourceWarehouseId: sourceWarehouseId.toString(),
      destinationWarehouseId: destWarehouseId.toString(),
      priority: 'HIGH',
      submitImmediately: true,
      requestedByEmployeeId: requesterEmployeeId.toString(),
      items: [
        {
          inventoryItemId: inventoryItemId.toString(),
          uomId: uomId.toString(),
          quantityRequested: '5.0000',
        },
      ],
    });

    await transferApprovalService.approveTransfer({
      transferId: trf.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approverEmployeeId.toString(),
      approvalLevel: 1,
    });

    // 2. Create Picking Slip
    const picking = await transferPickingService.createPickingSlip({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      assignedPickerEmployeeId: pickerEmployeeId.toString(),
      notes: 'Stage at outbound dock A',
    });

    expect(picking.status).toBe('ASSIGNED');
    expect(picking.items.length).toBe(1);
    const pickingLineId = picking.items[0].id.toString();

    // 3. Reject wrong barcode
    await expect(
      transferPickingService.scanPickingItem({
        companyId: companyId.toString(),
        pickingId: picking.id.toString(),
        pickingItemId: pickingLineId,
        quantityPicked: '5.0000',
        barcodeScanned: 'WRONG-BARCODE-999',
        batchId: validBatchId.toString(),
        serialNumbers,
        actorEmployeeId: pickerEmployeeId.toString(),
      })
    ).rejects.toThrow(/Barcode mismatch/i);

    // 4. Reject expired batch
    await expect(
      transferPickingService.scanPickingItem({
        companyId: companyId.toString(),
        pickingId: picking.id.toString(),
        pickingItemId: pickingLineId,
        quantityPicked: '5.0000',
        barcodeScanned: validBarcode,
        batchId: expiredBatchId.toString(),
        serialNumbers,
        actorEmployeeId: pickerEmployeeId.toString(),
      })
    ).rejects.toThrow(/expired/i);

    // 5. Reject duplicate serial numbers
    await expect(
      transferPickingService.scanPickingItem({
        companyId: companyId.toString(),
        pickingId: picking.id.toString(),
        pickingItemId: pickingLineId,
        quantityPicked: '5.0000',
        barcodeScanned: validBarcode,
        batchId: validBatchId.toString(),
        serialNumbers: [
          serialNumbers[0],
          serialNumbers[0],
          serialNumbers[2],
          serialNumbers[3],
          serialNumbers[4],
        ],
        actorEmployeeId: pickerEmployeeId.toString(),
      })
    ).rejects.toThrow(/Duplicate serial numbers/i);

    // 6. Valid scan with verified barcode, valid batch, and 5 unique serial numbers
    const scannedLine = await transferPickingService.scanPickingItem({
      companyId: companyId.toString(),
      pickingId: picking.id.toString(),
      pickingItemId: pickingLineId,
      quantityPicked: '5.0000',
      barcodeScanned: validBarcode,
      batchId: validBatchId.toString(),
      serialNumbers,
      actorEmployeeId: pickerEmployeeId.toString(),
    });
    expect(Number(scannedLine.quantityPicked.toString())).toBe(5);
    expect(scannedLine.barcodeScanned).toBe(validBarcode);
    expect(scannedLine.serialNumbers).toEqual(serialNumbers);

    // 7. Complete Picking Session -> Transfer transitions to PICKED
    const completed = await transferPickingService.completePickingSlip({
      companyId: companyId.toString(),
      pickingId: picking.id.toString(),
      actorEmployeeId: pickerEmployeeId.toString(),
      notes: 'All 5 serialized units staged',
    });

    expect((completed as any).picking.status).toBe('COMPLETED');
    expect((completed as any).transfer.status).toBe('PICKED');
    expect(Number((completed as any).transfer.items[0].quantityPicked.toString())).toBe(5);

    // 8. Verify physical stock on hand is NOT deducted yet (still 20 on hand, 5 reserved)
    const balance = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        batchId: validBatchId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balance.quantityOnHand.toString())).toBe(20);
    expect(Number(balance.quantityReserved.toString())).toBe(5);
  });
});

