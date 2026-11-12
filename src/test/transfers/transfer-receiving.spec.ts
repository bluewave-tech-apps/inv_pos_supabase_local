/**
 * Vitest Integration Suite: US5 - Destination Receiving, Inspection & Stock Intake
 * Feature: 011-inventory-transfers (T041)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferDispatchService } from '@/modules/transfers/services/transfer-dispatch.service';
import { transferReceivingService } from '@/modules/transfers/services/transfer-receiving.service';

describe('US5: Destination Receiving, Inspection & Stock Intake', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = `${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

  let companyId: bigint;
  let branchId: bigint;
  let sourceWarehouseId: bigint;
  let destWarehouseId: bigint;
  let transitWarehouseId: bigint;
  let requesterEmployeeId: bigint;
  let approverEmployeeId: bigint;
  let dispatcherEmployeeId: bigint;
  let receiverEmployeeId: bigint;
  let inventoryItemId: bigint;
  let uomId: bigint;
  let batchId: bigint;
  let barcode: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    const baseWh = branch.warehouses[0];

    const settings = await transferSettingsService.getOrCreateSettings(companyId);
    transitWarehouseId = BigInt(settings.transitWarehouseId);

    const srcWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US5-SRC-${suffix}`,
        name: `US5 Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US5-DST-${suffix}`,
        name: `US5 Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-US5-${roleTag}-${suffix}`,
          firstName: `US5-${roleTag}`,
          lastName: 'Tester',
          email: `us5-${roleTag.toLowerCase()}-${suffix}@example.com`,
          status: 'ACTIVE',
          primaryBranchId: branchId,
        },
      });
      return emp.id;
    };

    requesterEmployeeId = await createEmp('REQ');
    approverEmployeeId = await createEmp('APP');
    dispatcherEmployeeId = await createEmp('DSP');
    receiverEmployeeId = await createEmp('RCV');

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-US5-${suffix}`,
        name: `US5 Receiving Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US5-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US5-${suffix}`,
        variantName: 'Standard',
        sku: `VSKU-US5-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    barcode = `BC-US5-${suffix}`;
    await prisma.productBarcode.create({
      data: {
        companyId,
        productId: prod.id,
        variantId: variant.id,
        barcode,
        barcodeType: 'CODE128',
        isPrimary: true,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US5-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
        trackingPolicy: {
          create: {
            isBatchTracked: true,
            isSerialTracked: false,
            isExpiryTracked: true,
            issueStrategy: 'FEFO',
          },
        },
      },
    });
    inventoryItemId = item.id;

    const batch = await prisma.inventoryBatch.create({
      data: {
        companyId,
        inventoryItemId,
        batchNumber: `LOT-US5-${suffix}`,
        expiryDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        status: 'ACTIVE',
      },
    });
    batchId = batch.id;

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: sourceWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_US5',
        referenceId: `SEED-US5-${suffix}`,
        idempotencyKey: `SEED-US5-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            batchId: batchId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '60.0000',
            direction: 'IN',
            unitCost: '90.0000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('rejects over-receipt when allowOverReceipt is false, atomically relocates stock from Virtual Transit Warehouse (IN_TRANSIT) to Destination Warehouse (AVAILABLE), and completes the transfer', async () => {
    // 1. Create, approve, and dispatch 20 units
    const trf = await transferRequestService.createTransferRequest({
      companyId: companyId.toString(),
      sourceWarehouseId: sourceWarehouseId.toString(),
      destinationWarehouseId: destWarehouseId.toString(),
      priority: 'NORMAL',
      submitImmediately: true,
      requestedByEmployeeId: requesterEmployeeId.toString(),
      items: [
        {
          inventoryItemId: inventoryItemId.toString(),
          uomId: uomId.toString(),
          quantityRequested: '20.0000',
        },
      ],
    });

    await transferApprovalService.approveTransfer({
      transferId: trf.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approverEmployeeId.toString(),
      approvalLevel: 1,
    });

    const transferItemId = trf.items[0].id.toString();

    const dspRes = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchedByEmployeeId: dispatcherEmployeeId.toString(),
      idempotencyKey: `DSP-US5-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityDispatched: '20.0000',
          batchId: batchId.toString(),
        },
      ],
    });

    // 2. Reject over-receipt (25 > 20)
    await expect(
      transferReceivingService.postReceipt({
        companyId: companyId.toString(),
        transferId: trf.id.toString(),
        dispatchId: dspRes.dispatch.id.toString(),
        receivedByEmployeeId: receiverEmployeeId.toString(),
        idempotencyKey: `RCV-OVER-US5-${suffix}`,
        lines: [
          {
            transferItemId,
            quantityReceivedGood: '25.0000',
            quantityReceivedDamaged: '0.0000',
            barcodeScanned: barcode,
            batchId: batchId.toString(),
          },
        ],
      })
    ).rejects.toThrow(/Over-receipt is prohibited/i);

    // 3. Receive full 20 good units with idempotency key
    const rcvKey = `RCV-FULL-US5-${suffix}`;
    const rcvRes = await transferReceivingService.postReceipt({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchId: dspRes.dispatch.id.toString(),
      receivedByEmployeeId: receiverEmployeeId.toString(),
      idempotencyKey: rcvKey,
      lines: [
        {
          transferItemId,
          quantityReceivedGood: '20.0000',
          quantityReceivedDamaged: '0.0000',
          barcodeScanned: barcode,
          batchId: batchId.toString(),
        },
      ],
    });

    expect(rcvRes.idempotentReplay).toBe(false);
    expect(rcvRes.transfer.status).toBe('COMPLETED');
    expect(Number(rcvRes.transfer.items[0].quantityReceivedGood.toString())).toBe(20);

    // 4. Verify Virtual Transit Warehouse IN_TRANSIT balance is now 0
    const transitBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: transitWarehouseId,
        inventoryItemId,
        batchId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(Number(transitBal.quantityOnHand.toString())).toBe(0);

    // 5. Verify Destination Warehouse AVAILABLE balance is 20
    const dstBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: destWarehouseId,
        inventoryItemId,
        batchId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(dstBal.quantityOnHand.toString())).toBe(20);

    // 6. Verify idempotent replay does not double-credit destination warehouse
    const replayRes = await transferReceivingService.postReceipt({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchId: dspRes.dispatch.id.toString(),
      receivedByEmployeeId: receiverEmployeeId.toString(),
      idempotencyKey: rcvKey,
      lines: [
        {
          transferItemId,
          quantityReceivedGood: '20.0000',
          quantityReceivedDamaged: '0.0000',
          barcodeScanned: barcode,
          batchId: batchId.toString(),
        },
      ],
    });
    expect(replayRes.idempotentReplay).toBe(true);
    expect(replayRes.receipt.id).toBe(rcvRes.receipt.id);
  });
});

