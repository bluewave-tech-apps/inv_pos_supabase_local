/**
 * Integration Tests: Dynamic Store Availability & Multi-Warehouse Routing
 * Feature: 007-stock-balance-engine (US2 / T016)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';
import { StoreAvailabilityService } from '@/modules/inventory/services/store-availability.service';

describe('US2: Real-Time Multi-Warehouse Stock Balance & Store Availability Aggregation', () => {
  let companyId: bigint;
  let storeId: string;
  let warehouseAId: bigint;
  let warehouseBId: bigint;
  let inventoryItemId: bigint;
  let storeWarehouseAId: string;

  const postingEngine = new StockPostingEngine();
  const availabilityService = new StoreAvailabilityService();
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({ where: { companyId: company.id } });
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: company.id, deletedAt: null },
    });

    // Create a retail Store
    const store = await prisma.store.create({
      data: {
        branch: { connect: { id: branch.id } },
        currency: { connect: { id: company.defaultCurrencyId } },
        storeCode: `STR-${suffix}`,
        name: `Test Retail Store ${suffix}`,
        isActive: true,
      },
    });
    storeId = store.id;

    // Create Warehouse A
    const whType = await prisma.warehouseType.findFirstOrThrow();
    const whStatus = await prisma.warehouseStatus.findFirstOrThrow();

    const whA = await prisma.warehouse.create({
      data: {
        branchId: branch.id,
        warehouseCode: `WHA-${suffix}`,
        name: `Warehouse Alpha ${suffix}`,
        warehouseTypeId: whType.id,
        warehouseStatusId: whStatus.id,
      },
    });
    warehouseAId = whA.id;

    // Create Warehouse B
    const whB = await prisma.warehouse.create({
      data: {
        branchId: branch.id,
        warehouseCode: `WHB-${suffix}`,
        name: `Warehouse Beta ${suffix}`,
        warehouseTypeId: whType.id,
        warehouseStatusId: whStatus.id,
      },
    });
    warehouseBId = whB.id;

    // Assign Warehouse A to Store (Priority 1)
    const swA = await prisma.storeWarehouse.create({
      data: {
        storeId: store.id,
        warehouseId: whA.id,
        canSell: true,
        canFulfill: true,
        priority: 1,
        approvalStatus: 'APPROVED',
        isActive: true,
      },
    });
    storeWarehouseAId = swA.id;

    // Assign Warehouse B to Store (Priority 2)
    await prisma.storeWarehouse.create({
      data: {
        storeId: store.id,
        warehouseId: whB.id,
        canSell: true,
        canFulfill: true,
        priority: 2,
        approvalStatus: 'APPROVED',
        isActive: true,
      },
    });

    // Create Product and Inventory Item
    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-AVAIL-${suffix}`,
        name: `Availability Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-AVAIL-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-AVAIL-${suffix}`,
        variantName: 'Standard Variant',
        sku: `VSKU-AVAIL-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-AVAIL-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Post 100 units into Warehouse A
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: whA.id.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-whA-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: whA.id.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '100.0000',
          direction: 'IN',
        },
      ],
    });

    // Post 50 units into Warehouse B
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: whB.id.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-whB-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: whB.id.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '50.0000',
          direction: 'IN',
        },
      ],
    });
  });

  it('T016: should dynamically aggregate available stock across active assigned warehouses (100 + 50 = 150)', async () => {
    const result = await availabilityService.getStoreAvailability({
      storeId,
      inventoryItemIds: [inventoryItemId.toString()],
      includeWarehouseBreakdown: true,
    });

    expect(result.storeId).toBe(storeId);
    expect(result.authorizedWarehousesCount).toBe(2);
    expect(result.items.length).toBe(1);

    const itemAvail = result.items[0];
    expect(itemAvail.inventoryItemId).toBe(inventoryItemId.toString());
    expect(Number(itemAvail.totalStoreAvailable)).toBe(150.0);
    expect(Number(itemAvail.totalStoreOnHand)).toBe(150.0);
    expect(Number(itemAvail.totalStoreReserved)).toBe(0.0);

    // Verify warehouse breakdown
    expect(itemAvail.warehouseBreakdown?.length).toBe(2);
    const whABreakdown = itemAvail.warehouseBreakdown?.find((w) => w.warehouseId === warehouseAId.toString());
    const whBBreakdown = itemAvail.warehouseBreakdown?.find((w) => w.warehouseId === warehouseBId.toString());

    expect(Number(whABreakdown?.quantityAvailable)).toBe(100.0);
    expect(Number(whBBreakdown?.quantityAvailable)).toBe(50.0);
  });

  it('T016: should route order allocations by warehouse priority (120 units -> 100 from WhA, 20 from WhB)', async () => {
    const plan = await availabilityService.calculateAllocationPlan({
      storeId,
      orderReference: `ORD-${Date.now()}`,
      items: [
        {
          inventoryItemId: inventoryItemId.toString(),
          quantity: '120.0000',
        },
      ],
      requireFullAllocation: true,
    });

    expect(plan.canFulfillCompletely).toBe(true);
    expect(plan.allocations.length).toBe(1);

    const alloc = plan.allocations[0];
    expect(alloc.isFullyAllocated).toBe(true);
    expect(Number(alloc.totalAllocatedQuantity)).toBe(120.0);
    expect(alloc.splits.length).toBe(2);

    // Priority 1 Warehouse A allocates 100
    expect(alloc.splits[0].warehouseId).toBe(warehouseAId.toString());
    expect(Number(alloc.splits[0].allocatedQuantity)).toBe(100.0);

    // Priority 2 Warehouse B allocates remaining 20
    expect(alloc.splits[1].warehouseId).toBe(warehouseBId.toString());
    expect(Number(alloc.splits[1].allocatedQuantity)).toBe(20.0);
  });

  it('T016: should immediately reflect assignment toggle (deactivating WhA leaves store with 50 units)', async () => {
    // Deactivate Warehouse A assignment
    await prisma.storeWarehouse.update({
      where: { id: storeWarehouseAId },
      data: { isActive: false },
    });

    const result = await availabilityService.getStoreAvailability({
      storeId,
      inventoryItemIds: [inventoryItemId.toString()],
      includeWarehouseBreakdown: true,
    });

    expect(result.authorizedWarehousesCount).toBe(1);
    const itemAvail = result.items[0];
    expect(Number(itemAvail.totalStoreAvailable)).toBe(50.0);

    // Reactivate for hygiene
    await prisma.storeWarehouse.update({
      where: { id: storeWarehouseAId },
      data: { isActive: true },
    });
  });
});
