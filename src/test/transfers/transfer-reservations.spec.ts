/**
 * Vitest Integration Suite: US2 - Automated Stock Reservation on Approval & Safe Cancellation
 * Feature: 011-inventory-transfers (T021)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferCancellationService } from '@/modules/transfers/services/transfer-cancellation.service';

describe('US2: Automated Stock Reservation on Approval & Safe Cancellation', () => {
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
        warehouseCode: `WH-US2-SRC-${suffix}`,
        name: `US2 Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US2-DST-${suffix}`,
        name: `US2 Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-US2-${roleTag}-${suffix}`,
          firstName: `US2-${roleTag}`,
          lastName: 'Tester',
          email: `us2-${roleTag.toLowerCase()}-${suffix}@example.com`,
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
        productCode: `PRD-US2-${suffix}`,
        name: `US2 Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US2-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US2-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-US2-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US2-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Seed 100 units @ 15.0000 in sourceWarehouseId
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: sourceWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_US2',
        referenceId: `SEED-US2-${suffix}`,
        idempotencyKey: `SEED-US2-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '100.0000',
            direction: 'IN',
            unitCost: '15.0000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('atomically reserves source stock on approval, blocks over-commitment, and releases reservation on cancellation', async () => {
    // Create Two Transfer Requests (70 units and 50 units) while 100 units are available
    const trf1 = await transferRequestService.createTransferRequest({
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
          quantityRequested: '70.0000',
        },
      ],
    });

    const trf2 = await transferRequestService.createTransferRequest({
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
          quantityRequested: '50.0000',
        },
      ],
    });

    // 1. Approve trf1 (70 units) -> succeeds and reserves 70 units
    const approved1 = await transferApprovalService.approveTransfer({
      transferId: trf1.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approverEmployeeId.toString(),
      approvalLevel: 1,
    });
    expect(approved1.transfer.status).toBe('APPROVED');

    // Verify stock balance at source: on_hand = 100, reserved = 70, available = 30
    const balAfterApprove1 = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balAfterApprove1.quantityOnHand.toString())).toBe(100);
    expect(Number(balAfterApprove1.quantityReserved.toString())).toBe(70);

    // 2. Attempt to approve trf2 (50 units) when only 30 units remain available -> blocked!
    await expect(
      transferApprovalService.approveTransfer({
        transferId: trf2.id.toString(),
        companyId: companyId.toString(),
        approverEmployeeId: approverEmployeeId.toString(),
        approvalLevel: 1,
      })
    ).rejects.toThrow(/Insufficient available stock/i);

    // 3. Cancel trf1 before dispatch -> releases the 70 reserved units!
    const cancelled1 = await transferCancellationService.cancelTransfer({
      transferId: trf1.id.toString(),
      companyId: companyId.toString(),
      actorEmployeeId: requesterEmployeeId.toString(),
      cancellationReason: 'Order consolidated into weekly replenishment',
    });
    expect(cancelled1.status).toBe('CANCELLED');
    expect(cancelled1.cancellationReason).toBe('Order consolidated into weekly replenishment');

    // Verify stock balance at source is restored: on_hand = 100, reserved = 0
    const balAfterCancel1 = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balAfterCancel1.quantityOnHand.toString())).toBe(100);
    expect(Number(balAfterCancel1.quantityReserved.toString())).toBe(0);

    // 4. Now trf2 (50 units) can be approved because 100 units are available again!
    const approved2 = await transferApprovalService.approveTransfer({
      transferId: trf2.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approverEmployeeId.toString(),
      approvalLevel: 1,
    });
    expect(approved2.transfer.status).toBe('APPROVED');

    const balAfterApprove2 = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balAfterApprove2.quantityReserved.toString())).toBe(50);
  });
});

