/**
 * Integration Tests: Role-Based Access Control, Facility Scoping & Zero-Trust RLS
 * Feature: 007-stock-balance-engine (US10 / T065, T066, T068)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockBalancesService } from '@/modules/inventory/services/stock-balances.service';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';

describe('US10: Role-Based Access Control, Facility Scoping & Zero-Trust RLS', () => {
  let companyId: bigint;
  let branchAId: bigint;
  let branchBId: bigint;
  let warehouseAId: bigint;
  let warehouseBId: bigint;
  let employeeAId: bigint;
  let balancesService: StockBalancesService;
  let postingEngine: StockPostingEngine;

  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    balancesService = new StockBalancesService();
    postingEngine = new StockPostingEngine();

    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    // Find or create two branches
    const branches = await prisma.branch.findMany({
      where: { companyId },
      take: 2,
    });

    if (branches.length < 2) {
      throw new Error('At least two branches required for facility scoping test');
    }

    branchAId = branches[0].id;
    branchBId = branches[1].id;

    // Get warehouses in each branch
    const whA = await prisma.warehouse.findFirstOrThrow({
      where: { branchId: branchAId },
    });
    warehouseAId = whA.id;

    let whB = await prisma.warehouse.findFirst({
      where: { branchId: branchBId },
    });
    if (!whB) {
      whB = await prisma.warehouse.create({
        data: {
          branchId: branchBId,
          warehouseTypeId: whA.warehouseTypeId,
          warehouseStatusId: whA.warehouseStatusId,
          warehouseCode: `WH-SEC-B-${suffix}`,
          name: `Warehouse B ${suffix}`,
        },
      });
    }
    warehouseBId = whB.id;

    // Create Employee assigned strictly to Branch A
    const emp = await prisma.employee.create({
      data: {
        primaryBranch: { connect: { id: branchAId } },
        employeeNumber: `NUM-SEC-${suffix}`,
        firstName: 'BranchA',
        lastName: 'Operator',
        email: `operator-${suffix}@example.com`,
      },
    });
    employeeAId = emp.id;
  });

  it('T065: should resolve facility scope restricting employee to warehouses in their branch', async () => {
    const scope = await balancesService.resolveEmployeeFacilityScope(companyId, employeeAId);

    expect(scope.isAllFacilities).toBe(false);
    expect(scope.allowedWarehouseIds).toContain(warehouseAId);
    expect(scope.allowedWarehouseIds).not.toContain(warehouseBId);
  });

  it('T065: should return empty results when employee attempts to query an unauthorized warehouse', async () => {
    const res = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseBId.toString(), // Unauthorized warehouse in Branch B
      },
      employeeAId.toString()
    );

    expect(res.data.length).toBe(0);
    expect(res.pagination.totalRecords).toBe(0);
  });

  it('T068: should record SecurityAuditLog entry whenever an override or sensitive transaction is posted', async () => {
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId, deletedAt: null },
    });

    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-SEC-${suffix}`,
        name: `Security Audit Test ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-SEC-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VAR-SEC-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-SEC-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-SEC-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });

    // Post an opening stock
    await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseAId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-sec-open-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: warehouseAId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '50.0000',
          direction: 'IN',
        },
      ],
    });

    // Post with allowNegativeOverride = true
    const overrideResult = await postingEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseAId.toString(),
        transactionType: 'STOCK_ADJUSTMENT',
        allowNegativeOverride: true,
        negativeOverrideReason: 'Critical operational emergency override authorized by plant manager',
        idempotencyKey: `idemp-sec-override-${suffix}`,
        lines: [
          {
            inventoryItemId: item.id.toString(),
            warehouseId: warehouseAId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '60.0000',
            direction: 'OUT',
          },
        ],
      },
      employeeAId.toString()
    );

    expect(overrideResult.success).toBe(true);

    // Verify security audit log record was created
    const auditLog = await prisma.securityAuditLog.findFirstOrThrow({
      where: {
        eventType: 'INVENTORY_NEGATIVE_OVERRIDE',
        targetEntityId: overrideResult.transactionId,
      },
    });

    expect(auditLog.targetEntityType).toBe('INVENTORY_TRANSACTION');
    expect(auditLog.reason).toContain('Critical operational emergency override');
    expect(auditLog.actorEmployeeId).toBe(employeeAId);
  });
});
