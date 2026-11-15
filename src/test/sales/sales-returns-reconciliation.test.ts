/**
 * Vitest Integration Tests: US8 - Commercial Sales Returns & Restocking Reconciliation
 * Feature: 016-sales-management (T062)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesFulfillmentService } from '@/modules/sales/services/sales-fulfillment.service';
import { salesGoodsIssueService } from '@/modules/sales/services/sales-goods-issue.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { salesReturnReconciliationService } from '@/modules/sales/services/sales-return-reconciliation.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US8: Commercial Sales Returns & Restocking Reconciliation', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let actorEmpId: bigint;
  let itemId: bigint;
  let customerId: string;

  let orderId: string;
  let orderLineId: string;
  let invoiceId: string;
  let invoiceLineId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseId = branch.warehouses[0].id;

    const emp = await prisma.employee.findFirst({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    });
    if (emp) {
      actorEmpId = emp.id;
    } else {
      const e = await prisma.employee.create({
        data: {
          employeeNumber: `RET-EMP-${suffix}`,
          firstName: 'Returns',
          lastName: `Clerk${suffix}`,
          email: `ret.clerk.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      actorEmpId = e.id;
    }

    const adminRole =
      (await prisma.role.findFirst({ where: { key: 'super_admin' } })) ??
      (await prisma.role.findFirstOrThrow());
    const assigned = await prisma.employeeRoleAssignment.findFirst({
      where: { employeeId: actorEmpId, roleId: adminRole.id, status: 'ACTIVE' },
    });
    if (!assigned) {
      await prisma.employeeRoleAssignment.create({
        data: {
          employeeId: actorEmpId,
          roleId: adminRole.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
        },
      });
    }

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `RET-PRD-${suffix}`,
        name: `Return Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `RET-SKU-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `RET-VAR-${suffix}`,
        variantName: 'Default',
        sku: `RET-VSKU-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `RET-CODE-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    itemId = invItem.id;

    await stockEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      referenceType: 'SEED',
      referenceId: `ret-seed-${suffix}`,
      idempotencyKey: `ret-seed-${suffix}`,
      lines: [
        {
          inventoryItemId: itemId.toString(),
          warehouseId: warehouseId.toString(),
          quantity: '100.0000',
          direction: 'IN',
          stockStatus: 'AVAILABLE',
        },
      ],
    });

    const cust = await customerService.createCustomer(
      {
        companyId: companyId.toString(),
        code: `RET-CUST-${suffix}`,
        name: `Returns Customer ${suffix}`,
        email: `ret.cust.${suffix}@test.local`,
        creditLimit: '50000.0000',
        paymentTermsDays: 30,
      },
      companyId.toString()
    );
    customerId = cust.id;

    // Order, Dispatch, and Invoice 20 units @ 50
    const so = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId,
        channel: 'B2B_WHOLESALE',
        salesTypeCode: 'CREDIT_30',
        currencyId: company.defaultCurrencyId,
        exchangeRate: '1.000000',
        submitForApproval: false,
        enforceChannelRules: false,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseId.toString(),
            orderedQuantity: '20.0000',
            unitPrice: '50.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      actorEmpId.toString()
    );
    const confirmed = await salesOrderService.confirmSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: so.id,
        bypassCreditCheck: true,
        enforceChannelRules: false,
      },
      actorEmpId.toString()
    );
    orderId = confirmed.id;
    orderLineId = confirmed.lines[0].id;

    const ful = await salesFulfillmentService.createFulfillment(
      {
        salesOrderId: orderId,
        warehouseId: warehouseId.toString(),
        lines: [{ salesOrderLineId: orderLineId, requestedQuantity: '20.0000' }],
      },
      actorEmpId.toString()
    );
    await salesFulfillmentService.updatePicking(
      {
        fulfillmentId: ful.id,
        lines: [{ fulfillmentLineId: ful.lines[0].id, pickedQuantity: '20.0000' }],
      },
      actorEmpId.toString()
    );
    await salesFulfillmentService.verifyPacking(
      {
        fulfillmentId: ful.id,
        lines: [{ fulfillmentLineId: ful.lines[0].id, packedQuantity: '20.0000' }],
      },
      actorEmpId.toString()
    );
    await salesGoodsIssueService.dispatchFulfillment(
      { fulfillmentId: ful.id, idempotencyKey: `ret-gi-${suffix}` },
      actorEmpId.toString()
    );

    const inv = await salesInvoiceService.createAllocatedInvoice(
      {
        salesOrderId: orderId,
        idempotencyKey: `ret-inv-${suffix}`,
        lines: [{ salesOrderLineId: orderLineId, quantityToInvoice: '20.0000' }],
      },
      actorEmpId.toString()
    );
    await salesInvoiceService.issueInvoice(inv.id, actorEmpId.toString());
    invoiceId = inv.id;
    invoiceLineId = inv.lines[0].id;
  });

  it('reconciles mixed sellable restock (3) + quarantine (2) returns on a 20-unit invoice without double-restocking', async () => {
    const availBefore = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: itemId, stockStatus: 'AVAILABLE' },
    });
    expect(Number(availBefore.quantityOnHand)).toBe(80);

    const res = await salesReturnReconciliationService.createAndReconcileFromInvoice(
      {
        salesInvoiceId: invoiceId,
        refundMode: 'STORE_CREDIT',
        idempotencyKey: `ret-recon-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: invoiceLineId,
            quantity: '3.0000',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
            reasonNotes: 'Unopened boxes',
          },
          {
            salesInvoiceLineId: invoiceLineId,
            quantity: '2.0000',
            condition: 'QUARANTINE',
            disposition: 'MOVE_TO_QUARANTINE',
            reasonNotes: 'Damaged outer seal',
          },
        ],
      },
      actorEmpId.toString()
    );

    expect(res.status).toBe('POSTED');
    expect(Number((res as any).sellableRestockedQty)).toBe(3);
    expect(Number((res as any).quarantinedOrDamagedQty)).toBe(2);

    // Check StockBalance: AVAILABLE gained ONLY +3 (80 -> 83), QUARANTINE gained +2
    const availAfter = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: itemId, stockStatus: 'AVAILABLE' },
    });
    expect(Number(availAfter.quantityOnHand)).toBe(83);

    const quarAfter = await prisma.stockBalance.findFirst({
      where: { warehouseId, inventoryItemId: itemId, stockStatus: 'QUARANTINED' },
    });
    expect(quarAfter).not.toBeNull();
    expect(Number(quarAfter!.quantityOnHand)).toBe(2);

    // Check SalesInvoiceLine and SalesOrderLine cumulative returnedQuantity == 5
    const invLine = await prisma.salesInvoiceLine.findUniqueOrThrow({
      where: { id: BigInt(invoiceLineId) },
    });
    expect(Number(invLine.returnedQuantity)).toBe(5);

    const soLine = await prisma.salesOrderLine.findUniqueOrThrow({
      where: { id: BigInt(orderLineId) },
    });
    expect(Number(soLine.returnedQuantity)).toBe(5);

    // Re-reconcile idempotently -> must NOT double-restock or increment returnedQuantity again
    const replay = await salesReturnReconciliationService.reconcileReturn(
      {
        salesReturnId: res.salesReturnId,
        refundMode: 'STORE_CREDIT',
        idempotencyKey: `ret-recon-replay-${suffix}`,
      },
      actorEmpId.toString()
    );
    expect(replay.isIdempotentReplay).toBe(true);

    const availReplay = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: itemId, stockStatus: 'AVAILABLE' },
    });
    expect(Number(availReplay.quantityOnHand)).toBe(83);
  });

  it('rejects cumulative return quantities exceeding invoiced quantity', async () => {
    await expect(
      salesReturnReconciliationService.createAndReconcileFromInvoice(
        {
          salesInvoiceId: invoiceId,
          refundMode: 'STORE_CREDIT',
          idempotencyKey: `ret-over-${suffix}`,
          lines: [
            {
              salesInvoiceLineId: invoiceLineId,
              quantity: '16.0000', // 5 already returned + 16 = 21 > 20
              condition: 'GOOD',
              disposition: 'RESTOCK_SELLABLE',
            },
          ],
        },
        actorEmpId.toString()
      )
    ).rejects.toThrow(/exceeds/i);
  });
});
