/**
 * Vitest Integration Tests: US5 - Customer Credit Limits, Exposure & Overrides
 * Feature: 016-sales-management (T047)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { salesCreditService } from '@/modules/sales/services/sales-credit.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US5: Customer Credit Limit, Exposure Formula & Override Governance', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let repEmpId: bigint;
  let managerEmpId: bigint;
  let itemId: bigint;
  let customerId: string;

  let order1Id: string;
  let order1LineId: string;
  let blockedOrderId: string;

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
          employeeNumber: `CRD-REP-${suffix}`,
          firstName: 'Credit',
          lastName: `Rep${suffix}`,
          email: `crd.rep.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      repEmpId = e1.id;
    }

    if (existingEmps[1]) {
      managerEmpId = existingEmps[1].id;
    } else {
      const e2 = await prisma.employee.create({
        data: {
          employeeNumber: `CRD-MGR-${suffix}`,
          firstName: 'Credit',
          lastName: `Mgr${suffix}`,
          email: `crd.mgr.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      managerEmpId = e2.id;
    }

    const adminRole =
      (await prisma.role.findFirst({ where: { key: 'super_admin' } })) ??
      (await prisma.role.findFirstOrThrow());
    for (const empId of [repEmpId, managerEmpId]) {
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
        productCode: `CRD-PRD-${suffix}`,
        name: `Credit Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `CRD-SKU-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `CRD-VAR-${suffix}`,
        variantName: 'Default',
        sku: `CRD-VSKU-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `CRD-CODE-${suffix}`,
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
      referenceId: `crd-seed-${suffix}`,
      idempotencyKey: `crd-seed-${suffix}`,
      lines: [
        {
          inventoryItemId: itemId.toString(),
          warehouseId: warehouseId.toString(),
          quantity: '500.0000',
          direction: 'IN',
          stockStatus: 'AVAILABLE',
        },
      ],
    });

    const cust = await customerService.createCustomer(
      {
        companyId: companyId.toString(),
        code: `CRD-CUST-${suffix}`,
        name: `Credit Customer ${suffix}`,
        email: `crd.cust.${suffix}@test.local`,
        creditLimit: '50000.0000',
        paymentTermsDays: 30,
      },
      companyId.toString()
    );
    customerId = cust.id;
  });

  it('calculates real-time exposure without double-counting when orders are partially invoiced', async () => {
    const profile = await salesCreditService.upsertCreditProfile(
      companyId,
      {
        customerId,
        creditLimit: '50000.0000',
        paymentTermsDays: 30,
        gracePeriodDays: 5,
        maxOverdueDaysAllowed: 15,
      },
      managerEmpId.toString()
    );
    expect(Number(profile.creditLimit)).toBe(50000);
    expect(Number(profile.totalExposure)).toBe(0);

    // Order 1: 30 units @ 1000 = 30,000
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
    const so1 = await salesOrderService.createSalesOrder(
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
            orderedQuantity: '30.0000',
            unitPrice: '1000.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      repEmpId.toString()
    );

    const conf1 = await salesOrderService.confirmSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: so1.id,
        enforceChannelRules: false,
      },
      repEmpId.toString()
    );
    order1Id = conf1.id;
    order1LineId = conf1.lines[0].id;

    const expAfterOrder1 = await salesCreditService.calculateCreditExposure(
      companyId,
      customerId
    );
    expect(Number(expAfterOrder1.committedOrdersTotal)).toBe(30000);
    expect(Number(expAfterOrder1.openInvoicesTotal)).toBe(0);
    expect(Number(expAfterOrder1.totalExposure)).toBe(30000);

    // Partially invoice 12 units (12,000) and ISSUE the invoice
    const inv1 = await salesInvoiceService.createAllocatedInvoice(
      {
        salesOrderId: order1Id,
        idempotencyKey: `crd-inv-1-${suffix}`,
        lines: [{ salesOrderLineId: order1LineId, quantityToInvoice: '12.0000' }],
      },
      repEmpId.toString()
    );
    await salesInvoiceService.issueInvoice(inv1.id, repEmpId.toString());

    // Critical assertion: exposure stays 30,000 (12,000 open invoice + 18,000 unbilled order), NOT 42,000!
    const expAfterPartialInvoice = await salesCreditService.calculateCreditExposure(
      companyId,
      customerId
    );
    expect(Number(expAfterPartialInvoice.openInvoicesTotal)).toBe(12000);
    expect(Number(expAfterPartialInvoice.committedOrdersTotal)).toBe(18000);
    expect(Number(expAfterPartialInvoice.totalExposure)).toBe(30000);
    expect(Number(expAfterPartialInvoice.availableCredit)).toBe(20000);

    // Order 2: 18 units @ 1000 = 18,000 -> total exposure hits 48,000
    const so2 = await salesOrderService.createSalesOrder(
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
      repEmpId.toString()
    );
    await salesOrderService.confirmSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: so2.id,
        enforceChannelRules: false,
      },
      repEmpId.toString()
    );

    const expAt48k = await salesCreditService.calculateCreditExposure(
      companyId,
      customerId
    );
    expect(Number(expAt48k.totalExposure)).toBe(48000);
    expect(Number(expAt48k.availableCredit)).toBe(2000);
  });

  it('blocks order exceeding credit limit onto CREDIT_HOLD and allows confirmation after manager override', async () => {
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
    // Order 3: 5,000 -> 48,000 + 5,000 = 53,000 > 50,000 limit
    const so3 = await salesOrderService.createSalesOrder(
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
            orderedQuantity: '5.0000',
            unitPrice: '1000.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      repEmpId.toString()
    );
    blockedOrderId = so3.id;

    await expect(
      salesOrderService.confirmSalesOrder(
        {
          companyId: companyId.toString(),
          salesOrderId: blockedOrderId,
          enforceChannelRules: false,
        },
        repEmpId.toString()
      )
    ).rejects.toThrow(/CREDIT_HOLD/i);

    const heldOrder = await prisma.salesOrder.findUniqueOrThrow({
      where: { id: BigInt(blockedOrderId) },
    });
    expect(heldOrder.isCreditHold).toBe(true);
    expect(heldOrder.status).toBe('DRAFT');

    const holdRow = await prisma.customerCreditHold.findFirst({
      where: { salesOrderId: BigInt(blockedOrderId), status: 'ACTIVE' },
    });
    expect(holdRow).not.toBeNull();
    expect(holdRow!.holdType).toBe('LIMIT_EXCEEDED');

    // Manager overrides hold
    const overrideRes = await salesCreditService.overrideOrderCredit(
      {
        companyId,
        salesOrderId: blockedOrderId,
        reason: 'CFO verified incoming bank settlement wire',
      },
      managerEmpId.toString()
    );
    expect(overrideRes.isCreditHold).toBe(false);

    // Confirmation now proceeds cleanly!
    const confirmedAfterOverride = await salesOrderService.confirmSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: blockedOrderId,
        enforceChannelRules: false,
      },
      repEmpId.toString()
    );
    expect(confirmedAfterOverride.status).toBe('CONFIRMED');
  });

  it('supports placing and releasing a manual account credit freeze', async () => {
    const held = await salesCreditService.placeHold(
      companyId,
      { customerId, holdReason: 'Pending legal contract renewal' },
      managerEmpId.toString()
    );
    expect(held.isCreditHold).toBe(true);

    const released = await salesCreditService.releaseHold(
      companyId,
      { customerId, releaseJustification: 'Contract renewal countersigned' },
      managerEmpId.toString()
    );
    expect(released.isCreditHold).toBe(false);
  });
});
