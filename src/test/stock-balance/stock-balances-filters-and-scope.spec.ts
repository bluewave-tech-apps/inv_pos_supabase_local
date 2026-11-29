/**
 * Integration & Unit Tests: Multi-Warehouse RBAC Facility Scoping, Active Warehouse Filtering,
 * InventoryReorderPolicy Low-Stock Detection, Sorting, Dimensions & CSV Export
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockBalancesService } from '@/modules/stock-balance/services/stock-balances.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('StockBalancesService: Multi-Warehouse Scope, Reorder Policies & Filters', () => {
  const balancesService = new StockBalancesService();
  const postingEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchAId: bigint;
  let branchBId: bigint;
  let activeWhAId: bigint;
  let activeWhBId: bigint;
  let draftWhId: bigint;
  let locationAId: bigint;
  let categoryId: bigint;
  let itemId: bigint;
  let productId: bigint;
  let variantId: bigint;
  let superAdminEmpId: bigint | null = null;
  let branchScopedEmpId: bigint;
  let legacyEmpId: bigint;
  let createdWhDraft = false;
  let createdLocation = false;
  const createdTransactionIds: bigint[] = [];
  const createdPolicyIds: bigint[] = [];
  const createdEmployeeIds: bigint[] = [];
  const createdAssignmentIds: string[] = [];

  beforeAll(async () => {
    const company =
      (await prisma.company.findFirst({
        where: { code: 'COMPANY-ENTERPRISE', isActive: true },
      })) ??
      (await prisma.company.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      }));
    companyId = company.id;

    // Locate two branches with active warehouses
    const activeWarehouses = await prisma.warehouse.findMany({
      where: {
        branch: { companyId },
        deletedAt: null,
        warehouseStatus: { code: 'ACTIVE' },
      },
      include: { branch: true },
      orderBy: { id: 'asc' },
    });

    if (activeWarehouses.length < 2) {
      throw new Error('Test requires at least two ACTIVE warehouses in company');
    }

    const wh1 = activeWarehouses[0];
    const wh2 =
      activeWarehouses.find((w) => w.branchId !== wh1.branchId) ?? activeWarehouses[1];

    activeWhAId = wh1.id;
    branchAId = wh1.branchId;
    activeWhBId = wh2.id;
    branchBId = wh2.branchId;

    // Find or create a DRAFT warehouse to verify inactive warehouse filtering
    let draftWh = await prisma.warehouse.findFirst({
      where: {
        branch: { companyId },
        deletedAt: null,
        warehouseStatus: { code: 'DRAFT' },
      },
    });
    if (!draftWh) {
      const draftStatus = await prisma.warehouseStatus.findFirstOrThrow({
        where: { code: 'DRAFT' },
      });
      draftWh = await prisma.warehouse.create({
        data: {
          branchId: branchAId,
          warehouseTypeId: wh1.warehouseTypeId,
          warehouseStatusId: draftStatus.id,
          warehouseCode: `WH-DRF-${suffix}`,
          name: `Draft Warehouse ${suffix}`,
        },
      });
      createdWhDraft = true;
    }
    draftWhId = draftWh.id;

    // Find or create a bin location in activeWhAId
    let loc = await prisma.warehouseLocation.findFirst({
      where: { warehouseId: activeWhAId, isActive: true },
    });
    if (!loc) {
      const locType = await prisma.locationType.findFirstOrThrow({ where: { isActive: true } });
      loc = await prisma.warehouseLocation.create({
        data: {
          warehouse: { connect: { id: activeWhAId } },
          locationType: { connect: { id: locType.id } },
          locationCode: `BIN-TST-${suffix}`,
          name: `Test Bin ${suffix}`,
          isActive: true,
        },
      });
      createdLocation = true;
    }
    locationAId = loc.id;

    // Create isolated product / variant / inventoryItem
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId, isActive: true, deletedAt: null },
    });
    categoryId = cat.id;

    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-FLT-${suffix}`,
        name: `Filter Test Item ${suffix}`,
        categoryId,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-FLT-${suffix}`,
      },
    });
    productId = product.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VAR-FLT-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-FLT-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });
    variantId = variant.id;

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-FLT-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    itemId = item.id;

    // Post opening stock:
    // - activeWhAId (with locationAId): 15 units (will be LOW_STOCK under warehouse policy ROP=20)
    // - activeWhBId: 100 units (healthy under default policy ROP=10)
    // - draftWhId: 50 units (hidden unless includeInactiveWarehouses = true)
    const txA = await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: activeWhAId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-flt-a-${suffix}`,
      lines: [
        {
          inventoryItemId: itemId.toString(),
          warehouseId: activeWhAId.toString(),
          locationId: locationAId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '15.0000',
          direction: 'IN',
        },
      ],
    });
    createdTransactionIds.push(BigInt(txA.transactionId));

    const txB = await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: activeWhBId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-flt-b-${suffix}`,
      lines: [
        {
          inventoryItemId: itemId.toString(),
          warehouseId: activeWhBId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '100.0000',
          direction: 'IN',
        },
      ],
    });
    createdTransactionIds.push(BigInt(txB.transactionId));

    const txDraft = await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: draftWhId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-flt-drf-${suffix}`,
      lines: [
        {
          inventoryItemId: itemId.toString(),
          warehouseId: draftWhId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '50.0000',
          direction: 'IN',
        },
      ],
    });
    createdTransactionIds.push(BigInt(txDraft.transactionId));

    // Create item-level default reorder policy (ROP = 10) and warehouse A override (ROP = 20)
    const defaultPolicy = await prisma.inventoryReorderPolicy.create({
      data: {
        companyId,
        inventoryItemId: itemId,
        warehouseId: null,
        minStock: 5,
        safetyStock: 2,
        reorderPoint: 10,
        maxStock: 200,
        isActive: true,
      },
    });
    createdPolicyIds.push(defaultPolicy.id);

    const whAPolicy = await prisma.inventoryReorderPolicy.create({
      data: {
        companyId,
        inventoryItemId: itemId,
        warehouseId: activeWhAId,
        minStock: 10,
        safetyStock: 5,
        reorderPoint: 20,
        maxStock: 150,
        isActive: true,
      },
    });
    createdPolicyIds.push(whAPolicy.id);

    // Find super admin employee if present
    const superAdminAssignment = await prisma.employeeRoleAssignment.findFirst({
      where: {
        status: 'ACTIVE',
        role: { key: 'super_admin' },
      },
      select: { employeeId: true },
    });
    superAdminEmpId = superAdminAssignment?.employeeId ?? null;

    // Create a BRANCH-scoped RBAC employee restricted to branchBId (while primaryBranch is branchAId!)
    const invManagerRole = await prisma.role.findFirst({
      where: { key: 'inventory_manager' },
    });
    const scopedEmp = await prisma.employee.create({
      data: {
        primaryBranchId: branchAId,
        employeeNumber: `NUM-RBAC-${suffix}`,
        firstName: 'Scoped',
        lastName: 'Manager',
        email: `scoped-mgr-${suffix}@example.com`,
      },
    });
    branchScopedEmpId = scopedEmp.id;
    createdEmployeeIds.push(scopedEmp.id);

    if (invManagerRole) {
      const assignment = await prisma.employeeRoleAssignment.create({
        data: {
          employeeId: scopedEmp.id,
          roleId: invManagerRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: {
            create: [{ scopeType: 'BRANCH', branchId: branchBId }],
          },
        },
      });
      createdAssignmentIds.push(assignment.id);
    }

    // Create a legacy employee with zero RBAC assignments assigned to branchAId
    const legacyEmp = await prisma.employee.create({
      data: {
        primaryBranchId: branchAId,
        employeeNumber: `NUM-LEG-${suffix}`,
        firstName: 'Legacy',
        lastName: 'Operator',
        email: `legacy-op-${suffix}@example.com`,
      },
    });
    legacyEmpId = legacyEmp.id;
    createdEmployeeIds.push(legacyEmp.id);
  });

  afterAll(async () => {
    // Clean up test records in dependency order (preserving immutable ledger & policy history tables)
    try {
      if (itemId !== undefined) {
        await prisma.stockBalance.deleteMany({
          where: { inventoryItemId: itemId },
        });
        await prisma.inventoryItem.updateMany({
          where: { id: itemId },
          data: { isArchived: true, status: 'INACTIVE' },
        });
      }
      if (createdPolicyIds.length > 0) {
        await prisma.inventoryReorderPolicy.updateMany({
          where: { id: { in: createdPolicyIds } },
          data: { isActive: false },
        });
      }
      if (createdAssignmentIds.length > 0) {
        await prisma.assignmentScope.deleteMany({
          where: { assignmentId: { in: createdAssignmentIds } },
        });
        await prisma.employeeRoleAssignment.deleteMany({
          where: { id: { in: createdAssignmentIds } },
        });
      }
      if (createdEmployeeIds.length > 0) {
        await prisma.employee.deleteMany({
          where: { id: { in: createdEmployeeIds } },
        });
      }
      if (variantId !== undefined) {
        await prisma.productVariant.updateMany({
          where: { id: variantId },
          data: { isActive: false },
        });
      }
      if (productId !== undefined) {
        await prisma.product.updateMany({
          where: { id: productId },
          data: { status: 'INACTIVE' },
        });
      }
      if (createdLocation && locationAId !== undefined) {
        await prisma.warehouseLocation.deleteMany({ where: { id: locationAId } });
      }
      if (createdWhDraft && draftWhId !== undefined) {
        await prisma.warehouse.deleteMany({ where: { id: draftWhId } });
      }
    } catch (err) {
      console.warn('Cleanup warning in stock-balances-filters-and-scope.spec.ts:', err);
    }
  });

  it('loads stock from ALL active warehouses across branches for Super Admin (even when primaryBranchId is set)', async () => {
    const scope = await balancesService.resolveEmployeeFacilityScope(companyId, superAdminEmpId);
    expect(scope.isAllFacilities).toBe(true);

    const res = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-FLT-${suffix}`,
      },
      superAdminEmpId?.toString()
    );

    const warehouseIds = res.data.map((r) => r.warehouseId);
    expect(warehouseIds).toContain(activeWhAId.toString());
    expect(warehouseIds).toContain(activeWhBId.toString());
    // Draft warehouse is excluded by default
    expect(warehouseIds).not.toContain(draftWhId.toString());
    expect(res.pagination.totalRecords).toBe(2);
    expect(Number(res.kpi.totalQuantityOnHand)).toBe(115);
  });

  it('respects RBAC BRANCH scope over primaryBranchId when employee has active role assignments', async () => {
    if (branchAId === branchBId || createdAssignmentIds.length === 0) return;

    const scope = await balancesService.resolveEmployeeFacilityScope(companyId, branchScopedEmpId);
    expect(scope.isAllFacilities).toBe(false);
    expect(scope.allowedWarehouseIds).toContain(activeWhBId);
    expect(scope.allowedWarehouseIds).not.toContain(activeWhAId);

    const res = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-FLT-${suffix}`,
      },
      branchScopedEmpId.toString()
    );

    expect(res.data.length).toBe(1);
    expect(res.data[0].warehouseId).toBe(activeWhBId.toString());
  });

  it('preserves primaryBranch fallback for legacy employees without RBAC assignments', async () => {
    const scope = await balancesService.resolveEmployeeFacilityScope(companyId, legacyEmpId);
    expect(scope.isAllFacilities).toBe(false);
    expect(scope.allowedWarehouseIds).toContain(activeWhAId);
    if (branchAId !== branchBId) {
      expect(scope.allowedWarehouseIds).not.toContain(activeWhBId);
    }
  });

  it('includes DRAFT/inactive warehouses only when includeInactiveWarehouses is true', async () => {
    const res = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-FLT-${suffix}`,
        includeInactiveWarehouses: true,
      },
      superAdminEmpId?.toString()
    );

    const warehouseIds = res.data.map((r) => r.warehouseId);
    expect(warehouseIds).toContain(activeWhAId.toString());
    expect(warehouseIds).toContain(activeWhBId.toString());
    expect(warehouseIds).toContain(draftWhId.toString());
    expect(res.pagination.totalRecords).toBe(3);
  });

  it('evaluates Low Stock against warehouse-specific vs item-default InventoryReorderPolicy', async () => {
    const allRes = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-FLT-${suffix}`,
      },
      superAdminEmpId?.toString()
    );

    // Warehouse A has qty 15 <= ROP 20 (low stock), Warehouse B has qty 100 > ROP 10 (healthy)
    expect(allRes.kpi.lowStockCount).toBe(1);
    const rowA = allRes.data.find((d) => d.warehouseId === activeWhAId.toString());
    const rowB = allRes.data.find((d) => d.warehouseId === activeWhBId.toString());
    expect(rowA?.isLowStock).toBe(true);
    expect(Number(rowA?.reorderPoint)).toBe(20);
    expect(rowB?.isLowStock).toBe(false);
    expect(Number(rowB?.reorderPoint)).toBe(10);

    // Filter strictly to LOW_STOCK
    const lowRes = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-FLT-${suffix}`,
        stockLevel: 'LOW_STOCK',
      },
      superAdminEmpId?.toString()
    );

    expect(lowRes.data.length).toBe(1);
    expect(lowRes.data[0].warehouseId).toBe(activeWhAId.toString());
    expect(lowRes.kpi.lowStockCount).toBe(1);

    // Backward-compatible lowStockOnly boolean
    const lowBoolRes = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-FLT-${suffix}`,
        lowStockOnly: true,
      },
      superAdminEmpId?.toString()
    );
    expect(lowBoolRes.data.length).toBe(1);
  });

  it('filters by branchId, categoryId, locationId, and sorts by available asc/desc', async () => {
    const locRes = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        branchId: branchAId.toString(),
        categoryId: categoryId.toString(),
        locationId: locationAId.toString(),
        search: `INV-FLT-${suffix}`,
      },
      superAdminEmpId?.toString()
    );
    expect(locRes.data.length).toBe(1);
    expect(locRes.data[0].locationId).toBe(locationAId.toString());

    const sortAsc = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-FLT-${suffix}`,
        sortBy: 'available',
        sortOrder: 'asc',
      },
      superAdminEmpId?.toString()
    );
    expect(Number(sortAsc.data[0].quantityAvailable)).toBe(15);
    expect(Number(sortAsc.data[1].quantityAvailable)).toBe(100);

    const sortDesc = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-FLT-${suffix}`,
        sortBy: 'available',
        sortOrder: 'desc',
      },
      superAdminEmpId?.toString()
    );
    expect(Number(sortDesc.data[0].quantityAvailable)).toBe(100);
    expect(Number(sortDesc.data[1].quantityAvailable)).toBe(15);
  });

  it('hydrates bin locations and reorder policy in getStockBalanceDimensions', async () => {
    const dims = await balancesService.getStockBalanceDimensions(
      companyId.toString(),
      itemId.toString(),
      activeWhAId.toString(),
      superAdminEmpId?.toString()
    );

    expect(dims.locations.length).toBe(1);
    expect(dims.locations[0].locationId).toBe(locationAId.toString());
    expect(Number(dims.locations[0].quantityOnHand)).toBe(15);
    expect(dims.reorderPolicy).not.toBeNull();
    expect(Number(dims.reorderPolicy?.reorderPoint)).toBe(20);
  });

  it('exports more than 200 rows in exportStockBalancesCsv without 200-row truncation', async () => {
    const fakeRows = Array.from({ length: 250 }, (_, i) => ({
      id: BigInt(i + 1),
      companyId: 1n,
      inventoryItemId: BigInt(i + 1),
      warehouseId: 10n,
      locationId: null,
      batchId: null,
      stockStatus: 'AVAILABLE',
      quantityOnHand: '10.0000',
      quantityReserved: '0.0000',
      updatedAt: new Date('2026-11-29T00:00:00Z'),
      inventoryItem: {
        inventoryCode: `INV-CSV-${i}`,
        stockUom: { code: 'PCS' },
        productVariant: {
          sku: `SKU-CSV-${i}`,
          variantName: 'Default Variant',
          product: { name: `Item ${i}`, category: { name: 'General' } },
        },
      },
      warehouse: {
        name: 'Main Warehouse',
        warehouseCode: 'WH-MAIN',
        branch: { id: 1n, name: 'HQ' },
        warehouseStatus: { code: 'ACTIVE' },
      },
      location: null,
      batch: null,
    }));

    const findManySpy = vi
      .spyOn(prisma.stockBalance, 'findMany')
      .mockResolvedValueOnce(fakeRows as any)
      .mockResolvedValueOnce([] as any);
    const countSpy = vi.spyOn(prisma.stockBalance, 'count').mockResolvedValueOnce(250);
    const policySpy = vi
      .spyOn(prisma.inventoryReorderPolicy, 'findMany')
      .mockResolvedValueOnce([] as any)
      .mockResolvedValueOnce([] as any);

    try {
      const csv = await balancesService.exportStockBalancesCsv({ companyId: '1' });
      const lines = csv.split('\n');
      expect(lines.length).toBe(251); // 1 header + 250 rows
      expect(lines[0]).toContain('Stock Health');
    } finally {
      findManySpy.mockRestore();
      countSpy.mockRestore();
      policySpy.mockRestore();
    }
  });
});
