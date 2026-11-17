/**
 * User Story 1 Tests: Individual & Business Customer Master Profiles
 * Feature: 018-customer-management (T019)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { customerService, CustomerDomainError } from '@/modules/customers/services/customer.service';
import { customerSettingsService } from '@/modules/customers/services/customer-settings.service';

describe('US1: Individual & Business Customer Master Profiles', () => {
  const suffix = Date.now().toString().slice(-6);
  let companyId: bigint;
  let employeeId: bigint;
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

    const emp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    });
    employeeId = emp.id;

    await customerSettingsService.getSettings(companyId);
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
          await tx.customerCreditProfile.deleteMany({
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

  it('creates Individual and Business customers with automatic unique CUS-* codes and subtype details', async () => {
    const ind = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `Omar Hassan ${suffix}`,
        phone: `+20 100 ${suffix} 1`,
        email: `Omar.Hassan.${suffix}@Example.COM`,
        source: 'MANUAL',
        individualDetails: {
          firstName: 'Omar',
          lastName: `Hassan ${suffix}`,
          dateOfBirth: '1990-05-15',
          nationalId: `290051501${suffix}`,
        },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(ind.id));

    expect(ind.customerCode).toMatch(/^CUS-\d{6,}$/);
    expect(ind.customerType).toBe('INDIVIDUAL');
    expect(ind.normalizedPhone).toBe(`+20100${suffix}1`);
    expect(ind.normalizedEmail).toBe(`omar.hassan.${suffix}@example.com`);
    expect(ind.individualDetails?.firstName).toBe('Omar');
    expect(ind.businessDetails).toBeNull();
    expect(ind.status).toBe('ACTIVE');

    const biz = await customerService.createCustomer(
      companyId,
      {
        customerType: 'BUSINESS',
        displayName: `Delta Foods ${suffix}`,
        phone: `+20 2 ${suffix} 99`,
        email: `billing.${suffix}@deltafoods.test`,
        taxNumber: `TAX-DF-${suffix}`,
        source: 'MANUAL',
        businessDetails: {
          legalName: `Delta Foods Trading LLC ${suffix}`,
          tradeName: `Delta Foods ${suffix}`,
          commercialRegistrationNumber: `CR-${suffix}`,
          businessType: 'WHOLESALE',
          website: 'https://deltafoods.example.com',
        },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(biz.id));

    expect(biz.customerCode).toMatch(/^CUS-\d{6,}$/);
    expect(biz.customerCode).not.toBe(ind.customerCode);
    expect(biz.customerType).toBe('BUSINESS');
    expect(biz.businessDetails?.legalName).toBe(`Delta Foods Trading LLC ${suffix}`);
    expect(biz.businessDetails?.commercialRegistrationNumber).toBe(`CR-${suffix}`);
    expect(biz.individualDetails).toBeNull();
  });

  it('searches across code, display name, legal name, phone, email, tax number, and CR number with pagination', async () => {
    const byTax = await customerService.listCustomers(companyId, {
      search: `TAX-DF-${suffix}`,
      page: 1,
      pageSize: 10,
    });
    expect(byTax.items.some((c) => c.taxNumber === `TAX-DF-${suffix}`)).toBe(true);

    const byCr = await customerService.listCustomers(companyId, {
      search: `CR-${suffix}`,
      page: 1,
      pageSize: 10,
    });
    expect(
      byCr.items.some((c) => c.businessDetails?.commercialRegistrationNumber === `CR-${suffix}`)
    ).toBe(true);

    const byNormPhone = await customerService.listCustomers(companyId, {
      search: `20100${suffix}1`,
      page: 1,
      pageSize: 10,
    });
    expect(byNormPhone.items.some((c) => c.displayName === `Omar Hassan ${suffix}`)).toBe(true);
  });

  it('updates profile fields and enforces lifecycle status transitions while protecting Walk-in', async () => {
    const cust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `Lifecycle Cust ${suffix}`,
        source: 'MANUAL',
        individualDetails: { firstName: 'Life', lastName: `Cycle ${suffix}` },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(cust.id));

    const updated = await customerService.updateCustomer(
      companyId,
      cust.id,
      {
        displayName: `Lifecycle Updated ${suffix}`,
        notes: 'VIP corporate referral',
        individualDetails: { firstName: 'Lifecycle' },
      },
      employeeId
    );
    expect(updated.displayName).toBe(`Lifecycle Updated ${suffix}`);
    expect(updated.individualDetails?.firstName).toBe('Lifecycle');

    const blocked = await customerService.changeCustomerStatus(
      companyId,
      cust.id,
      { action: 'BLOCK', reason: 'Repeated chargebacks' },
      employeeId
    );
    expect(blocked.status).toBe('BLOCKED');
    expect(blocked.isActive).toBe(false);

    await expect(
      customerService.assertCustomerEligibleForTransaction(companyId, cust.id)
    ).rejects.toThrow(CustomerDomainError);

    const unblocked = await customerService.changeCustomerStatus(
      companyId,
      cust.id,
      { action: 'UNBLOCK', reason: 'Resolved' },
      employeeId
    );
    expect(unblocked.status).toBe('ACTIVE');
    expect(unblocked.isActive).toBe(true);

    const settings = await customerSettingsService.getSettings(companyId);
    await expect(
      customerService.changeCustomerStatus(
        companyId,
        settings.walkinCustomerId!,
        { action: 'ARCHIVE', reason: 'Should fail' },
        employeeId
      )
    ).rejects.toThrow(/Walk-in Customer/i);
  });
});
