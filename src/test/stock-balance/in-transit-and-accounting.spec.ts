/**
 * Integration Tests: ERP IN_TRANSIT Stock Accounting, Ghost Row Exclusion,
 * and Unified In-Transit Shipments Workbench Service
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockBalancesService } from '@/modules/stock-balance/services/stock-balances.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { InTransitService } from '@/modules/stock-balance/services/in-transit.service';

describe('In-Transit Stock Accounting & InTransitService', () => {
  const balancesService = new StockBalancesService();
  const postingEngine = new StockPostingEngine();
  const inTransitService = new InTransitService();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let whAId: bigint;
  let whBId: bigint;
  let itemId: bigint;
  let productId: bigint;
  let variantId: bigint;
  let policyId: bigint;
  let superAdminEmpId: bigint | null = null;
  let dispatchTxId: string;
  let dispatchTxNumber: string;
  const createdTxIds: bigint[] = [];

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

    const warehouses = await prisma.warehouse.findMany({
      where: {
        branch: { companyId },
        deletedAt: null,
        warehouseStatus: { code: 'ACTIVE' },
        warehouseCode: { not: 'WH-TRANSIT-VIRTUAL' },
      },
      orderBy: { id: 'asc' },
      take: 2,
    });
    if (warehouses.length < 2) {
      throw new Error('Test requires at least two ACTIVE warehouses');
    }
    whAId = warehouses[0].id;
    whBId = warehouses[1].id;

    const superAdminAssignment = await prisma.employeeRoleAssignment.findFirst({
      where: {
        status: 'ACTIVE',
        role: { key: 'super_admin' },
      },
      select: { employeeId: true },
    });
    superAdminEmpId = superAdminAssignment?.employeeId ?? null;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId, isActive: true, deletedAt: null },
    });

    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-ITR-${suffix}`,
        name: `InTransit Test Coffee ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-ITR-${suffix}`,
      },
    });
    productId = product.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VAR-ITR-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-ITR-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });
    variantId = variant.id;

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-ITR-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    itemId = item.id;

    // Set a reorder point of 150 so we verify IN_TRANSIT (100 units) does NOT trigger Low Stock
    const policy = await prisma.inventoryReorderPolicy.create({
      data: {
        companyId,
        inventoryItemId: itemId,
        warehouseId: null,
        minStock: 50,
        safetyStock: 25,
        reorderPoint: 150,
        maxStock: 500,
        planningMethod: 'MIN_MAX',
        isActive: true,
      },
    });
    policyId = policy.id;

    const openTx = await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: whAId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-itr-open-${suffix}`,
      lines: [
        {
          inventoryItemId: itemId.toString(),
          warehouseId: whAId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '200.0000',
          direction: 'IN',
        },
      ],
    });
    createdTxIds.push(BigInt(openTx.transactionId));
  });

  afterAll(async () => {
    // Clean up mutable test records while preserving immutable ledger & transaction audit tables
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
      if (policyId !== undefined) {
        await prisma.inventoryReorderPolicy.updateMany({
          where: { id: policyId },
          data: { isActive: false },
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
          data: { status: 'ARCHIVED', deletedAt: new Date() },
        });
      }
    } catch {
      // ignore cleanup errors
    }
  });

  it('1. Dispatch stages 100 units into IN_TRANSIT, excluded from Physical On Hand & Sellable Available, and visible in InTransitService', async () => {
    const dispatchRes = await postingEngine.postTransferDispatch({
      companyId: companyId.toString(),
      originWarehouseId: whAId.toString(),
      destinationWarehouseId: whBId.toString(),
      notes: `ITR test dispatch ${suffix}`,
      idempotencyKey: `idemp-itr-disp-${suffix}`,
      lines: [
        {
          inventoryItemId: itemId.toString(),
          quantity: '100.0000',
        },
      ],
    });
    dispatchTxId = dispatchRes.transactionId;
    dispatchTxNumber = dispatchRes.transactionNumber;
    createdTxIds.push(BigInt(dispatchTxId));

    const balances = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-ITR-${suffix}`,
      },
      superAdminEmpId?.toString()
    );

    const whAAvail = balances.data.find(
      (b) => b.warehouseId === whAId.toString() && b.stockStatus === 'AVAILABLE'
    );
    const whBInTransit = balances.data.find(
      (b) => b.warehouseId === whBId.toString() && b.stockStatus === 'IN_TRANSIT'
    );

    expect(whAAvail).toBeDefined();
    expect(Number(whAAvail!.quantityOnHand)).toBe(100);
    expect(Number(whAAvail!.quantityAvailable)).toBe(100);

    expect(whBInTransit).toBeDefined();
    expect(Number(whBInTransit!.quantityOnHand)).toBe(100);
    // Non-sellable IN_TRANSIT must report 0 sellable available and no reorder alerts
    expect(whBInTransit!.quantityAvailable).toBe('0.0000');
    expect(whBInTransit!.isLowStock).toBe(false);
    expect(whBInTransit!.isOutOfStock).toBe(false);

    // KPI: Physical On Hand = 100 (WH-A only), Sellable Available = 100, In Transit = 100
    expect(Number(balances.kpi.totalQuantityOnHand)).toBe(100);
    expect(Number(balances.kpi.totalQuantityAvailable)).toBe(100);
    expect(Number(balances.kpi.inTransitQuantity)).toBe(100);

    const inTransitList = await inTransitService.listInTransitShipments(
      {
        companyId: companyId.toString(),
        statusView: 'ACTIVE',
        search: dispatchTxNumber,
      },
      superAdminEmpId?.toString()
    );

    expect(inTransitList.data.length).toBe(1);
    const shipment = inTransitList.data[0];
    expect(shipment.documentNumber).toBe(dispatchTxNumber);
    expect(shipment.status).toBe('PENDING');
    expect(Number(shipment.totalDispatchedQty)).toBe(100);
    expect(Number(shipment.totalRemainingInTransitQty)).toBe(100);
    expect(shipment.canReceive).toBe(true);
    expect(shipment.canRecallToSource).toBe(true);
  });

  it('2. Partial receipt (60 intact, 5 damaged) updates InTransitService to PARTIALLY_RECEIVED and keeps DAMAGED out of Sellable Available', async () => {
    const receiptRes = await postingEngine.postTransferReceipt({
      companyId: companyId.toString(),
      dispatchTransactionId: dispatchTxId,
      destinationWarehouseId: whBId.toString(),
      idempotencyKey: `idemp-itr-rcp1-${suffix}`,
      lines: [
        {
          inventoryItemId: itemId.toString(),
          quantityReceivedIntact: '60.0000',
          quantityDamaged: '5.0000',
          quantityShortage: '0.0000',
          damageNotes: 'Damaged outer carton during transit',
        },
      ],
    });
    createdTxIds.push(BigInt(receiptRes.transactionId));

    const balances = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-ITR-${suffix}`,
      },
      superAdminEmpId?.toString()
    );

    const whBDamaged = balances.data.find(
      (b) => b.warehouseId === whBId.toString() && b.stockStatus === 'DAMAGED'
    );
    expect(whBDamaged).toBeDefined();
    expect(Number(whBDamaged!.quantityOnHand)).toBe(5);
    expect(whBDamaged!.quantityAvailable).toBe('0.0000');

    // Physical On Hand = 100 (WH-A) + 60 (WH-B AVAIL) + 5 (WH-B DAMAGED) = 165
    // Sellable Available = 100 (WH-A) + 60 (WH-B AVAIL) = 160
    // In Transit = 35
    expect(Number(balances.kpi.totalQuantityOnHand)).toBe(165);
    expect(Number(balances.kpi.totalQuantityAvailable)).toBe(160);
    expect(Number(balances.kpi.inTransitQuantity)).toBe(35);
    expect(Number(balances.kpi.damagedQuantity)).toBe(5);

    const partialList = await inTransitService.listInTransitShipments(
      {
        companyId: companyId.toString(),
        statusView: 'PARTIAL',
        search: dispatchTxNumber,
      },
      superAdminEmpId?.toString()
    );

    expect(partialList.data.length).toBe(1);
    expect(partialList.data[0].status).toBe('PARTIALLY_RECEIVED');
    expect(Number(partialList.data[0].totalRemainingInTransitQty)).toBe(35);
  });

  it('3. Final receipt of remaining 35 units hides the 0-qty IN_TRANSIT ghost row and moves dispatch to SETTLED', async () => {
    const finalReceiptRes = await postingEngine.postTransferReceipt({
      companyId: companyId.toString(),
      dispatchTransactionId: dispatchTxId,
      destinationWarehouseId: whBId.toString(),
      idempotencyKey: `idemp-itr-rcp2-${suffix}`,
      lines: [
        {
          inventoryItemId: itemId.toString(),
          quantityReceivedIntact: '35.0000',
          quantityDamaged: '0.0000',
          quantityShortage: '0.0000',
        },
      ],
    });
    createdTxIds.push(BigInt(finalReceiptRes.transactionId));

    // Even when filtering explicitly by stockStatus = 'IN_TRANSIT', 0-qty settled rows must not appear
    const inTransitBalances = await balancesService.getStockBalances(
      {
        companyId: companyId.toString(),
        search: `INV-ITR-${suffix}`,
        stockStatus: 'IN_TRANSIT',
      },
      superAdminEmpId?.toString()
    );
    expect(inTransitBalances.data.length).toBe(0);
    expect(Number(inTransitBalances.kpi.inTransitQuantity)).toBe(0);

    const activeList = await inTransitService.listInTransitShipments(
      {
        companyId: companyId.toString(),
        statusView: 'ACTIVE',
        search: dispatchTxNumber,
      },
      superAdminEmpId?.toString()
    );
    expect(activeList.data.length).toBe(0);

    const settledList = await inTransitService.listInTransitShipments(
      {
        companyId: companyId.toString(),
        statusView: 'SETTLED',
        search: dispatchTxNumber,
      },
      superAdminEmpId?.toString()
    );
    expect(settledList.data.length).toBe(1);
    expect(settledList.data[0].status).toBe('FULLY_RECEIVED');
    expect(Number(settledList.data[0].totalRemainingInTransitQty)).toBe(0);
    expect(settledList.data[0].canReceive).toBe(false);
  });
});
