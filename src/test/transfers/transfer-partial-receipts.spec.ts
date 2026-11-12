/**
 * Vitest Integration Suite: US7 - Partial Receipts & Multi-Shipment Staggered In-Transit Tracking
 * Feature: 011-inventory-transfers (T053)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferDispatchService } from '@/modules/transfers/services/transfer-dispatch.service';
import { transferReceivingService } from '@/modules/transfers/services/transfer-receiving.service';
import { calculateRemainingInTransit } from '@/modules/transfers/utils/transfer-math';

describe('US7: Partial Receipts & Multi-Shipment Staggered In-Transit Tracking', () => {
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
        warehouseCode: `WH-US7-SRC-${suffix}`,
        name: `US7 Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US7-DST-${suffix}`,
        name: `US7 Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-US7-${roleTag}-${suffix}`,
          firstName: `US7-${roleTag}`,
          lastName: 'Tester',
          email: `us7-${roleTag.toLowerCase()}-${suffix}@example.com`,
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
        productCode: `PRD-US7-${suffix}`,
        name: `US7 Partial Receipt Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US7-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US7-${suffix}`,
        variantName: 'Standard',
        sku: `VSKU-US7-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US7-${suffix}`,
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
        referenceType: 'SEED_US7',
        referenceId: `SEED-US7-${suffix}`,
        idempotencyKey: `SEED-US7-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '80.0000',
            direction: 'IN',
            unitCost: '30.0000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('tracks staggered partial receipts across shipments and maintains exact IN_TRANSIT custody balances until final receipt completes the transfer', async () => {
    // 1. Create, approve, and dispatch 40 units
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
          quantityRequested: '40.0000',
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

    const dsp = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchedByEmployeeId: dispatcherEmployeeId.toString(),
      idempotencyKey: `DSP-US7-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityDispatched: '40.0000',
        },
      ],
    });

    // 2. Receive Staggered Shipment #1 (15 units) -> PARTIALLY_RECEIVED, 25 remain IN_TRANSIT
    const rcv1 = await transferReceivingService.postReceipt({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchId: dsp.dispatch.id.toString(),
      receivedByEmployeeId: receiverEmployeeId.toString(),
      idempotencyKey: `RCV1-US7-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityReceivedGood: '15.0000',
          quantityReceivedDamaged: '0.0000',
        },
      ],
    });

    expect(rcv1.transfer.status).toBe('PARTIALLY_RECEIVED');
    const itemAfterRcv1 = rcv1.transfer.items[0];
    expect(Number(itemAfterRcv1.quantityReceivedGood.toString())).toBe(15);

    const remainingInTransitAfter1 = calculateRemainingInTransit({
      quantityDispatched: itemAfterRcv1.quantityDispatched.toString(),
      quantityReceivedGood: itemAfterRcv1.quantityReceivedGood.toString(),
      quantityReceivedDamaged: itemAfterRcv1.quantityReceivedDamaged.toString(),
      quantityReconciledLoss: itemAfterRcv1.quantityReconciledLoss.toString(),
    });
    expect(Number(remainingInTransitAfter1)).toBe(25);

    const transitBal1 = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: transitWarehouseId,
        inventoryItemId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(Number(transitBal1.quantityOnHand.toString())).toBe(25);

    // 3. Receive Staggered Shipment #2 (remaining 25 units) -> COMPLETED, 0 remain IN_TRANSIT
    const rcv2 = await transferReceivingService.postReceipt({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchId: dsp.dispatch.id.toString(),
      receivedByEmployeeId: receiverEmployeeId.toString(),
      idempotencyKey: `RCV2-US7-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityReceivedGood: '25.0000',
          quantityReceivedDamaged: '0.0000',
        },
      ],
    });

    expect(rcv2.transfer.status).toBe('COMPLETED');
    expect(Number(rcv2.transfer.items[0].quantityReceivedGood.toString())).toBe(40);

    const transitBal2 = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: transitWarehouseId,
        inventoryItemId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(Number(transitBal2.quantityOnHand.toString())).toBe(0);

    const dstBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: destWarehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(dstBal.quantityOnHand.toString())).toBe(40);
  });
});

