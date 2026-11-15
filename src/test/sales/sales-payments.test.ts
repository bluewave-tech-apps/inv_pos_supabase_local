/**
 * Vitest Integration Tests: US6 - Partial Payments & Multi-Invoice Allocation
 * Feature: 016-sales-management (T054)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { salesPaymentAllocationService } from '@/modules/sales/services/sales-payment-allocation.service';
import { paymentService } from '@/modules/payments/services/payment.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US6: Partial Payments & Multi-Invoice Allocation', () => {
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
  let invoice1Id: string;
  let invoice2Id: string;
  let invoice3Id: string;
  let draftInvoiceId: string;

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
      const createdEmp = await prisma.employee.create({
        data: {
          employeeNumber: `PAY-EMP-${suffix}`,
          firstName: 'AR',
          lastName: `Clerk${suffix}`,
          email: `ar.clerk.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      actorEmpId = createdEmp.id;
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
        productCode: `PAY-PRD-${suffix}`,
        name: `Payment Test Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `PAY-SKU-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `PAY-VAR-${suffix}`,
        variantName: 'Default',
        sku: `PAY-VSKU-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `PAY-CODE-${suffix}`,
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
      referenceId: `pay-seed-${suffix}`,
      idempotencyKey: `pay-seed-${suffix}`,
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
        code: `PAY-CUST-${suffix}`,
        name: `AR Customer ${suffix}`,
        email: `ar.cust.${suffix}@test.local`,
        creditLimit: '100000.0000',
        paymentTermsDays: 30,
      },
      companyId.toString()
    );
    customerId = cust.id;

    // Create 18-unit order @ 1000 = 18,000 total (Invoice1: 10k, Invoice2: 3k, Invoice3: 2k, Draft4: 3k)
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
            orderedQuantity: '18.0000',
            unitPrice: '1000.0000',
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

    const i1 = await salesInvoiceService.createAllocatedInvoice(
      {
        salesOrderId: orderId,
        idempotencyKey: `pay-inv1-${suffix}`,
        lines: [{ salesOrderLineId: orderLineId, quantityToInvoice: '10.0000' }],
      },
      actorEmpId.toString()
    );
    await salesInvoiceService.issueInvoice(i1.id, actorEmpId.toString());
    invoice1Id = i1.id;

    const i2 = await salesInvoiceService.createAllocatedInvoice(
      {
        salesOrderId: orderId,
        idempotencyKey: `pay-inv2-${suffix}`,
        lines: [{ salesOrderLineId: orderLineId, quantityToInvoice: '3.0000' }],
      },
      actorEmpId.toString()
    );
    await salesInvoiceService.issueInvoice(i2.id, actorEmpId.toString());
    invoice2Id = i2.id;

    const i3 = await salesInvoiceService.createAllocatedInvoice(
      {
        salesOrderId: orderId,
        idempotencyKey: `pay-inv3-${suffix}`,
        lines: [{ salesOrderLineId: orderLineId, quantityToInvoice: '2.0000' }],
      },
      actorEmpId.toString()
    );
    await salesInvoiceService.issueInvoice(i3.id, actorEmpId.toString());
    invoice3Id = i3.id;

    const i4 = await salesInvoiceService.createAllocatedInvoice(
      {
        salesOrderId: orderId,
        idempotencyKey: `pay-inv4-draft-${suffix}`,
        lines: [{ salesOrderLineId: orderLineId, quantityToInvoice: '3.0000' }],
      },
      actorEmpId.toString()
    );
    draftInvoiceId = i4.id;
  });

  it('applies sequential partial payments (4,000 + 6,000) transitioning invoice from PARTIALLY_PAID to PAID', async () => {
    const step1 = await salesPaymentAllocationService.collectAndAllocatePayment(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId,
        paymentMethod: 'BANK_TRANSFER',
        amount: '4000.0000',
        paymentReference: `WIRE-1-${suffix}`,
        idempotencyKey: `pay-tx-1-${suffix}`,
        allocations: [{ salesInvoiceId: invoice1Id, allocatedAmount: '4000.0000' }],
      },
      actorEmpId.toString()
    );

    expect(step1.allocation.updatedInvoices[0].paymentStatus).toBe('PARTIALLY_PAID');
    expect(Number(step1.allocation.updatedInvoices[0].paidAmount)).toBe(4000);
    expect(Number(step1.allocation.updatedInvoices[0].outstandingAmount)).toBe(6000);

    const outbox1 = await prisma.eventOutbox.findFirst({
      where: {
        aggregateType: 'SalesInvoice',
        aggregateId: invoice1Id,
        eventType: 'sales.payment.allocated',
      },
    });
    expect(outbox1).not.toBeNull();

    const step2 = await salesPaymentAllocationService.collectAndAllocatePayment(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId,
        paymentMethod: 'BANK_TRANSFER',
        amount: '6000.0000',
        paymentReference: `WIRE-2-${suffix}`,
        idempotencyKey: `pay-tx-2-${suffix}`,
        allocations: [{ salesInvoiceId: invoice1Id, allocatedAmount: '6000.0000' }],
      },
      actorEmpId.toString()
    );

    expect(step2.allocation.updatedInvoices[0].paymentStatus).toBe('PAID');
    expect(Number(step2.allocation.updatedInvoices[0].paidAmount)).toBe(10000);
    expect(Number(step2.allocation.updatedInvoices[0].outstandingAmount)).toBe(0);

    const summary = await salesPaymentAllocationService.getOrderPaymentSummary(
      orderId,
      actorEmpId.toString()
    );
    expect(Number(summary.totalPaid)).toBe(10000);
    expect(summary.paymentStatus).toBe('PARTIALLY_PAID');
  });

  it('allocates a single payment across multiple open invoices and rejects invalid allocations', async () => {
    const multiPay = await paymentService.recordCustomerPayment(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId,
        paymentMethod: 'CARD',
        amount: '5000.0000',
        paymentReference: `MULTI-${suffix}`,
        idempotencyKey: `pay-multi-${suffix}`,
        convertUnallocatedToStoreCredit: false,
      },
      actorEmpId.toString()
    );

    // Reject allocating to DRAFT invoice
    await expect(
      salesPaymentAllocationService.allocatePayment(
        {
          paymentTransactionId: multiPay.id,
          allocations: [{ salesInvoiceId: draftInvoiceId, allocatedAmount: '1000.0000' }],
        },
        actorEmpId.toString()
      )
    ).rejects.toThrow(/must be POSTED/i);

    // Reject allocating more than payment total
    await expect(
      salesPaymentAllocationService.allocatePayment(
        {
          paymentTransactionId: multiPay.id,
          allocations: [
            { salesInvoiceId: invoice2Id, allocatedAmount: '3000.0000' },
            { salesInvoiceId: invoice3Id, allocatedAmount: '3000.0000' },
          ],
        },
        actorEmpId.toString()
      )
    ).rejects.toThrow(/exceeds/i);

    // Valid split allocation: 3,000 -> invoice2, 2,000 -> invoice3
    const splitRes = await salesPaymentAllocationService.allocatePayment(
      {
        paymentTransactionId: multiPay.id,
        allocations: [
          { salesInvoiceId: invoice2Id, allocatedAmount: '3000.0000' },
          { salesInvoiceId: invoice3Id, allocatedAmount: '2000.0000' },
        ],
      },
      actorEmpId.toString()
    );

    expect(splitRes.updatedInvoices).toHaveLength(2);
    expect(splitRes.updatedInvoices.every((i) => i.paymentStatus === 'PAID')).toBe(true);
    expect(Number(splitRes.unallocatedRemaining)).toBe(0);
  });
});
