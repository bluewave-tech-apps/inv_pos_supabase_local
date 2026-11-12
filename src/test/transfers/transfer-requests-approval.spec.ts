/**
 * Vitest Integration Suite: US1 - Multi-Tier Transfer Request Creation & Approval
 * Feature: 011-inventory-transfers (T012)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';

describe('US1: Multi-Tier Transfer Request Creation & Approval', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = `${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

  let companyId: bigint;
  let branchId: bigint;
  let sourceWarehouseId: bigint;
  let destWarehouseId: bigint;
  let transitWarehouseId: bigint;
  let requesterEmployeeId: bigint;
  let approver1EmployeeId: bigint;
  let approver2EmployeeId: bigint;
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

    // Ensure singleton Virtual Transit Warehouse exists
    const settings = await transferSettingsService.getOrCreateSettings(companyId);
    transitWarehouseId = BigInt(settings.transitWarehouseId);

    // Create dedicated source & destination warehouses
    const srcWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US1-SRC-${suffix}`,
        name: `US1 Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US1-DST-${suffix}`,
        name: `US1 Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    // Create 3 distinct active employees for Separation of Duties & Multi-Tier Approval
    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-US1-${roleTag}-${suffix}`,
          firstName: `US1-${roleTag}`,
          lastName: 'Tester',
          email: `us1-${roleTag.toLowerCase()}-${suffix}@example.com`,
          status: 'ACTIVE',
          primaryBranchId: branchId,
        },
      });
      return emp.id;
    };

    requesterEmployeeId = await createEmp('REQ');
    approver1EmployeeId = await createEmp('AP1');
    approver2EmployeeId = await createEmp('AP2');

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-US1-${suffix}`,
        name: `US1 Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US1-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US1-${suffix}`,
        variantName: 'Standard',
        sku: `VSKU-US1-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US1-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Seed 200 units @ 25.0000 in sourceWarehouseId
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: sourceWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_US1',
        referenceId: `SEED-US1-${suffix}`,
        idempotencyKey: `SEED-US1-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '200.0000',
            direction: 'IN',
            unitCost: '25.0000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('rejects transfer creation when source and destination warehouses are identical', async () => {
    await expect(
      transferRequestService.createTransferRequest({
        companyId: companyId.toString(),
        sourceWarehouseId: sourceWarehouseId.toString(),
        destinationWarehouseId: sourceWarehouseId.toString(),
        priority: 'NORMAL',
        submitImmediately: false,
        requestedByEmployeeId: requesterEmployeeId.toString(),
        items: [
          {
            inventoryItemId: inventoryItemId.toString(),
            uomId: uomId.toString(),
            quantityRequested: '10.0000',
          },
        ],
      })
    ).rejects.toThrow(/distinct/i);
  });

  it('rejects transfer creation when Virtual Transit Warehouse is selected as origin or destination', async () => {
    await expect(
      transferRequestService.createTransferRequest({
        companyId: companyId.toString(),
        sourceWarehouseId: transitWarehouseId.toString(),
        destinationWarehouseId: destWarehouseId.toString(),
        priority: 'NORMAL',
        submitImmediately: false,
        requestedByEmployeeId: requesterEmployeeId.toString(),
        items: [
          {
            inventoryItemId: inventoryItemId.toString(),
            uomId: uomId.toString(),
            quantityRequested: '10.0000',
          },
        ],
      })
    ).rejects.toThrow(/Virtual Transit Warehouse/i);

    await expect(
      transferRequestService.createTransferRequest({
        companyId: companyId.toString(),
        sourceWarehouseId: sourceWarehouseId.toString(),
        destinationWarehouseId: transitWarehouseId.toString(),
        priority: 'NORMAL',
        submitImmediately: false,
        requestedByEmployeeId: requesterEmployeeId.toString(),
        items: [
          {
            inventoryItemId: inventoryItemId.toString(),
            uomId: uomId.toString(),
            quantityRequested: '10.0000',
          },
        ],
      })
    ).rejects.toThrow(/Virtual Transit Warehouse/i);
  });

  it('blocks submission when requested quantity exceeds real-time available stock at source warehouse', async () => {
    await expect(
      transferRequestService.createTransferRequest({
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
            quantityRequested: '500.0000', // Only 200 available
          },
        ],
      })
    ).rejects.toThrow(/Insufficient available stock/i);
  });

  it('creates a DRAFT, updates it, submits, enforces Separation of Duties, returns for correction, and approves', async () => {
    // 1. Create Draft
    const draft = await transferRequestService.createTransferRequest({
      companyId: companyId.toString(),
      sourceWarehouseId: sourceWarehouseId.toString(),
      destinationWarehouseId: destWarehouseId.toString(),
      priority: 'NORMAL',
      reason: 'Branch restocking',
      submitImmediately: false,
      requestedByEmployeeId: requesterEmployeeId.toString(),
      items: [
        {
          inventoryItemId: inventoryItemId.toString(),
          uomId: uomId.toString(),
          quantityRequested: '40.0000',
        },
      ],
    });

    expect(draft.status).toBe('DRAFT');
    expect(Number(draft.items[0].quantityRequested.toString())).toBe(40);
    expect(Number(draft.items[0].unitCost?.toString())).toBe(25);

    // 2. Update Draft to 50 units
    const updatedDraft = await transferRequestService.updateDraft({
      transferId: draft.id.toString(),
      companyId: companyId.toString(),
      priority: 'HIGH',
      actorEmployeeId: requesterEmployeeId.toString(),
      items: [
        {
          inventoryItemId: inventoryItemId.toString(),
          uomId: uomId.toString(),
          quantityRequested: '50.0000',
        },
      ],
    });
    expect(updatedDraft.priority).toBe('HIGH');
    expect(Number(updatedDraft.items[0].quantityRequested.toString())).toBe(50);

    // 3. Submit Draft -> PENDING_APPROVAL
    const submitted = await transferRequestService.submitTransferRequest({
      transferId: draft.id.toString(),
      companyId: companyId.toString(),
      actorEmployeeId: requesterEmployeeId.toString(),
      notes: 'Ready for review',
    });
    expect(submitted.status).toBe('PENDING_APPROVAL');

    // 4. Enforce Separation of Duties (Requester cannot self-approve)
    await expect(
      transferApprovalService.approveTransfer({
        transferId: draft.id.toString(),
        companyId: companyId.toString(),
        approverEmployeeId: requesterEmployeeId.toString(),
        approvalLevel: 1,
      })
    ).rejects.toThrow(/Separation of Duties/i);

    // 5. Return for Correction -> DRAFT
    const returned = await transferApprovalService.returnForCorrection({
      transferId: draft.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approver1EmployeeId.toString(),
      correctionReason: 'Please adjust quantity to 60 units',
    });
    expect(returned.status).toBe('DRAFT');

    // 6. Re-submit -> PENDING_APPROVAL
    const resubmitted = await transferRequestService.submitTransferRequest({
      transferId: draft.id.toString(),
      companyId: companyId.toString(),
      actorEmployeeId: requesterEmployeeId.toString(),
    });
    expect(resubmitted.status).toBe('PENDING_APPROVAL');

    // 7. Approve by independent approver -> APPROVED
    const approvalResult = await transferApprovalService.approveTransfer({
      transferId: draft.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approver1EmployeeId.toString(),
      approvalLevel: 1,
      comments: 'Approved for dispatch',
    });

    expect(approvalResult.isFinalApproval).toBe(true);
    expect(approvalResult.transfer.status).toBe('APPROVED');
    expect(Number(approvalResult.transfer.items[0].quantityApproved.toString())).toBe(50);
    expect(approvalResult.reservation).toBeDefined();

    // 8. Verify status history timeline
    const fullTransfer = await transferRequestService.getTransferById(companyId, draft.id);
    expect(fullTransfer.statusHistory.length).toBeGreaterThanOrEqual(5);
  });

  it('rejects a transfer request with mandatory reason and creates zero stock reservations', async () => {
    const submitted = await transferRequestService.createTransferRequest({
      companyId: companyId.toString(),
      sourceWarehouseId: sourceWarehouseId.toString(),
      destinationWarehouseId: destWarehouseId.toString(),
      priority: 'LOW',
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

    expect(submitted.status).toBe('PENDING_APPROVAL');

    const rejected = await transferApprovalService.rejectTransfer({
      transferId: submitted.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approver1EmployeeId.toString(),
      rejectionReason: 'Seasonal demand freeze at source warehouse',
    });

    expect(rejected.status).toBe('REJECTED');

    const reservations = await prisma.stockReservation.findMany({
      where: {
        companyId,
        referenceType: 'TRANSFER_ORDER',
        referenceId: submitted.transferNumber,
      },
    });
    expect(reservations.length).toBe(0);
  });

  it('enforces multi-tier approval thresholds when a Level 2 ApprovalPolicy is active', async () => {
    // Create a Level 2 approval policy scoped to sourceWarehouseId for amounts >= 1000
    const policy = await prisma.approvalPolicy.create({
      data: {
        documentType: 'INVENTORY_TRANSFER',
        name: `High-Value Transfer Tier 2 ${suffix}`,
        warehouseId: sourceWarehouseId,
        minAmount: '1000.00',
        approvalLevel: 2,
        requiredPermissionKey: 'transfers.approval.approve',
        allowSelfApproval: false,
        isActive: true,
      },
    });

    try {
      // 60 units * 25.00 = 1500.00 >= 1000.00 -> requires 2 tiers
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
            quantityRequested: '60.0000',
          },
        ],
      });

      // Tier 1 approval by approver1
      const tier1 = await transferApprovalService.approveTransfer({
        transferId: trf.id.toString(),
        companyId: companyId.toString(),
        approverEmployeeId: approver1EmployeeId.toString(),
        approvalLevel: 1,
        comments: 'Tier 1 warehouse manager sign-off',
      });
      expect(tier1.isFinalApproval).toBe(false);
      expect(tier1.transfer.status).toBe('PENDING_APPROVAL');

      // Same approver1 cannot also approve Tier 2
      await expect(
        transferApprovalService.approveTransfer({
          transferId: trf.id.toString(),
          companyId: companyId.toString(),
          approverEmployeeId: approver1EmployeeId.toString(),
          approvalLevel: 2,
        })
      ).rejects.toThrow(/Separation of Duties/i);

      // Tier 2 approval by distinct approver2 -> finalizes approval and reserves stock
      const tier2 = await transferApprovalService.approveTransfer({
        transferId: trf.id.toString(),
        companyId: companyId.toString(),
        approverEmployeeId: approver2EmployeeId.toString(),
        approvalLevel: 2,
        comments: 'Tier 2 regional director sign-off',
      });
      expect(tier2.isFinalApproval).toBe(true);
      expect(tier2.transfer.status).toBe('APPROVED');
      expect(tier2.reservation).toBeDefined();
    } finally {
      await prisma.approvalPolicy.update({
        where: { id: policy.id },
        data: { isActive: false },
      });
    }
  });
});
