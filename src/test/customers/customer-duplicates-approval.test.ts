/**
 * User Story 2 Tests: Configurable Duplicate Detection & Optional Approval Workflow
 * Feature: 018-customer-management (T026)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { customerService, CustomerDomainError } from '@/modules/customers/services/customer.service';
import { customerSettingsService } from '@/modules/customers/services/customer-settings.service';
import { CustomerDuplicateError } from '@/modules/customers/services/customer-duplicate.service';
import { CustomerAuthError } from '@/modules/customers/services/customer-auth.service';

describe('US2: Duplicate Detection Policies, Concurrency Locks, Override & Approval Workflow', () => {
  const suffix = Date.now().toString().slice(-6);
  let companyId: bigint;
  let adminEmpId: bigint;
  let cashierEmpId: bigint;
  let originalSettings: Awaited<ReturnType<typeof customerSettingsService.getSettings>>;
  const createdCustomerIds: bigint[] = [];
  const createdEmployeeIds: bigint[] = [];

  beforeAll(async () => {
    const baseCompany =
      (await prisma.company.findFirst({
        where: { code: 'COMPANY-ENTERPRISE', isActive: true },
      })) ??
      (await prisma.company.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      }));

    const baseBranch = await prisma.branch.findFirstOrThrow({
      where: { companyId: baseCompany.id, isActive: true },
    });

    const isolatedCompany = await prisma.company.create({
      data: {
        code: `CUS-DUP-${suffix}`,
        legalName: `Customer Dup Isolated ${suffix}`,
        countryId: baseCompany.countryId,
        defaultCurrencyId: baseCompany.defaultCurrencyId,
      },
    });
    companyId = isolatedCompany.id;

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-DUP-${suffix}`,
        name: `Dup Isolated Branch ${suffix}`,
        branchTypeId: baseBranch.branchTypeId,
      },
    });

    const superAdminRole = await prisma.role.findUniqueOrThrow({ where: { key: 'super_admin' } });
    const cashierRole = await prisma.role.findUniqueOrThrow({ where: { key: 'pos_cashier' } });

    const adminEmp = await prisma.employee.create({
      data: {
        employeeNumber: `EMP-US2A-${suffix}`,
        firstName: 'Admin',
        lastName: `Dup ${suffix}`,
        email: `admin.dup.${suffix}@test.local`,
        primaryBranchId: branch.id,
        status: 'ACTIVE',
      },
    });
    adminEmpId = adminEmp.id;
    createdEmployeeIds.push(adminEmpId);

    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: adminEmpId,
        roleId: superAdminRole.id,
        scopeType: 'COMPANY',
        status: 'ACTIVE',
      },
    });

    const cashierEmp = await prisma.employee.create({
      data: {
        employeeNumber: `EMP-US2C-${suffix}`,
        firstName: 'Cashier',
        lastName: `Dup ${suffix}`,
        email: `cashier.dup.${suffix}@test.local`,
        primaryBranchId: branch.id,
        status: 'ACTIVE',
      },
    });
    cashierEmpId = cashierEmp.id;
    createdEmployeeIds.push(cashierEmpId);

    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: cashierEmpId,
        roleId: cashierRole.id,
        scopeType: 'COMPANY',
        status: 'ACTIVE',
      },
    });

    originalSettings = await customerSettingsService.getSettings(companyId);
  });

  afterAll(async () => {
    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`);
        if (createdCustomerIds.length > 0) {
          await tx.customerIndividualDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerBusinessDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerAuditLog.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
        }
        await tx.customerAuditLog.deleteMany({ where: { companyId } });
        await tx.customerSetting.deleteMany({ where: { companyId } });
        if (createdEmployeeIds.length > 0) {
          await tx.employeeRoleAssignment.deleteMany({
            where: { employeeId: { in: createdEmployeeIds } },
          });
          await tx.securityAuditLog.deleteMany({
            where: { actorEmployeeId: { in: createdEmployeeIds } },
          });
          await tx.customerAuditLog.deleteMany({
            where: { actorEmployeeId: { in: createdEmployeeIds } },
          });
          await tx.employee.deleteMany({ where: { id: { in: createdEmployeeIds } } });
        }
        await tx.branch.deleteMany({ where: { companyId } });
        await tx.company.deleteMany({ where: { id: companyId } });
      })
      .catch(() => {});
  });

  it('enforces WARNING vs BLOCK duplicate policies, authorized override, identical-name non-blocking, and concurrency locking', async () => {
    await customerSettingsService.updateSettings(companyId, adminEmpId, {
      approvalRequired: false,
      phoneRequired: false,
      emailRequired: false,
      groupRequired: false,
      duplicatePhoneCheck: 'WARNING',
      duplicateEmailCheck: 'BLOCK',
      duplicateTaxNumberCheck: 'BLOCK',
      allowDuplicateOverride: true,
      autoCodeEnabled: true,
      creditEnabled: true,
      creditApprovalRequired: false,
      addressRequiredForDelivery: true,
      defaultGroupId: null,
    });

    const first = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `Same Name ${suffix}`,
        phone: `+20 111 ${suffix} 0`,
        email: `dup.${suffix}@test.com`,
        taxNumber: `TAX-DUP-${suffix}`,
        source: 'MANUAL',
        individualDetails: { firstName: 'Same', lastName: `Name ${suffix}` },
      },
      adminEmpId
    );
    createdCustomerIds.push(BigInt(first.id));

    // Identical name with unique phone/email/tax MUST NOT trigger duplicate detection
    const sameNameDifferentContact = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `Same Name ${suffix}`,
        phone: `+20 111 ${suffix} 9`,
        email: `unique.${suffix}@test.com`,
        source: 'MANUAL',
        individualDetails: { firstName: 'Same', lastName: `Name ${suffix}` },
      },
      adminEmpId
    );
    createdCustomerIds.push(BigInt(sameNameDifferentContact.id));

    // Matching email under BLOCK fails even with override
    await expect(
      customerService.createCustomer(
        companyId,
        {
          customerType: 'INDIVIDUAL',
          displayName: `Blocked Email ${suffix}`,
          email: `DUP.${suffix}@TEST.COM`,
          source: 'MANUAL',
          individualDetails: { firstName: 'Blocked', lastName: 'Email' },
          duplicateOverride: { confirmed: true, reason: 'Try bypass' },
        },
        adminEmpId
      )
    ).rejects.toThrow(CustomerDuplicateError);

    // Matching phone under WARNING returns DUPLICATE_WARNING without override
    await expect(
      customerService.createCustomer(
        companyId,
        {
          customerType: 'INDIVIDUAL',
          displayName: `Warn Phone ${suffix}`,
          phone: `0020-111-${suffix}-0`,
          source: 'MANUAL',
          individualDetails: { firstName: 'Warn', lastName: 'Phone' },
        },
        adminEmpId
      )
    ).rejects.toThrow(CustomerDuplicateError);

    // Cashier without customers.duplicates.override cannot override WARNING
    await expect(
      customerService.createCustomer(
        companyId,
        {
          customerType: 'INDIVIDUAL',
          displayName: `Cashier Override ${suffix}`,
          phone: `+20111${suffix}0`,
          source: 'POS',
          individualDetails: { firstName: 'Cashier', lastName: 'Override' },
          duplicateOverride: { confirmed: true, reason: 'Family member' },
        },
        cashierEmpId
      )
    ).rejects.toThrow(CustomerAuthError);

    // Authorized admin CAN override WARNING with reason
    const overridden = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `Admin Override ${suffix}`,
        phone: `+20111${suffix}0`,
        source: 'MANUAL',
        individualDetails: { firstName: 'Admin', lastName: 'Override' },
        duplicateOverride: { confirmed: true, reason: 'Authorized secondary account' },
      },
      adminEmpId
    );
    createdCustomerIds.push(BigInt(overridden.id));
    expect(overridden.id).toBeTruthy();

    // Concurrent submissions with identical BLOCKED email: at most 1 succeeds
    const concurrentEmail = `race.${suffix}@test.com`;
    const results = await Promise.allSettled([
      customerService.createCustomer(
        companyId,
        {
          customerType: 'INDIVIDUAL',
          displayName: `Race A ${suffix}`,
          email: concurrentEmail,
          source: 'MANUAL',
          individualDetails: { firstName: 'Race', lastName: 'A' },
        },
        adminEmpId
      ),
      customerService.createCustomer(
        companyId,
        {
          customerType: 'INDIVIDUAL',
          displayName: `Race B ${suffix}`,
          email: concurrentEmail,
          source: 'MANUAL',
          individualDetails: { firstName: 'Race', lastName: 'B' },
        },
        adminEmpId
      ),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    if (fulfilled[0].status === 'fulfilled') {
      createdCustomerIds.push(BigInt(fulfilled[0].value.id));
    }
  });

  it('enforces approval_required workflow gating transactions until approved', async () => {
    await customerSettingsService.updateSettings(companyId, adminEmpId, {
      approvalRequired: true,
      phoneRequired: false,
      emailRequired: false,
      groupRequired: false,
      duplicatePhoneCheck: 'WARNING',
      duplicateEmailCheck: 'WARNING',
      duplicateTaxNumberCheck: 'BLOCK',
      allowDuplicateOverride: true,
      autoCodeEnabled: true,
      creditEnabled: true,
      creditApprovalRequired: false,
      addressRequiredForDelivery: true,
      defaultGroupId: null,
    });

    const pendingCust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `Pending Approval ${suffix}`,
        source: 'MANUAL',
        individualDetails: { firstName: 'Pending', lastName: `Approval ${suffix}` },
      },
      adminEmpId
    );
    createdCustomerIds.push(BigInt(pendingCust.id));
    expect(pendingCust.approvalStatus).toBe('PENDING');

    await expect(
      customerService.assertCustomerEligibleForTransaction(companyId, pendingCust.id)
    ).rejects.toThrow(CustomerDomainError);

    const approved = await customerService.decideCustomerApproval(
      companyId,
      pendingCust.id,
      { decision: 'APPROVE', reason: 'Verified KYC' },
      adminEmpId
    );
    expect(approved.approvalStatus).toBe('APPROVED');

    const eligible = await customerService.assertCustomerEligibleForTransaction(
      companyId,
      pendingCust.id
    );
    expect(eligible.id).toBe(pendingCust.id);
  });
});
