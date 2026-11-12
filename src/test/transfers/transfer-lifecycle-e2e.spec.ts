/**
 * Vitest Full End-to-End Lifecycle Integration Test: Inventory Balance Transfer Module
 * Feature: 011-inventory-transfers (Phase 14: T082)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferPickingService } from '@/modules/transfers/services/transfer-picking.service';
import { transferDispatchService } from '@/modules/transfers/services/transfer-dispatch.service';
import { transferReceivingService } from '@/modules/transfers/services/transfer-receiving.service';
import { transferExceptionService } from '@/modules/transfers/services/transfer-exception.service';
import { transferReconciliationService } from '@/modules/transfers/services/transfer-reconciliation.service';
import { transferAuditService } from '@/modules/transfers/services/transfer-audit.service';

describe('T082: End-to-End Three-Step Inventory Transfer Lifecycle', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = `${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

  let companyId: bigint;
  let branchId: bigint;
  let sourceWarehouseId: bigint;
  let destWarehouseId: bigint;
  let transitWarehouseId: bigint;
  let requesterId: bigint;
  let approverId: bigint;
  let pickerId: bigint;
  let dispatcherId: bigint;
  let receiverId: bigint;
  let investigatorId: bigint;
  let controllerId: bigint;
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
        warehouseCode: `WH-E2E-SRC-${suffix}`,
        name: `E2E Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-E2E-DST-${suffix}`,
        name: `E2E Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-E2E-${roleTag}-${suffix}`,
          firstName: `E2E-${roleTag}`,
          lastName: 'User',
          email: `e2e-${roleTag.toLowerCase()}-${suffix}@example.com`,
          status: 'ACTIVE',
          primaryBranchId: branchId,
        },
      });
      return emp.id;
    };

    requesterId = await createEmp('REQ');
    approverId = await createEmp('APP');
    pickerId = await createEmp('PCK');
    dispatcherId = await createEmp('DSP');
    receiverId = await createEmp('RCV');
    investigatorId = await createEmp('INV');
    controllerId = await createEmp('CTL');

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-E2E-${suffix}`,
        name: `E2E Enterprise Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-E2E-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-E2E-${suffix}`,
        variantName: 'Enterprise SKU',
        sku: `VSKU-E2E-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-E2E-${suffix}`,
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
        batchNumber: `LOT-E2E-${suffix}`,
        expiryDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
        status: 'ACTIVE',
      },
    });
    batchId = batch.id;

    // Seed 100 units @ 50.0000 in Source Warehouse
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: sourceWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_E2E',
        referenceId: `SEED-E2E-${suffix}`,
        idempotencyKey: `SEED-E2E-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            batchId: batchId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '100.0000',
            direction: 'IN',
            unitCost: '50.0000',
          },
        ],
      },
      requesterId.toString()
    );
  });

  it('executes complete lifecycle: Draft -> Submit -> Approve (Reservation) -> Pick -> Dispatch (Transit Custody) -> Receive (Good + Quarantine Damaged + Shortage) -> Investigate & Reconcile -> Completed with 100% stock conservation', async () => {
    // Step 1: Create DRAFT transfer for 30 units and submit
    const draft = await transferRequestService.createTransferRequest({
      companyId: companyId.toString(),
      sourceWarehouseId: sourceWarehouseId.toString(),
      destinationWarehouseId: destWarehouseId.toString(),
      priority: 'HIGH',
      submitImmediately: false,
      requestedByEmployeeId: requesterId.toString(),
      items: [
        {
          inventoryItemId: inventoryItemId.toString(),
          uomId: uomId.toString(),
          quantityRequested: '30.0000',
        },
      ],
    });
    expect(draft.status).toBe('DRAFT');

    const submitted = await transferRequestService.submitTransferRequest({
      transferId: draft.id.toString(),
      companyId: companyId.toString(),
      actorEmployeeId: requesterId.toString(),
    });
    expect(submitted.status).toBe('PENDING_APPROVAL');

    // Step 2: Approve transfer -> reserves 30 units at Source Warehouse
    const approvedRes = await transferApprovalService.approveTransfer({
      transferId: draft.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approverId.toString(),
      approvalLevel: 1,
    });
    expect(approvedRes.transfer.status).toBe('APPROVED');

    const transferItemId = draft.items[0].id.toString();

    // Step 3: Create & complete picking slip for 30 units
    const picking = await transferPickingService.createPickingSlip({
      companyId: companyId.toString(),
      transferId: draft.id.toString(),
      assignedPickerEmployeeId: pickerId.toString(),
    });
    await transferPickingService.scanPickingItem({
      companyId: companyId.toString(),
      pickingId: picking.id.toString(),
      pickingItemId: picking.items[0].id.toString(),
      quantityPicked: '30.0000',
      batchId: batchId.toString(),
      actorEmployeeId: pickerId.toString(),
    });
    await transferPickingService.completePickingSlip({
      companyId: companyId.toString(),
      pickingId: picking.id.toString(),
      actorEmployeeId: pickerId.toString(),
    });

    // Step 4: Dispatch 30 units -> moves 30 units from Source Warehouse AVAILABLE to WH-TRANSIT-VIRTUAL IN_TRANSIT
    const dsp = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: draft.id.toString(),
      dispatchedByEmployeeId: dispatcherId.toString(),
      carrierName: 'National Logistics',
      idempotencyKey: `DSP-E2E-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityDispatched: '30.0000',
          batchId: batchId.toString(),
        },
      ],
    });
    expect(dsp.transfer.status).toBe('IN_TRANSIT');

    // Step 5: Receive 25 Good + 3 Damaged (Quarantine) + 2 Missing (Shortage on final receipt)
    const rcv = await transferReceivingService.postReceipt({
      companyId: companyId.toString(),
      transferId: draft.id.toString(),
      dispatchId: dsp.dispatch.id.toString(),
      receivedByEmployeeId: receiverId.toString(),
      isFinalReceiptForShipment: true,
      idempotencyKey: `RCV-E2E-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityReceivedGood: '25.0000',
          quantityReceivedDamaged: '3.0000',
          damageReason: 'Outer box punctured in transit',
          damagePhotoUrls: ['https://storage.local/e2e-damage-1.jpg'],
          batchId: batchId.toString(),
        },
      ],
    });

    // Transfer is UNDER_INVESTIGATION because 2 units are missing in transit
    expect(rcv.transfer.status).toBe('UNDER_INVESTIGATION');
    const shortageExc = rcv.exceptions.find((e) => e.category === 'SHORTAGE')!;
    expect(shortageExc).toBeDefined();
    expect(Number(shortageExc.quantityDiscrepancy.toString())).toBe(2);

    // Step 6: Investigate & Reconcile the 2-unit shortage
    await transferExceptionService.submitInvestigationFindings({
      companyId: companyId.toString(),
      exceptionId: shortageExc.id.toString(),
      investigatorEmployeeId: investigatorId.toString(),
      investigationNotes: 'Confirmed 2 units lost by carrier; claim filed.',
      proposedResolution: 'CONFIRMED_CARRIER_LOSS',
    });

    const reconciled = await transferReconciliationService.resolveException({
      companyId: companyId.toString(),
      exceptionId: shortageExc.id.toString(),
      resolvedByEmployeeId: controllerId.toString(),
      approveResolution: true,
    });

    expect(reconciled.transfer.status).toBe('COMPLETED');

    // Step 7: Verify 100% Stock Conservation Across All Warehouses:
    // Initial 100 = 70 Source AVAILABLE + 0 Transit IN_TRANSIT + 25 Dest AVAILABLE + 3 Dest DAMAGED + 2 Reconciled Write-Off
    const srcBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        batchId,
        stockStatus: 'AVAILABLE',
      },
    });
    const transitBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: transitWarehouseId,
        inventoryItemId,
        batchId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    const dstAvailBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: destWarehouseId,
        inventoryItemId,
        batchId,
        stockStatus: 'AVAILABLE',
      },
    });
    const dstDmgBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: destWarehouseId,
        inventoryItemId,
        batchId,
        stockStatus: 'DAMAGED',
      },
    });

    expect(Number(srcBal.quantityOnHand.toString())).toBe(70);
    expect(Number(srcBal.quantityReserved.toString())).toBe(0);
    expect(Number(transitBal.quantityOnHand.toString())).toBe(0);
    expect(Number(dstAvailBal.quantityOnHand.toString())).toBe(25);
    expect(Number(dstDmgBal.quantityOnHand.toString())).toBe(3);

    // Step 8: Verify immutable audit timeline recorded every transition
    const timeline = await transferAuditService.getTransferTimeline(draft.id);
    expect(timeline.length).toBeGreaterThanOrEqual(6);
  });
});

