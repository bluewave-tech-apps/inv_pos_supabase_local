/**
 * High-Concurrency Race Condition Integration Suite
 * Feature: 011-inventory-transfers (Phase 14: T083)
 *
 * Verifies pessimistic row-level locking (SELECT ... FOR UPDATE) during simultaneous
 * transfer approvals against scarce stock: exactly the available stock is reserved,
 * zero double-allocations occur, and surplus attempts fail safely.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';

describe('T083: High-Concurrency Transfer Approvals Against Limited Stock', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = `${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

  let companyId: bigint;
  let branchId: bigint;
  let sourceWarehouseId: bigint;
  let destWarehouseId: bigint;
  let requesterEmployeeId: bigint;
  let approverEmployeeId: bigint;
  let inventoryItemId: bigint;
  let uomId: bigint;
  let batchId: bigint;

  // We seed exactly 30 units of stock.
  // We create 20 concurrent transfer requests for 5 units each (demanding 100 units total).
  // At most 6 transfers (6 * 5 = 30 units) can succeed; the remaining 14 MUST be rejected.
  const SEEDED_STOCK = 30;
  const REQUEST_QTY = 5;
  const CONCURRENT_REQUESTS = 20;
  const MAX_SUCCESSFUL = Math.floor(SEEDED_STOCK / REQUEST_QTY); // 6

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
        warehouseCode: `WH-CONC-SRC-${suffix}`,
        name: `Concurrency Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-CONC-DST-${suffix}`,
        name: `Concurrency Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-CONC-${roleTag}-${suffix}`,
          firstName: `CONC-${roleTag}`,
          lastName: 'Tester',
          email: `conc-${roleTag.toLowerCase()}-${suffix}@example.com`,
          status: 'ACTIVE',
          primaryBranchId: branchId,
        },
      });
      return emp.id;
    };

    requesterEmployeeId = await createEmp('REQ');
    approverEmployeeId = await createEmp('APP');

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-CONC-${suffix}`,
        name: `Concurrency Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-CONC-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-CONC-${suffix}`,
        variantName: 'Concurrency SKU',
        sku: `VSKU-CONC-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-CONC-${suffix}`,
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
        batchNumber: `LOT-CONC-${suffix}`,
        expiryDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
        status: 'ACTIVE',
      },
    });
    batchId = batch.id;

    // Seed exactly SEEDED_STOCK units in Source Warehouse
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: sourceWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_CONC',
        referenceId: `SEED-CONC-${suffix}`,
        idempotencyKey: `SEED-CONC-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            batchId: batchId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: `${SEEDED_STOCK}.0000`,
            direction: 'IN',
            unitCost: '10.0000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('safely handles concurrent approval attempts: prevents over-reservation and guarantees exact stock conservation', async () => {
    // 1. Create CONCURRENT_REQUESTS transfer requests simultaneously, all requesting 5 units
    const transfers = await Promise.all(
      Array.from({ length: CONCURRENT_REQUESTS }, async () => {
        return await transferRequestService.createTransferRequest({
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
              quantityRequested: `${REQUEST_QTY}.0000`,
            },
          ],
        });
      })
    );

    expect(transfers.length).toBe(CONCURRENT_REQUESTS);

    // 2. Fire concurrent approval attempts for all transfers simultaneously
    const results = await Promise.allSettled(
      transfers.map((trf) =>
        transferApprovalService.approveTransfer({
          transferId: trf.id.toString(),
          companyId: companyId.toString(),
          approverEmployeeId: approverEmployeeId.toString(),
          approvalLevel: 1,
        })
      )
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    // 3. Exactly MAX_SUCCESSFUL (6) approvals can succeed; the rest must fail with Insufficient stock
    expect(fulfilled.length).toBe(MAX_SUCCESSFUL);
    expect(rejected.length).toBe(CONCURRENT_REQUESTS - MAX_SUCCESSFUL);

    // Verify rejection reasons indicate insufficient available stock / full reservation
    for (const rej of rejected) {
      if (rej.status === 'rejected') {
        expect(rej.reason.message).toMatch(
          /(Insufficient available stock|all on-hand stock is already reserved)/i
        );
      }
    }

    // 4. Verify Stock Balance: reserved MUST equal exactly 30, never exceeding onHand (30)
    const finalBalance = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        batchId,
        stockStatus: 'AVAILABLE',
      },
    });

    expect(Number(finalBalance.quantityOnHand.toString())).toBe(SEEDED_STOCK);
    expect(Number(finalBalance.quantityReserved.toString())).toBe(SEEDED_STOCK);
    const available =
      Number(finalBalance.quantityOnHand.toString()) -
      Number(finalBalance.quantityReserved.toString());
    expect(available).toBe(0);

    // 5. Verify total active reservation lines in database equals SEEDED_STOCK
    const activeReservations = await prisma.stockReservationLine.findMany({
      where: {
        inventoryItemId,
        warehouseId: sourceWarehouseId,
        reservation: { status: 'ACTIVE' },
      },
    });

    const totalReservedInDb = activeReservations.reduce(
      (acc, line) => acc + Number(line.quantityReserved.toString()),
      0
    );
    expect(totalReservedInDb).toBe(SEEDED_STOCK);
  });
});
