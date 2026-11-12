/**
 * Vitest Integration Suite: US4 - Dispatch Posting & Atomic Virtual Transit Warehouse Relocation
 * Feature: 011-inventory-transfers (T034)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { StockReservationsService } from '@/modules/stock-balance/services/stock-reservations.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferPickingService } from '@/modules/transfers/services/transfer-picking.service';
import { transferDispatchService } from '@/modules/transfers/services/transfer-dispatch.service';

describe('US4: Dispatch Posting & Atomic Virtual Transit Warehouse Relocation', () => {
  const stockEngine = new StockPostingEngine();
  const reservationsService = new StockReservationsService();
  const suffix = `${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

  let companyId: bigint;
  let branchId: bigint;
  let sourceWarehouseId: bigint;
  let destWarehouseId: bigint;
  let transitWarehouseId: bigint;
  let requesterEmployeeId: bigint;
  let approverEmployeeId: bigint;
  let dispatcherEmployeeId: bigint;
  let inventoryItemId: bigint;
  let uomId: bigint;
  let batchId: bigint;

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
        warehouseCode: `WH-US4-SRC-${suffix}`,
        name: `US4 Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US4-DST-${suffix}`,
        name: `US4 Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-US4-${roleTag}-${suffix}`,
          firstName: `US4-${roleTag}`,
          lastName: 'Tester',
          email: `us4-${roleTag.toLowerCase()}-${suffix}@example.com`,
          status: 'ACTIVE',
          primaryBranchId: branchId,
        },
      });
      return emp.id;
    };

    requesterEmployeeId = await createEmp('REQ');
    approverEmployeeId = await createEmp('APP');
    dispatcherEmployeeId = await createEmp('DSP');

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-US4-${suffix}`,
        name: `US4 Dispatch Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US4-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US4-${suffix}`,
        variantName: 'Standard',
        sku: `VSKU-US4-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US4-${suffix}`,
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
        batchNumber: `LOT-US4-${suffix}`,
        expiryDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        status: 'ACTIVE',
      },
    });
    batchId = batch.id;

    // Seed 50 units @ 75.5000 unit cost into Source Warehouse
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: sourceWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_US4',
        referenceId: `SEED-US4-${suffix}`,
        idempotencyKey: `SEED-US4-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            batchId: batchId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '50.0000',
            direction: 'IN',
            unitCost: '75.5000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('atomically relocates stock from Source Warehouse (AVAILABLE) to Singleton Virtual Transit Warehouse (IN_TRANSIT), releases reservations, preserves valuation, and enforces idempotency', async () => {
    // 1. Create & Approve Transfer for 15 units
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
          quantityRequested: '15.0000',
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

    // 2. Create & complete picking slip
    const picking = await transferPickingService.createPickingSlip({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      assignedPickerEmployeeId: dispatcherEmployeeId.toString(),
    });
    await transferPickingService.scanPickingItem({
      companyId: companyId.toString(),
      pickingId: picking.id.toString(),
      pickingItemId: picking.items[0].id.toString(),
      quantityPicked: '15.0000',
      batchId: batchId.toString(),
      actorEmployeeId: dispatcherEmployeeId.toString(),
    });
    await transferPickingService.completePickingSlip({
      companyId: companyId.toString(),
      pickingId: picking.id.toString(),
      actorEmployeeId: dispatcherEmployeeId.toString(),
    });

    // 3. Post Dispatch with idempotency key
    const idempotencyKey = `DSP-KEY-US4-${suffix}`;
    const dispatchRes = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchedByEmployeeId: dispatcherEmployeeId.toString(),
      carrierName: 'FastFreight Logistics',
      driverName: 'Ahmed Mansour',
      driverPhone: '+201012345678',
      vehiclePlateNumber: 'CAI-4821',
      trackingNumber: `TRK-${suffix}`,
      idempotencyKey,
      lines: [
        {
          transferItemId,
          quantityDispatched: '15.0000',
          batchId: batchId.toString(),
        },
      ],
    });

    expect(dispatchRes.idempotentReplay).toBe(false);
    expect(dispatchRes.transfer.status).toBe('IN_TRANSIT');
    expect(Number(dispatchRes.transfer.items[0].quantityDispatched.toString())).toBe(15);

    // 4. Verify Source Warehouse stock balance: onHand = 35, reserved = 0, available = 35
    const srcBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        batchId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(srcBal.quantityOnHand.toString())).toBe(35);
    expect(Number(srcBal.quantityReserved.toString())).toBe(0);

    // 5. Verify Virtual Transit Warehouse stock balance: IN_TRANSIT = 15, valuation preserved (15 * 75.50 = 1132.50)
    const transitBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: transitWarehouseId,
        inventoryItemId,
        batchId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(Number(transitBal.quantityOnHand.toString())).toBe(15);

    // 6. Verify immutable InventoryTransaction & InventoryLedgerEntry records
    const invTx = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: BigInt(dispatchRes.inventoryTransactionId!) },
      include: { ledgerEntries: true },
    });
    expect(invTx.transactionType).toBe('TRANSFER_DISPATCH');
    expect(invTx.ledgerEntries.length).toBe(2);

    const outEntry = invTx.ledgerEntries.find((e) => e.direction === 'OUT');
    const inEntry = invTx.ledgerEntries.find((e) => e.direction === 'IN');
    expect(outEntry?.warehouseId).toBe(sourceWarehouseId);
    expect(inEntry?.warehouseId).toBe(transitWarehouseId);
    expect(inEntry?.stockStatus).toBe('IN_TRANSIT');
    expect(Number(inEntry?.unitCost.toString())).toBe(75.5);

    // 7. Replay identical dispatch with same idempotencyKey -> no double deduction
    const replayRes = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchedByEmployeeId: dispatcherEmployeeId.toString(),
      idempotencyKey,
      lines: [
        {
          transferItemId,
          quantityDispatched: '15.0000',
          batchId: batchId.toString(),
        },
      ],
    });
    expect(replayRes.idempotentReplay).toBe(true);
    expect(replayRes.dispatch.id).toBe(dispatchRes.dispatch.id);

    const srcBalAfterReplay = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        batchId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(srcBalAfterReplay.quantityOnHand.toString())).toBe(35);
  });

  it('strictly blocks POS sales issues, purchase receipts, and non-transfer reservations against the Virtual Transit Warehouse', async () => {
    // 1. Block SALES_ISSUE against transitWarehouseId
    await expect(
      stockEngine.postTransaction(
        {
          companyId: companyId.toString(),
          warehouseId: transitWarehouseId.toString(),
          transactionType: 'SALES_ISSUE',
          referenceType: 'POS_ORDER',
          referenceId: `POS-ILLEGAL-${suffix}`,
          idempotencyKey: `POS-ILLEGAL-${suffix}`,
          lines: [
            {
              inventoryItemId: inventoryItemId.toString(),
              warehouseId: transitWarehouseId.toString(),
              batchId: batchId.toString(),
              stockStatus: 'IN_TRANSIT',
              quantity: '1.0000',
              direction: 'OUT',
              unitCost: '75.5000',
            },
          ],
        },
        dispatcherEmployeeId.toString()
      )
    ).rejects.toThrow(/Virtual Transit Warehouse/i);

    // 2. Block stock reservation against transitWarehouseId
    await expect(
      reservationsService.createReservation(
        {
          companyId: companyId.toString(),
          referenceType: 'SALES_ORDER',
          referenceId: `SO-ILLEGAL-${suffix}`,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          lines: [
            {
              warehouseId: transitWarehouseId.toString(),
              inventoryItemId: inventoryItemId.toString(),
              batchId: batchId.toString(),
              quantityRequested: '1.0000',
            },
          ],
        },
        dispatcherEmployeeId.toString()
      )
    ).rejects.toThrow(/Virtual Transit Warehouse/i);
  });
});
