/**
 * User Story 5 Tests: Credit Profile, Maker-Checker Approval, Holds & Finance Exposure
 * Feature: 018-customer-management (T051)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { customerService } from '@/modules/customers/services/customer.service';
import { customerCreditService } from '@/modules/customers/services/customer-credit.service';
import { customerSettingsService } from '@/modules/customers/services/customer-settings.service';
import { CustomerAuthError } from '@/modules/customers/services/customer-auth.service';

describe('US5: Customer Credit Governance, Maker-Checker Approval, Holds & Finance Exposure', () => {
  const suffix = Date.now().toString().slice(-6);
  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let currencyId: number;
  let requesterEmpId: bigint;
  let approverEmpId: bigint;
  let originalSettings: Awaited<ReturnType<typeof customerSettingsService.getSettings>>;
  const createdCustomerIds: bigint[] = [];
  const createdEmployeeIds: bigint[] = [];
  const createdInvoiceIds: bigint[] = [];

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

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
    });
    branchId = branch.id;
    const wh = await prisma.warehouse.findFirstOrThrow({ where: { branchId } });
    warehouseId = wh.id;

    const emp1 = await prisma.employee.create({
      data: {
        employeeNumber: `EMP-CR1-${suffix}`,
        firstName: 'Credit',
        lastName: `Requester ${suffix}`,
        email: `cr1.${suffix}@test.local`,
        primaryBranchId: branchId,
        status: 'ACTIVE',
      },
    });
    const emp2 = await prisma.employee.create({
      data: {
        employeeNumber: `EMP-CR2-${suffix}`,
        firstName: 'Credit',
        lastName: `Approver ${suffix}`,
        email: `cr2.${suffix}@test.local`,
        primaryBranchId: branchId,
        status: 'ACTIVE',
      },
    });
    requesterEmpId = emp1.id;
    approverEmpId = emp2.id;
    createdEmployeeIds.push(emp1.id, emp2.id);

    originalSettings = await customerSettingsService.getSettings(companyId);
  });

  afterAll(async () => {
    await prisma.customerSetting
      .update({
        where: { companyId },
        data: {
          creditEnabled: originalSettings.creditEnabled,
          creditApprovalRequired: originalSettings.creditApprovalRequired,
        },
      })
      .catch(() => {});

    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`);
        if (createdInvoiceIds.length > 0) {
          await tx.salesInvoice.deleteMany({ where: { id: { in: createdInvoiceIds } } });
        }
        if (createdCustomerIds.length > 0) {
          await tx.customerIndividualDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerBusinessDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerCreditLimitHistory.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerCreditHold.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerCreditProfile.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerAuditLog.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
        }
        if (createdEmployeeIds.length > 0) {
          await tx.securityAuditLog.deleteMany({
            where: { actorEmployeeId: { in: createdEmployeeIds } },
          });
          await tx.customerAuditLog.deleteMany({
            where: { actorEmployeeId: { in: createdEmployeeIds } },
          });
          await tx.employee.deleteMany({ where: { id: { in: createdEmployeeIds } } });
        }
      })
      .catch(() => {});
  });

  it('enforces credit approval workflow with maker-checker separation and computes live Finance exposure', async () => {
    await prisma.customerSetting.update({
      where: { companyId },
      data: {
        creditEnabled: true,
        creditApprovalRequired: true,
      },
    });

    const cust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'BUSINESS',
        displayName: `Credit Enterprise ${suffix}`,
        source: 'MANUAL',
        businessDetails: { legalName: `Credit Enterprise LLC ${suffix}` },
      },
      requesterEmpId
    );
    createdCustomerIds.push(BigInt(cust.id));

    // Request credit limit change -> queued as PENDING
    const pendingExp = await customerCreditService.updateCreditProfile(
      companyId,
      cust.id,
      {
        allowCreditSales: true,
        creditLimit: '10000.0000',
        currencyId,
        paymentTerms: 'NET_30',
        paymentTermsDays: 30,
        gracePeriodDays: 5,
        maxOverdueDaysAllowed: 15,
        reason: 'Annual wholesale limit increase',
      },
      requesterEmpId
    );
    expect(pendingExp.approvalStatus).toBe('PENDING');
    expect(pendingExp.pendingCreditLimit).toBe('10000.0000');
    expect(pendingExp.creditLimit).toBe('0.0000');

    // Maker-checker blocks self-approval
    await expect(
      customerCreditService.decideCreditLimitApproval(
        companyId,
        cust.id,
        { decision: 'APPROVE', reason: 'Self try' },
        requesterEmpId
      )
    ).rejects.toThrow(CustomerAuthError);

    // Distinct approver approves
    const approvedExp = await customerCreditService.decideCreditLimitApproval(
      companyId,
      cust.id,
      { decision: 'APPROVE', reason: 'Financials verified' },
      approverEmpId
    );
    expect(approvedExp.approvalStatus).toBe('APPROVED');
    expect(approvedExp.creditLimit).toBe('10000.0000');
    expect(approvedExp.pendingCreditLimit).toBeNull();

    // Create an open posted invoice in Finance (3000.0000 outstanding, overdue)
    const pastDue = new Date(Date.now() - 5 * 86400 * 1000);
    const inv = await prisma.salesInvoice.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        customerId: BigInt(cust.id),
        invoiceNumber: `INV-US5-${suffix}`,
        invoiceDate: new Date(Date.now() - 35 * 86400 * 1000),
        dueDate: pastDue,
        status: 'POSTED',
        paymentStatus: 'UNPAID',
        currencyId,
        subtotal: 3000,
        grandTotal: 3000,
        paidAmount: 0,
        outstandingAmount: 3000,
        cashierEmployeeId: requesterEmpId,
      },
    });
    createdInvoiceIds.push(inv.id);

    const liveExp = await customerCreditService.getCreditExposure(companyId, cust.id);
    expect(liveExp.outstandingBalance).toBe('3000.0000');
    expect(liveExp.availableCredit).toBe('7000.0000');
    expect(liveExp.overdueBalance).toBe('3000.0000');
    expect(liveExp.overdueInvoicesCount).toBe(1);

    // Place & Release Credit Hold
    const held = await customerCreditService.placeCreditHold(
      companyId,
      cust.id,
      { reason: 'Overdue invoice review' },
      approverEmpId
    );
    expect(held.isCreditHold).toBe(true);

    const released = await customerCreditService.releaseCreditHold(
      companyId,
      cust.id,
      { reason: 'Payment promise received' },
      approverEmpId
    );
    expect(released.isCreditHold).toBe(false);

    const history = await customerCreditService.listCreditLimitHistory(companyId, cust.id);
    expect(history.length).toBeGreaterThanOrEqual(2);
    expect(history.some((h) => h.action === 'APPROVED')).toBe(true);
  });
});
