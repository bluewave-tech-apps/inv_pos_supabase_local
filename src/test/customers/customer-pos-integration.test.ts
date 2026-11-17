/**
 * User Story 6 Tests: POS Customer Selection, Permanent Walk-in & Cash-vs-Credit-Hold Checkout
 * Feature: 018-customer-management (T037)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { customerService } from '@/modules/customers/services/customer.service';
import { customerSettingsService } from '@/modules/customers/services/customer-settings.service';
import { customerService as legacySalesCustomerService } from '@/modules/sales/services/customer.service';

describe('US6: POS Lightweight Search, Walk-in Protection & Cash-vs-Credit-Hold Rules', () => {
  const suffix = Date.now().toString().slice(-6);
  let companyId: bigint;
  let employeeId: bigint;
  let currencyId: number;
  const createdCustomerIds: bigint[] = [];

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
    currencyId = company.defaultCurrencyId;

    const emp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    });
    employeeId = emp.id;
  });

  afterAll(async () => {
    if (createdCustomerIds.length > 0) {
      await prisma
        .$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`);
          await tx.customerIndividualDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerBusinessDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerCreditHold.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerCreditProfile.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerGroupHistory.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerAuditLog.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
        })
        .catch(() => {});
    }
  });

  it('returns lightweight POS customer projection with CUS-WALKIN always available and excludes blocked/inactive customers', async () => {
    const activeCust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `POS Fast Buyer ${suffix}`,
        phone: `+20155${suffix}`,
        source: 'POS',
        individualDetails: { firstName: 'POS', lastName: `Buyer ${suffix}` },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(activeCust.id));

    const blockedCust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `POS Blocked ${suffix}`,
        source: 'POS',
        individualDetails: { firstName: 'Blocked', lastName: `Buyer ${suffix}` },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(blockedCust.id));
    await customerService.changeCustomerStatus(
      companyId,
      blockedCust.id,
      { action: 'BLOCK', reason: 'Fraud alert' },
      employeeId
    );

    const start = Date.now();
    const walkinResults = await customerService.searchCustomersForPos(companyId, {
      q: 'CUS-WALKIN',
      limit: 10,
    });
    const elapsedMs = Date.now() - start;
    expect(elapsedMs).toBeLessThan(1000);

    expect(walkinResults.some((c) => c.isWalkin && c.customerCode === 'CUS-WALKIN')).toBe(true);
    expect(walkinResults[0].allowCreditSales).toBe(false);

    const allResults = await customerService.searchCustomersForPos(companyId, {
      q: suffix,
      limit: 20,
    });
    expect(allResults.some((c) => c.id === activeCust.id)).toBe(true);
    expect(allResults.some((c) => c.id === blockedCust.id)).toBe(false);
  });

  it('protects CUS-WALKIN from deactivation/archiving and recalculates mid-cart prices on customer switch', async () => {
    const settings = await customerSettingsService.getSettings(companyId);
    const walkinId = settings.walkinCustomerId!;

    await expect(
      customerService.changeCustomerStatus(
        companyId,
        walkinId,
        { action: 'DEACTIVATE', reason: 'Test' },
        employeeId
      )
    ).rejects.toThrow(/Walk-in Customer/i);

    const grp = await prisma.customerGroup.create({
      data: {
        companyId,
        code: `POS-GRP-${suffix}`,
        name: `POS Group ${suffix}`,
        discountPercent: '10.00',
        isActive: true,
      },
    });
    try {
      const cust = await customerService.createCustomer(
        companyId,
        {
          customerType: 'INDIVIDUAL',
          displayName: `POS Tiered ${suffix}`,
          customerGroupId: grp.id.toString(),
          source: 'POS',
          individualDetails: { firstName: 'POS', lastName: `Tiered ${suffix}` },
        },
        employeeId
      );
      createdCustomerIds.push(BigInt(cust.id));

      const repriced = await legacySalesCustomerService.recalculateCartPricesForCustomer({
        companyId: companyId.toString(),
        customerId: cust.id,
        items: [{ inventoryItemId: '1', quantity: '2', unitPrice: '100.0000' }],
      });
      expect(repriced[0].discountPercent).toBe('10.00');
      expect(repriced[0].discountAmount).toBe('20.0000');
      expect(repriced[0].netLineTotal).toBe('180.0000');
    } finally {
      await prisma
        .$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`);
          await tx.customerGroupHistory.deleteMany({ where: { newGroupId: grp.id } });
          await tx.customer.updateMany({
            where: { customerGroupId: grp.id },
            data: { customerGroupId: null },
          });
          await tx.customerGroup.deleteMany({ where: { id: grp.id } });
        })
        .catch(() => {});
    }
  });

  it('marks Credit Hold in POS summary while keeping Active customer eligible for cash sales', async () => {
    const cust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'BUSINESS',
        displayName: `POS Hold Biz ${suffix}`,
        source: 'MANUAL',
        businessDetails: { legalName: `POS Hold Biz LLC ${suffix}` },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(cust.id));

    await prisma.customerCreditProfile.create({
      data: {
        companyId,
        customerId: BigInt(cust.id),
        allowCreditSales: true,
        creditLimit: '5000.0000',
        isCreditHold: true,
        creditHoldReason: 'Overdue invoice > 30 days',
        currencyId,
      },
    });

    const posRows = await customerService.searchCustomersForPos(companyId, {
      q: cust.customerCode,
      limit: 5,
    });
    expect(posRows).toHaveLength(1);
    expect(posRows[0].isCreditHold).toBe(true);
    expect(posRows[0].status).toBe('ACTIVE');

    // Active customer on credit hold remains eligible for cash transactions
    const eligible = await customerService.assertCustomerEligibleForTransaction(
      companyId,
      cust.id
    );
    expect(eligible.status).toBe('ACTIVE');
  });
});
