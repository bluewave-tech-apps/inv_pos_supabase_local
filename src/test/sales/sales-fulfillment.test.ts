/**
 * Vitest Integration Tests: US3 - Multi-Warehouse Split Fulfillment, Picking, Packing & Goods Issue
 * Feature: 016-sales-management (T033)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesFulfillmentService } from '@/modules/sales/services/sales-fulfillment.service';
import { salesGoodsIssueService } from '@/modules/sales/services/sales-goods-issue.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US3: Multi-Warehouse Split Fulfillment, Picking, Packing & Goods Issue', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseAId: bigint;
  let warehouseBId: bigint;
  let employeeId: bigint;
  let itemId: bigint;
  let orderId: string;
  let lineAId: string;
  let lineBId: string;
  let fulfillment1Id: string;
  let fulfillment1LineId: string;
  let fulfillment2Id: string;
  let fulfillment2LineId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseAId = branch.warehouses[0].id;

    if (branch.warehouses.length > 1) {
      warehouseBId = branch.warehouses[1].id;
    } else {
      const whType = await prisma.warehouseType.findFirstOrThrow();
      const whStatus = await prisma.warehouseStatus.findFirstOrThrow();
      const wb = await prisma.warehouse.create({
        data: {
          branchId,
          warehouseTypeId: whType.id,
          warehouseStatusId: whStatus.id,
          warehouseCode: `WHB-016-${suffix}`,
          name: `Warehouse B ${suffix}`,
          isCentral: true,
        },
      });
      warehouseBId = wb.id;
    }

    const emp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    });
    employeeId = emp.id;

    // Ensure super_admin or full sales fulfillment permissions via super_admin role for test employee if needed
    const role = await prisma.role.findFirst({ where: { key: 'super_admin' } });
    if (role) {
      const hasRole = await prisma.employeeRoleAssignment.findFirst({
        where: { employeeId, roleId: role.id, status: 'ACTIVE' },
      });
      if (!hasRole) {
        await prisma.employeeRoleAssignment.create({
          data: { employeeId, roleId: role.id, scopeType: 'COMPANY', status: 'ACTIVE' },
        });
      }
    }

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-FUL16-${suffix}`,
        name: `Split Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-FUL16-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-FUL16-${suffix}`,
        variantName: 'Bulk',
        sku: `VSKU-FUL16-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-FUL16-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    itemId = invItem.id;

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseAId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED',
        referenceId: `FUL-A-${suffix}`,
        idempotencyKey: `FUL-A-SEED-${suffix}`,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseAId.toString(),
            quantity: '60.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '10.0000',
          },
        ],
      },
      employeeId.toString()
    );

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseBId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED',
        referenceId: `FUL-B-${suffix}`,
        idempotencyKey: `FUL-B-SEED-${suffix}`,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseBId.toString(),
            quantity: '40.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '10.0000',
          },
        ],
      },
      employeeId.toString()
    );

    const customer = await customerService.createCustomer({
      companyId: companyId.toString(),
      code: `CUST-FUL16-${suffix}`,
      name: `Split Buyer ${suffix}`,
      creditLimit: '50000.0000',
      paymentTermsDays: 30,
    });

    const created = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        customerId: customer.id,
        branchId: branchId.toString(),
        channel: 'B2B_WHOLESALE',
        applyPromotions: false,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseAId.toString(),
            orderedQuantity: '30.0000',
            unitPrice: '100.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseBId.toString(),
            orderedQuantity: '20.0000',
            unitPrice: '100.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      employeeId.toString()
    );
    orderId = created.id;
    lineAId = created.lines[0].id;
    lineBId = created.lines[1].id;

    await salesOrderService.confirmSalesOrder(
      { salesOrderId: orderId, enforceChannelRules: false },
      employeeId.toString()
    );
  });

  it('1. Creates two split fulfillments across Warehouse A (30) and Warehouse B (20) and rejects over-allocation', async () => {
    await expect(
      salesFulfillmentService.createFulfillment(
        {
          salesOrderId: orderId,
          warehouseId: warehouseAId.toString(),
          lines: [{ salesOrderLineId: lineAId, requestedQuantity: '35.0000' }],
        },
        employeeId.toString()
      )
    ).rejects.toThrow(/exceeds remaining allocatable/i);

    const ful1 = await salesFulfillmentService.createFulfillment(
      {
        salesOrderId: orderId,
        warehouseId: warehouseAId.toString(),
        carrierCode: 'DHL',
        lines: [{ salesOrderLineId: lineAId, requestedQuantity: '30.0000' }],
      },
      employeeId.toString()
    );
    expect(ful1.status).toBe('PENDING');
    fulfillment1Id = ful1.id;
    fulfillment1LineId = ful1.lines[0].id;

    const ful2 = await salesFulfillmentService.createFulfillment(
      {
        salesOrderId: orderId,
        warehouseId: warehouseBId.toString(),
        lines: [{ salesOrderLineId: lineBId, requestedQuantity: '20.0000' }],
      },
      employeeId.toString()
    );
    fulfillment2Id = ful2.id;
    fulfillment2LineId = ful2.lines[0].id;
  });

  it('2. Enforces physical invariant Dispatched <= Packed <= Picked <= Requested', async () => {
    // Cannot pack before picking
    await expect(
      salesFulfillmentService.verifyPacking(
        {
          fulfillmentId: fulfillment1Id,
          lines: [{ fulfillmentLineId: fulfillment1LineId, packedQuantity: '30.0000' }],
        },
        employeeId.toString()
      )
    ).rejects.toThrow(/Pick items first/i);

    // Pick 30
    const picked = await salesFulfillmentService.updatePicking(
      {
        fulfillmentId: fulfillment1Id,
        lines: [{ fulfillmentLineId: fulfillment1LineId, pickedQuantity: '30.0000' }],
      },
      employeeId.toString()
    );
    expect(picked.status).toBe('PICKING');

    // Reject packing > picked
    await expect(
      salesFulfillmentService.verifyPacking(
        {
          fulfillmentId: fulfillment1Id,
          lines: [{ fulfillmentLineId: fulfillment1LineId, packedQuantity: '31.0000' }],
        },
        employeeId.toString()
      )
    ).rejects.toThrow(/exceeds picked/i);

    // Cannot dispatch before PACKED
    await expect(
      salesGoodsIssueService.dispatchFulfillment(
        {
          fulfillmentId: fulfillment1Id,
          idempotencyKey: `GI-PRE-${suffix}`,
        },
        employeeId.toString()
      )
    ).rejects.toThrow(/must be PACKED/i);

    // Verify packing for 30
    const packed = await salesFulfillmentService.verifyPacking(
      {
        fulfillmentId: fulfillment1Id,
        lines: [{ fulfillmentLineId: fulfillment1LineId, packedQuantity: '30.0000' }],
      },
      employeeId.toString()
    );
    expect(packed.status).toBe('PACKED');
  });

  it('3. Dispatches Goods Issue on Warehouse A then Warehouse B, transitions order to PARTIALLY_FULFILLED -> FULFILLED & deducts stock', async () => {
    const dispatch1 = await salesGoodsIssueService.dispatchFulfillment(
      {
        fulfillmentId: fulfillment1Id,
        idempotencyKey: `GI-F1-${suffix}`,
      },
      employeeId.toString()
    );
    expect(dispatch1.fulfillment.status).toBe('DISPATCHED');
    expect(dispatch1.inventoryTransactionId).toBeDefined();

    // Order should be PARTIALLY_FULFILLED
    let order = await prisma.salesOrder.findUniqueOrThrow({ where: { id: BigInt(orderId) } });
    expect(order.status).toBe('PARTIALLY_FULFILLED');
    expect(order.fulfillmentStatus).toBe('PARTIALLY_FULFILLED');

    // Warehouse A stock: 60 - 30 = 30 on hand, 0 reserved
    const sbA = await prisma.stockBalance.findFirstOrThrow({
      where: { inventoryItemId: itemId, warehouseId: warehouseAId },
    });
    expect(Number(sbA.quantityOnHand)).toBe(30);
    expect(Number(sbA.quantityReserved)).toBe(0);

    // Pick, pack & dispatch Fulfillment #2 on Warehouse B
    await salesFulfillmentService.updatePicking(
      {
        fulfillmentId: fulfillment2Id,
        lines: [{ fulfillmentLineId: fulfillment2LineId, pickedQuantity: '20.0000' }],
      },
      employeeId.toString()
    );
    await salesFulfillmentService.verifyPacking(
      {
        fulfillmentId: fulfillment2Id,
        lines: [{ fulfillmentLineId: fulfillment2LineId, packedQuantity: '20.0000' }],
      },
      employeeId.toString()
    );
    const dispatch2 = await salesGoodsIssueService.dispatchFulfillment(
      {
        fulfillmentId: fulfillment2Id,
        idempotencyKey: `GI-F2-${suffix}`,
      },
      employeeId.toString()
    );
    expect(dispatch2.fulfillment.status).toBe('DISPATCHED');

    // Order should now be FULFILLED
    order = await prisma.salesOrder.findUniqueOrThrow({ where: { id: BigInt(orderId) } });
    expect(order.status).toBe('FULFILLED');
    expect(order.fulfillmentStatus).toBe('FULFILLED');

    // Warehouse B stock: 40 - 20 = 20 on hand, 0 reserved
    const sbB = await prisma.stockBalance.findFirstOrThrow({
      where: { inventoryItemId: itemId, warehouseId: warehouseBId },
    });
    expect(Number(sbB.quantityOnHand)).toBe(20);
    expect(Number(sbB.quantityReserved)).toBe(0);

    // Outbox events staged
    const events = await prisma.eventOutbox.findMany({
      where: {
        aggregateType: 'SalesFulfillment',
        aggregateId: { in: [fulfillment1Id, fulfillment2Id] },
      },
    });
    expect(events.length).toBe(2);
  });
});
