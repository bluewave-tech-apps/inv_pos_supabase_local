/**
 * Vitest Integration Tests: US4 - Split & Partial Invoicing + Legal Immutability
 * Feature: 016-sales-management (T040)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US4: Split & Partial Invoicing + Legal Immutability Triggers', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let actorEmpId: bigint;
  let itemId: bigint;
  let uomId: bigint;
  let customerId: string;

  let orderId: string;
  let orderLineId: string;
  let firstInvoiceId: string;
  let secondInvoiceId: string;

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
          employeeNumber: `INV-EMP-${suffix}`,
          firstName: 'Billing',
          lastName: `Clerk${suffix}`,
          email: `billing.clerk.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      actorEmpId = createdEmp.id;
    }

    const adminRole =
      (await prisma.role.findFirst({ where: { key: 'super_admin' } })) ??
      (await prisma.role.findFirstOrThrow());
    const hasRole = await prisma.employeeRoleAssignment.findFirst({
      where: { employeeId: actorEmpId, roleId: adminRole.id, status: 'ACTIVE' },
    });
    if (!hasRole) {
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
    uomId = uom.id;
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `INV-PRD-${suffix}`,
        name: `Invoicing Test Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `INV-SKU-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `INV-VAR-${suffix}`,
        variantName: 'Default',
        sku: `INV-VSKU-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-CODE-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    });
    itemId = invItem.id;

    await stockEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      referenceType: 'SEED',
      referenceId: `inv-seed-${suffix}`,
      idempotencyKey: `inv-seed-${suffix}`,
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
        code: `INV-CUST-${suffix}`,
        name: `Invoicing Customer ${suffix}`,
        email: `inv.cust.${suffix}@test.local`,
        creditLimit: '50000.0000',
        paymentTermsDays: 30,
      },
      companyId.toString()
    );
    customerId = cust.id;

    const createdOrder = await salesOrderService.createSalesOrder(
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
            orderedQuantity: '100.0000',
            unitPrice: '25.0000',
            discountPercent: '0.00',
            taxRate: '10.00',
          },
        ],
      },
      actorEmpId.toString()
    );

    const confirmedOrder = await salesOrderService.confirmSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: createdOrder.id,
        bypassCreditCheck: true,
        enforceChannelRules: false,
      },
      actorEmpId.toString()
    );

    orderId = confirmedOrder.id;
    orderLineId = confirmedOrder.lines[0].id;
  });

  it('creates partial allocated invoices (40 + 60 of 100 ordered) without deducting physical stock', async () => {
    const stockBefore = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: itemId },
    });

    const inv1 = await salesInvoiceService.createAllocatedInvoice(
      {
        salesOrderId: orderId,
        idempotencyKey: `alloc-inv-1-${suffix}`,
        notes: 'First partial billing batch (40%)',
        lines: [
          {
            salesOrderLineId: orderLineId,
            quantityToInvoice: '40.0000',
          },
        ],
      },
      actorEmpId.toString()
    );

    firstInvoiceId = inv1.id;
    expect(inv1.status).toBe('DRAFT');
    expect(inv1.isIdempotentReplay).toBe(false);
    // 40 * 25 = 1000 subtotal + 100 tax = 1100
    expect(Number(inv1.subtotal)).toBe(1000);
    expect(Number(inv1.taxAmount)).toBe(100);
    expect(Number(inv1.grandTotal)).toBe(1100);
    expect(inv1.allocations).toHaveLength(1);
    expect(Number(inv1.allocations[0].allocatedQuantity)).toBe(40);

    // Idempotent replay returns identical invoice without duplicate allocation
    const inv1Replay = await salesInvoiceService.createAllocatedInvoice(
      {
        salesOrderId: orderId,
        idempotencyKey: `alloc-inv-1-${suffix}`,
        lines: [{ salesOrderLineId: orderLineId, quantityToInvoice: '40.0000' }],
      },
      actorEmpId.toString()
    );
    expect(inv1Replay.id).toBe(inv1.id);
    expect(inv1Replay.isIdempotentReplay).toBe(true);

    // Issue first invoice
    const posted1 = await salesInvoiceService.issueInvoice(
      firstInvoiceId,
      actorEmpId.toString()
    );
    expect(posted1.status).toBe('POSTED');
    expect(posted1.postedAt).not.toBeNull();

    // Idempotent re-issue
    const posted1Replay = await salesInvoiceService.issueInvoice(
      firstInvoiceId,
      actorEmpId.toString()
    );
    expect(posted1Replay.isIdempotentReplay).toBe(true);

    // Second invoice for remaining 60 units
    const inv2 = await salesInvoiceService.createAllocatedInvoice(
      {
        salesOrderId: orderId,
        idempotencyKey: `alloc-inv-2-${suffix}`,
        notes: 'Final billing batch (60%)',
        lines: [
          {
            salesOrderLineId: orderLineId,
            quantityToInvoice: '60.0000',
          },
        ],
      },
      actorEmpId.toString()
    );
    secondInvoiceId = inv2.id;
    expect(Number(inv2.grandTotal)).toBe(1650); // 60 * 25 * 1.10

    const stockAfter = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: itemId },
    });
    expect(Number(stockAfter.quantityOnHand)).toBe(Number(stockBefore.quantityOnHand));

    const updatedOrderLine = await prisma.salesOrderLine.findUniqueOrThrow({
      where: { id: BigInt(orderLineId) },
    });
    expect(Number(updatedOrderLine.invoicedQuantity)).toBe(100);
  });

  it('rejects over-invoicing at both application and DB trigger layers', async () => {
    await expect(
      salesInvoiceService.createAllocatedInvoice(
        {
          salesOrderId: orderId,
          idempotencyKey: `alloc-over-${suffix}`,
          lines: [{ salesOrderLineId: orderLineId, quantityToInvoice: '1.0000' }],
        },
        actorEmpId.toString()
      )
    ).rejects.toThrow(/Over-invoicing prevented/i);

    // Verify raw PostgreSQL trigger `trg_validate_order_line_invoiced_quantity` independently rejects SQL insert
    const invRow = await prisma.salesInvoice.findUniqueOrThrow({
      where: { id: BigInt(secondInvoiceId) },
      include: { lines: true },
    });

    await expect(
      prisma.$executeRaw`
        INSERT INTO public.sales_invoice_allocations (
          company_id, sales_invoice_id, sales_invoice_line_id,
          sales_order_id, sales_order_line_id, allocated_quantity,
          unit_price_snapshot, line_total_snapshot
        ) VALUES (
          ${companyId}, ${BigInt(secondInvoiceId)}, ${invRow.lines[0].id},
          ${BigInt(orderId)}, ${BigInt(orderLineId)}, 5.0000,
          25.0000, 125.0000
        )
      `
    ).rejects.toThrow(/Over-invoicing rejected/i);
  });

  it('enforces posted invoice immutability via DB triggers and handles void/credit-note cleanly', async () => {
    // 1. Direct SQL UPDATE of grand_total on POSTED invoice must fail
    await expect(
      prisma.$executeRaw`
        UPDATE public.sales_invoices
        SET grand_total = 99999.0000
        WHERE id = ${BigInt(firstInvoiceId)}
      `
    ).rejects.toThrow(/Cannot modify financial or commercial figures on posted Sales Invoice/i);

    // 2. Direct SQL DELETE on POSTED invoice must fail
    await expect(
      prisma.$executeRaw`
        DELETE FROM public.sales_invoices
        WHERE id = ${BigInt(firstInvoiceId)}
      `
    ).rejects.toThrow(/Cannot delete posted Sales Invoice/i);

    // 3. Legitimate voidInvoice creates Credit Note and marks original REVERSED
    const voidRes = await salesInvoiceService.voidInvoice(
      firstInvoiceId,
      'Customer requested split billing adjustment',
      actorEmpId.toString()
    );
    expect(voidRes.status).toBe('REVERSED');
    expect(voidRes.creditNoteNumber).toMatch(/^CN-/);

    const outboxEvent = await prisma.eventOutbox.findFirst({
      where: {
        aggregateType: 'SalesInvoice',
        aggregateId: firstInvoiceId,
        eventType: 'sales.invoice.voided',
      },
    });
    expect(outboxEvent).not.toBeNull();
  });
});
