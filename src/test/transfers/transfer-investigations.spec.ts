/**
 * Vitest Integration Suite: US9 - Transit Shortage Investigation & Discrepancy Resolution Workflow
 * Feature: 011-inventory-transfers (T061)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferDispatchService } from '@/modules/transfers/services/transfer-dispatch.service';
import { transferReceivingService } from '@/modules/transfers/services/transfer-receiving.service';
import { transferExceptionService } from '@/modules/transfers/services/transfer-exception.service';
import { transferReconciliationService } from '@/modules/transfers/services/transfer-reconciliation.service';

describe('US9: Transit Shortage Investigation & Discrepancy Resolution Workflow', () => {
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
  let investigatorEmployeeId: bigint;
  let controllerEmployeeId: bigint;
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
        warehouseCode: `WH-US9-SRC-${suffix}`,
        name: `US9 Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US9-DST-${suffix}`,
        name: `US9 Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-US9-${roleTag}-${suffix}`,
          firstName: `US9-${roleTag}`,
          lastName: 'Tester',
          email: `us9-${roleTag.toLowerCase()}-${suffix}@example.com`,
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
    investigatorEmployeeId = await createEmp('INV');
    controllerEmployeeId = await createEmp('CTL');

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-US9-${suffix}`,
        name: `US9 Shortage Investigation Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US9-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US9-${suffix}`,
        variantName: 'High Value Electronics',
        sku: `VSKU-US9-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US9-${suffix}`,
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
        referenceType: 'SEED_US9',
        referenceId: `SEED-US9-${suffix}`,
        idempotencyKey: `SEED-US9-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '50.0000',
            direction: 'IN',
            unitCost: '150.0000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('never silently adjusts transit shortages, keeps missing stock in WH-TRANSIT-VIRTUAL during investigation, enforces investigator != resolver Separation of Duties, and posts compensating STOCK_ADJUSTMENT upon resolution', async () => {
    // 1. Create, approve, and dispatch 20 units
    const trf = await transferRequestService.createTransferRequest({
      companyId: companyId.toString(),
      sourceWarehouseId: sourceWarehouseId.toString(),
      destinationWarehouseId: destWarehouseId.toString(),
      priority: 'URGENT',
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

    const dsp = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchedByEmployeeId: dispatcherEmployeeId.toString(),
      idempotencyKey: `DSP-US9-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityDispatched: '20.0000',
        },
      ],
    });

    // 2. Receive only 17 units on final receipt (3 units missing in transit)
    const rcvRes = await transferReceivingService.postReceipt({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchId: dsp.dispatch.id.toString(),
      receivedByEmployeeId: receiverEmployeeId.toString(),
      isFinalReceiptForShipment: true,
      notes: '3 units missing from sealed carton upon arrival',
      idempotencyKey: `RCV-SHORT-US9-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityReceivedGood: '17.0000',
          quantityReceivedDamaged: '0.0000',
        },
      ],
    });

    // 3. Verify transfer is UNDER_INVESTIGATION and SHORTAGE exception was auto-opened
    expect(rcvRes.transfer.status).toBe('UNDER_INVESTIGATION');
    expect(rcvRes.exceptions.length).toBe(1);
    const shortageExc = rcvRes.exceptions[0];
    expect(shortageExc.category).toBe('SHORTAGE');
    expect(Number(shortageExc.quantityDiscrepancy.toString())).toBe(3);

    // 4. Verify the 3 missing units are STILL in Virtual Transit Warehouse (IN_TRANSIT = 3) — zero silent write-off!
    const transitBalDuringInvestigation = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: transitWarehouseId,
        inventoryItemId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(Number(transitBalDuringInvestigation.quantityOnHand.toString())).toBe(3);

    // 5. Assign Investigator & Submit Investigation Findings
    await transferExceptionService.assignInvestigator({
      companyId: companyId.toString(),
      exceptionId: shortageExc.id.toString(),
      assignedInvestigatorEmployeeId: investigatorEmployeeId.toString(),
      actorEmployeeId: controllerEmployeeId.toString(),
      notes: 'Assigned to security & logistics auditor',
    });

    const proposed = await transferExceptionService.submitInvestigationFindings({
      companyId: companyId.toString(),
      exceptionId: shortageExc.id.toString(),
      investigatorEmployeeId: investigatorEmployeeId.toString(),
      investigationNotes: 'Carrier manifest weight discrepancy confirmed at highway weigh station.',
      evidenceDocumentUrls: ['https://storage.local/weigh-ticket-99.pdf'],
      proposedResolution: 'CONFIRMED_CARRIER_LOSS',
      resolutionNotes: 'File carrier insurance claim and write off 3 units from transit custody.',
    });
    expect(proposed.status).toBe('RESOLUTION_PROPOSED');

    // 6. Enforce Separation of Duties: Investigator CANNOT approve/resolve their own investigation
    await expect(
      transferReconciliationService.resolveException({
        companyId: companyId.toString(),
        exceptionId: shortageExc.id.toString(),
        resolvedByEmployeeId: investigatorEmployeeId.toString(),
        approveResolution: true,
      })
    ).rejects.toThrow(/Separation of Duties violation/i);

    // 7. Independent Controller approves resolution -> posts compensating STOCK_ADJUSTMENT OUT from WH-TRANSIT-VIRTUAL
    const resolved = await transferReconciliationService.resolveException({
      companyId: companyId.toString(),
      exceptionId: shortageExc.id.toString(),
      resolvedByEmployeeId: controllerEmployeeId.toString(),
      approveResolution: true,
      resolutionNotes: 'Approved carrier loss write-off per insurance claim #CLM-881',
    });

    expect(resolved.exception.status).toBe('RESOLVED');
    expect(resolved.adjustmentTransactionId).toBeTruthy();
    expect(resolved.transfer.status).toBe('COMPLETED');
    expect(Number(resolved.transfer.items[0].quantityReconciledLoss.toString())).toBe(3);

    // 8. Verify Virtual Transit Warehouse IN_TRANSIT balance is now 0
    const transitBalAfterResolution = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: transitWarehouseId,
        inventoryItemId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(Number(transitBalAfterResolution.quantityOnHand.toString())).toBe(0);

    // 9. Verify compensating STOCK_ADJUSTMENT transaction & ledger entry
    const adjTx = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: BigInt(resolved.adjustmentTransactionId!) },
      include: { ledgerEntries: true },
    });
    expect(adjTx.transactionType).toBe('STOCK_ADJUSTMENT');
    expect(adjTx.ledgerEntries.length).toBe(1);
    expect(adjTx.ledgerEntries[0].warehouseId).toBe(transitWarehouseId);
    expect(adjTx.ledgerEntries[0].direction).toBe('OUT');
    expect(adjTx.ledgerEntries[0].stockStatus).toBe('IN_TRANSIT');
    expect(Number(adjTx.ledgerEntries[0].quantityOut.toString())).toBe(3);
  });
});
