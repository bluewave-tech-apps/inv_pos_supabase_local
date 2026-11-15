/**
 * Vitest Integration Tests: US7 - Order Cancellation & Inventory De-Allocation
 * Feature: 016-sales-management (T058)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesFulfillmentService } from '@/modules/sales/services/sales-fulfillment.service';
import { salesGoodsIssueService } from '@/modules/sales/services/sales-goods-issue.service';
import { salesCancellationService } from '@/modules/sales/services/sales-cancellation.service';
import { salesApprovalService } from '@/modules/sales/services/sales-approval.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US7: Sales Order Cancellation & Inventory De-Allocation', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let repEmpId: bigint;
  let supervisorEmpId: bigint;
  let itemId: bigint;
  let customerId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseId = branch.warehouses[0].id;

    const existingEmps = await prisma.employee.findMany({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
      take: 2,
    });

    if (existingEmps[0]) {
      repEmpId = existingEmps[0].id;
    } else {
      const e1 = await prisma.employee.create({
        data: {
          employeeNumber: `CAN-REP-${suffix}`,
          firstName: 'Cancel',
          lastName: `Rep${suffix}`,
          email: `can.rep.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      repEmpId = e1.id;
    }

    if (existingEmps[1]) {
      supervisorEmpId = existingEmps[1].id;
    } else {
      const e2 = await prisma.employee.create({
        data: {
          employeeNumber: `CAN-SUP-${suffix}`,
          firstName: 'Cancel',
          lastName: `Sup${suffix}`,
          email: `can.sup.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      supervisorEmpId = e2.id;
    }

    const adminRole =
      (await prisma.role.findFirst({ where: { key: 'super_admin' } })) ??
      (await prisma.role.findFirstOrThrow());
    for (const empId of [repEmpId, supervisorEmpId]) {
      const assigned = await prisma.employeeRoleAssignment.findFirst({
        where: { employeeId: empId, roleId: adminRole.id, status: 'ACTIVE' },
      });
      if (!assigned) {
        await prisma.employeeRoleAssignment.create({
          data: {
            employeeId: empId,
            roleId: adminRole.id,
            scopeType: 'COMPANY',
            status: 'ACTIVE',
          },
        });
      }
    }

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `CAN-PRD-${suffix}`,
        name: `Cancel Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `CAN-SKU-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `CAN-VAR-${suffix}`,
        variantName: 'Default',
        sku: `CAN-VSKU-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `CAN-CODE-${suffix}`,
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
      referenceId: `can-seed-${suffix}`,
      idempotencyKey: `can-seed-${suffix}`,
      lines: [
        {
          inventoryItemId: itemId.toString(),
          warehouseId: warehouseId.toString(),
          quantity: '200.0000',
          direction: 'IN',
          stockStatus: 'AVAILABLE',
        },
      ],
    });

    const cust = await customerService.createCustomer(
      {
        companyId: companyId.toString(),
        code: `CAN-CUST-${suffix}`,
        name: `Cancel Customer ${suffix}`,
        email: `can.cust.${suffix}@test.local`,
        creditLimit: '50000.0000',
        paymentTermsDays: 30,
      },
      companyId.toString()
    );
    customerId = cust.id;
  });

  it('cancels a confirmed order, completely releasing all active stock reservations', async () => {
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
    const order = await salesOrderService.createSalesOrder(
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
            orderedQuantity: '50.0000',
            unitPrice: '100.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      repEmpId.toString()
    );

    const confirmed = await salesOrderService.confirmSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: order.id,
        bypassCreditCheck: true,
        enforceChannelRules: false,
      },
      repEmpId.toString()
    );
    expect(confirmed.status).toBe('CONFIRMED');

    const balReserved = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: itemId },
    });
    expect(Number(balReserved.quantityReserved)).toBe(50);
    expect(Number(balReserved.quantityOnHand) - Number(balReserved.quantityReserved)).toBe(150);

    const cancelled = await salesCancellationService.cancelSalesOrder(
      {
        salesOrderId: confirmed.id,
        reason: 'Customer cancelled contract prior to warehouse picking',
      },
      repEmpId.toString()
    );

    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.releasedReservationIds.length).toBeGreaterThanOrEqual(1);

    const balAfterCancel = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: itemId },
    });
    expect(Number(balAfterCancel.quantityReserved)).toBe(0);
    expect(Number(balAfterCancel.quantityOnHand)).toBe(200);

    const audit = await prisma.salesAuditLog.findFirst({
      where: {
        entityName: 'SalesOrder',
        entityId: BigInt(confirmed.id),
        action: 'CANCEL',
      },
    });
    expect(audit).not.toBeNull();
  });

  it('requires supervisor approval when fulfillment has begun, then preserves dispatched goods & posted invoices', async () => {
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
    const order = await salesOrderService.createSalesOrder(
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
            orderedQuantity: '40.0000',
            unitPrice: '100.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      repEmpId.toString()
    );
    const confirmed = await salesOrderService.confirmSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: order.id,
        bypassCreditCheck: true,
        enforceChannelRules: false,
      },
      repEmpId.toString()
    );
    const orderLineId = confirmed.lines[0].id;

    // Dispatch 15 units (partially fulfills order) and invoice those 15 units
    const ful = await salesFulfillmentService.createFulfillment(
      {
        salesOrderId: confirmed.id,
        warehouseId: warehouseId.toString(),
        lines: [{ salesOrderLineId: orderLineId, requestedQuantity: '15.0000' }],
      },
      repEmpId.toString()
    );
    await salesFulfillmentService.updatePicking(
      {
        fulfillmentId: ful.id,
        lines: [{ fulfillmentLineId: ful.lines[0].id, pickedQuantity: '15.0000' }],
      },
      repEmpId.toString()
    );
    await salesFulfillmentService.verifyPacking(
      {
        fulfillmentId: ful.id,
        lines: [{ fulfillmentLineId: ful.lines[0].id, packedQuantity: '15.0000' }],
      },
      repEmpId.toString()
    );
    await salesGoodsIssueService.dispatchFulfillment(
      {
        fulfillmentId: ful.id,
        idempotencyKey: `can-gi-${suffix}`,
      },
      repEmpId.toString()
    );

    const inv = await salesInvoiceService.createAllocatedInvoice(
      {
        salesOrderId: confirmed.id,
        idempotencyKey: `can-inv-${suffix}`,
        lines: [{ salesOrderLineId: orderLineId, quantityToInvoice: '15.0000' }],
      },
      repEmpId.toString()
    );
    await salesInvoiceService.issueInvoice(inv.id, repEmpId.toString());

    // Attempt cancel without supervisor approval -> blocked & PENDING approval created
    await expect(
      salesCancellationService.cancelSalesOrder(
        {
          salesOrderId: confirmed.id,
          reason: 'Customer reduced order scope after first shipment',
        },
        repEmpId.toString()
      )
    ).rejects.toThrow(/CANCELLATION_APPROVAL_REQUIRED/i);

    const pendingApproval = await prisma.salesOrderApproval.findFirstOrThrow({
      where: {
        salesOrderId: BigInt(confirmed.id),
        approvalType: 'ORDER_CANCELLATION',
        status: 'PENDING',
      },
    });

    // Supervisor approves cancellation
    await salesApprovalService.decideApproval({
      approvalId: pendingApproval.id,
      decision: 'APPROVED',
      decidedByEmployeeId: supervisorEmpId,
      decisionNotes: 'Approved partial remainder cancellation',
    });

    // Retry cancellation -> succeeds, releasing remaining 25 reserved units while preserving 15 dispatched & invoice
    const cancelRes = await salesCancellationService.cancelSalesOrder(
      {
        salesOrderId: confirmed.id,
        reason: 'Customer reduced order scope after first shipment',
      },
      repEmpId.toString()
    );
    expect(cancelRes.status).toBe('CANCELLED');
    expect(cancelRes.preservedDispatchedFulfillments).toHaveLength(1);
    expect(cancelRes.preservedPostedInvoiceCount).toBe(1);

    const balFinal = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: itemId },
    });
    expect(Number(balFinal.quantityReserved)).toBe(0);
    expect(Number(balFinal.quantityOnHand)).toBe(185); // 200 - 15 dispatched
  });
});
