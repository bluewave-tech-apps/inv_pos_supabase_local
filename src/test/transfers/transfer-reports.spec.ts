/**
 * Vitest Integration Suite: US10 - Comprehensive Movement Auditing, In-Transit Aging & Reporting
 * Feature: 011-inventory-transfers (T068)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferDispatchService } from '@/modules/transfers/services/transfer-dispatch.service';
import { transferReportingService } from '@/modules/transfers/services/transfer-reporting.service';

describe('US10: Comprehensive Movement Auditing, In-Transit Aging & Reporting', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = `${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

  let companyId: bigint;
  let branchId: bigint;
  let sourceWarehouseId: bigint;
  let destWarehouseId: bigint;
  let requesterEmployeeId: bigint;
  let approverEmployeeId: bigint;
  let dispatcherEmployeeId: bigint;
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
        warehouseCode: `WH-US10-SRC-${suffix}`,
        name: `US10 Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US10-DST-${suffix}`,
        name: `US10 Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-US10-${roleTag}-${suffix}`,
          firstName: `US10-${roleTag}`,
          lastName: 'Tester',
          email: `us10-${roleTag.toLowerCase()}-${suffix}@example.com`,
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
        productCode: `PRD-US10-${suffix}`,
        name: `US10 Reporting Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US10-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US10-${suffix}`,
        variantName: 'Standard',
        sku: `VSKU-US10-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US10-${suffix}`,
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
        referenceType: 'SEED_US10',
        referenceId: `SEED-US10-${suffix}`,
        idempotencyKey: `SEED-US10-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '50.0000',
            direction: 'IN',
            unitCost: '120.0000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('detects SLA overdue in-transit shipments, computes dashboard KPIs, and masks unitCost/valuation when canViewCost is false', async () => {
    // 1. Create, approve, and dispatch 10 units @ 120.0000 unitCost (= 1200.0000 valuation)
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
          quantityRequested: '10.0000',
        },
      ],
    });

    await transferApprovalService.approveTransfer({
      transferId: trf.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approverEmployeeId.toString(),
      approvalLevel: 1,
    });

    const dsp = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchedByEmployeeId: dispatcherEmployeeId.toString(),
      idempotencyKey: `DSP-US10-${suffix}`,
      lines: [
        {
          transferItemId: trf.items[0].id.toString(),
          quantityDispatched: '10.0000',
        },
      ],
    });

    // Backdate dispatch by 72 hours (exceeding default 48h SLA)
    await prisma.inventoryTransferDispatch.update({
      where: { id: dsp.dispatch.id },
      data: {
        dispatchedAt: new Date(Date.now() - 72 * 60 * 60 * 1000),
      },
    });

    // 2. Query In-Transit Aging Report with canViewCost = true
    const agingWithCost = await transferReportingService.getInTransitAgingReport({
      companyId,
      sourceWarehouseId,
      canViewCost: true,
    });

    expect(agingWithCost.length).toBe(1);
    expect(agingWithCost[0].isOverdue).toBe(true);
    expect(agingWithCost[0].agingHours).toBeGreaterThan(48);
    expect(Number(agingWithCost[0].outstandingQuantityInTransit)).toBe(10);
    expect(Number(agingWithCost[0].inTransitValuation)).toBe(1200);

    // 3. Query In-Transit Aging Report with canViewCost = false -> valuation masked as null
    const agingRedacted = await transferReportingService.getInTransitAgingReport({
      companyId,
      sourceWarehouseId,
      canViewCost: false,
    });
    expect(agingRedacted[0].inTransitValuation).toBeNull();

    // 4. Query Movement Report with canViewCost = false -> unitCost & totalValuation masked as null
    const movementRedacted = await transferReportingService.getTransferMovementReport({
      companyId,
      sourceWarehouseId,
      canViewCost: false,
    });
    expect(movementRedacted.length).toBe(1);
    expect(movementRedacted[0].items[0].unitCost).toBeNull();
    expect(movementRedacted[0].items[0].totalValuation).toBeNull();

    // 5. Query Dashboard KPIs
    const kpis = await transferReportingService.getDashboardKpis({
      companyId,
      canViewCost: true,
    });
    expect(kpis.overdueInTransitCount).toBeGreaterThanOrEqual(1);
    expect(kpis.totalActiveInTransitValuation).not.toBeNull();
  });
});

