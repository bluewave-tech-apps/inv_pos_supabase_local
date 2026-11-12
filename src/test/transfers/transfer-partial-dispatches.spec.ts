/**
 * Vitest Integration Suite: US6 - Partial Dispatches & Cumulative Fulfillment Tracking
 * Feature: 011-inventory-transfers (T048)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferDispatchService } from '@/modules/transfers/services/transfer-dispatch.service';
import { transferReceivingService } from '@/modules/transfers/services/transfer-receiving.service';

describe('US6: Partial Dispatches & Cumulative Fulfillment Tracking', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = `${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

  let companyId: bigint;
  let branchId: bigint;
  let sourceWarehouseId: bigint;
  let destWarehouseId: bigint;
  let requesterEmployeeId: bigint;
  let approverEmployeeId: bigint;
  let dispatcherEmployeeId: bigint;
  let receiverEmployeeId: bigint;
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
        warehouseCode: `WH-US6-SRC-${suffix}`,
        name: `US6 Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US6-DST-${suffix}`,
        name: `US6 Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-US6-${roleTag}-${suffix}`,
          firstName: `US6-${roleTag}`,
          lastName: 'Tester',
          email: `us6-${roleTag.toLowerCase()}-${suffix}@example.com`,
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
        productCode: `PRD-US6-${suffix}`,
        name: `US6 Partial Dispatch Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US6-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US6-${suffix}`,
        variantName: 'Standard',
        sku: `VSKU-US6-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US6-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: sourceWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_US6',
        referenceId: `SEED-US6-${suffix}`,
        idempotencyKey: `SEED-US6-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '100.0000',
            direction: 'IN',
            unitCost: '25.0000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('supports multi-shipment partial dispatches, blocks over-dispatching, and closes remaining un-dispatched balance with reservation release', async () => {
    // 1. Create & Approve Transfer for 30 units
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
          quantityRequested: '30.0000',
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

    // 2. Dispatch Shipment #1 for 12 units -> status = PARTIALLY_DISPATCHED
    const dsp1 = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchedByEmployeeId: dispatcherEmployeeId.toString(),
      carrierName: 'Truck #1',
      idempotencyKey: `DSP1-US6-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityDispatched: '12.0000',
        },
      ],
    });

    expect(dsp1.transfer.status).toBe('PARTIALLY_DISPATCHED');
    expect(Number(dsp1.transfer.items[0].quantityDispatched.toString())).toBe(12);

    // Source warehouse should have 88 onHand and 18 still reserved
    const balAfterDsp1 = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balAfterDsp1.quantityOnHand.toString())).toBe(88);
    expect(Number(balAfterDsp1.quantityReserved.toString())).toBe(18);

    // 3. Reject Dispatch Shipment attempting 20 units (exceeds remaining 18)
    await expect(
      transferDispatchService.postDispatch({
        companyId: companyId.toString(),
        transferId: trf.id.toString(),
        dispatchedByEmployeeId: dispatcherEmployeeId.toString(),
        idempotencyKey: `DSP-OVER-US6-${suffix}`,
        lines: [
          {
            transferItemId,
            quantityDispatched: '20.0000',
          },
        ],
      })
    ).rejects.toThrow(/exceeds remaining un-dispatched approved quantity/i);

    // 4. Dispatch Shipment #2 for 10 units -> cumulative dispatched = 22, remaining = 8
    const dsp2 = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchedByEmployeeId: dispatcherEmployeeId.toString(),
      carrierName: 'Truck #2',
      idempotencyKey: `DSP2-US6-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityDispatched: '10.0000',
        },
      ],
    });
    expect(dsp2.transfer.status).toBe('PARTIALLY_DISPATCHED');
    expect(Number(dsp2.transfer.items[0].quantityDispatched.toString())).toBe(22);

    // 5. Close remaining 8 un-dispatched units -> releases the remaining 8 reserved units and transitions to IN_TRANSIT
    const closedTrf = await transferRequestService.closeRemainingTransferBalance({
      transferId: trf.id.toString(),
      companyId: companyId.toString(),
      actorEmployeeId: dispatcherEmployeeId.toString(),
      closureReason: 'Remaining 8 units out of stock for season; closing balance',
    });

    expect(closedTrf.status).toBe('IN_TRANSIT');
    expect(Number(closedTrf.items[0].quantityCancelled.toString())).toBe(8);

    const balAfterClose = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balAfterClose.quantityOnHand.toString())).toBe(78);
    expect(Number(balAfterClose.quantityReserved.toString())).toBe(0);

    // 6. Receive all 22 dispatched units -> transfer transitions to COMPLETED
    const rcv = await transferReceivingService.postReceipt({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      receivedByEmployeeId: receiverEmployeeId.toString(),
      idempotencyKey: `RCV-US6-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityReceivedGood: '22.0000',
          quantityReceivedDamaged: '0.0000',
        },
      ],
    });
    expect(rcv.transfer.status).toBe('COMPLETED');
  });
});
