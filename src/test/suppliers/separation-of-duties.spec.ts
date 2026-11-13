/**
 * Integration Tests: Centralized Approvals & Separation of Duties
 * Feature: 009-supplier-management (US7: T050)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { SupplierService } from '@/modules/suppliers/services/supplier.service';
import { SupplierApprovalService } from '@/modules/suppliers/services/supplier-approval.service';
import { SupplierStatus } from '@/modules/suppliers/types/supplier.types';

describe('US7: Centralized Approval Workflow & Separation of Duties', () => {
  const supplierService = new SupplierService();
  const approvalService = new SupplierApprovalService();

  let companyId: bigint;
  let employee1Id: bigint; // Submitter
  let employee2Id: bigint; // Approver
  let supplierId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    // 1. Locate company
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    // 2. Locate or create 2 distinct employees
    const employees = await prisma.employee.findMany({
      where: { primaryBranch: { companyId: company.id } },
      take: 2,
    });

    if (employees.length >= 2) {
      employee1Id = employees[0].id;
      employee2Id = employees[1].id;
    } else {
      const branch = await prisma.branch.findFirstOrThrow({ where: { companyId: company.id } });
      const emp1 = await prisma.employee.create({
        data: {
          primaryBranchId: branch.id,
          employeeNumber: `EMP-SOD1-${suffix}`,
          firstName: 'Requester',
          lastName: 'Officer',
          email: `req-${suffix}@test.com`,
          status: 'ACTIVE',
        },
      });
      const emp2 = await prisma.employee.create({
        data: {
          primaryBranchId: branch.id,
          employeeNumber: `EMP-SOD2-${suffix}`,
          firstName: 'Director',
          lastName: 'Approver',
          email: `dir-${suffix}@test.com`,
          status: 'ACTIVE',
        },
      });
      employee1Id = emp1.id;
      employee2Id = emp2.id;
    }

    // 3. Create a supplier in DRAFT status
    const supplier = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-SOD-${suffix}`,
        name: `Separation of Duties Vendor ${suffix}`,
      },
      employee1Id.toString()
    );
    supplierId = BigInt(supplier.id);

    // 4. Submit supplier to PENDING_APPROVAL by Employee 1
    await supplierService.transitionStatus(
      {
        supplierId: supplier.id,
        toStatus: SupplierStatus.PENDING_APPROVAL,
        reason: 'Submitted vendor for formal governance approval',
      },
      employee1Id.toString()
    );
  });

  it('strictly blocks self-approval by the submitting user', async () => {
    // Employee 1 (submitter) attempts to approve the supplier onboarding
    await expect(
      approvalService.executeApprovalDecision(
        {
          documentType: 'SUPPLIER_ONBOARDING',
          documentId: supplierId.toString(),
          decision: 'APPROVED',
          comments: 'Self-authorizing vendor activation',
        },
        {
          companyId,
          employeeId: employee1Id, // Same as submitter!
          permissions: ['suppliers.supplier.approve'],
        }
      )
    ).rejects.toThrow(/Separation of duties prohibits self-approval/i);

    // Verify supplier remains in PENDING_APPROVAL
    const current = await prisma.supplier.findUniqueOrThrow({
      where: { id: supplierId },
    });
    expect(current.status).toBe(SupplierStatus.PENDING_APPROVAL);
  });

  it('allows approval by an independent authorized manager and records approval action', async () => {
    // Employee 2 (distinct user) approves
    const action = await approvalService.executeApprovalDecision(
      {
        documentType: 'SUPPLIER_ONBOARDING',
        documentId: supplierId.toString(),
        decision: 'APPROVED',
        comments: 'Verified tax registration, credentials, and legal standing. Approved.',
      },
      {
        companyId,
        employeeId: employee2Id,
        permissions: ['suppliers.supplier.approve'],
      }
    );

    expect(action.id).toBeDefined();
    expect(action.action).toBe('APPROVED');
    expect(action.approverEmployeeId).toBe(employee2Id.toString());

    // Verify supplier is now ACTIVE
    const current = await prisma.supplier.findUniqueOrThrow({
      where: { id: supplierId },
    });
    expect(current.status).toBe(SupplierStatus.ACTIVE);

    // Verify record in approval_actions table
    const dbAction = await prisma.approvalAction.findFirstOrThrow({
      where: {
        documentType: 'SUPPLIER_ONBOARDING',
        documentId: supplierId.toString(),
        action: 'APPROVED',
      },
    });
    expect(dbAction.approverEmployeeId).toBe(employee2Id);
  });

  it('handles rejection with mandatory reason leaving master data unchanged', async () => {
    // Create another supplier to test rejection
    const sReject = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-REJ-${suffix}`,
        name: `Rejection Test Vendor ${suffix}`,
      },
      employee1Id.toString()
    );
    const rejectSupplierId = BigInt(sReject.id);

    await supplierService.transitionStatus(
      {
        supplierId: sReject.id,
        toStatus: SupplierStatus.PENDING_APPROVAL,
        reason: 'Submit for review',
      },
      employee1Id.toString()
    );

    // Rejection without reason fails validation
    await expect(
      approvalService.executeApprovalDecision(
        {
          documentType: 'SUPPLIER_ONBOARDING',
          documentId: rejectSupplierId.toString(),
          decision: 'REJECTED',
          comments: '', // Empty reason!
        },
        {
          companyId,
          employeeId: employee2Id,
          permissions: ['suppliers.supplier.approve'],
        }
      )
    ).rejects.toThrow(/Rejection comments are mandatory/i);

    // Rejection with reason succeeds
    const rejectAction = await approvalService.executeApprovalDecision(
      {
        documentType: 'SUPPLIER_ONBOARDING',
        documentId: rejectSupplierId.toString(),
        decision: 'REJECTED',
        comments: 'Incomplete compliance documents and mismatched legal trade name.',
      },
      {
        companyId,
        employeeId: employee2Id,
        permissions: ['suppliers.supplier.approve'],
      }
    );

    expect(rejectAction.action).toBe('REJECTED');

    // Supplier moves back to DRAFT or INACTIVE
    const currentReject = await prisma.supplier.findUniqueOrThrow({
      where: { id: rejectSupplierId },
    });
    expect(currentReject.status).toBe(SupplierStatus.DRAFT);
  });

  it('allows self-approval when the user holds suppliers.approval.bypass_sod privilege', async () => {
    // Create supplier by Employee 1
    const sBypass = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-BYP-${suffix}`,
        name: `Bypass SoD Test Vendor ${suffix}`,
      },
      employee1Id.toString()
    );
    const bypassSupplierId = BigInt(sBypass.id);

    await supplierService.transitionStatus(
      {
        supplierId: sBypass.id,
        toStatus: SupplierStatus.PENDING_APPROVAL,
        reason: 'Submit for executive review',
      },
      employee1Id.toString()
    );

    // Employee 1 self-approves with bypass_sod privilege
    const action = await approvalService.executeApprovalDecision(
      {
        documentType: 'SUPPLIER_ONBOARDING',
        documentId: bypassSupplierId.toString(),
        decision: 'APPROVED',
        comments: 'Executive emergency self-authorization.',
      },
      {
        companyId,
        employeeId: employee1Id, // Same as submitter!
        permissions: ['suppliers.supplier.approve', 'suppliers.approval.bypass_sod'],
      }
    );

    expect(action.id).toBeDefined();
    expect(action.action).toBe('APPROVED');
    expect(action.approverEmployeeId).toBe(employee1Id.toString());

    // Verify supplier is now ACTIVE
    const current = await prisma.supplier.findUniqueOrThrow({
      where: { id: bypassSupplierId },
    });
    expect(current.status).toBe(SupplierStatus.ACTIVE);

    // Verify audit log includes bypass notation
    const audit = await prisma.securityAuditLog.findFirst({
      where: {
        targetEntityId: bypassSupplierId.toString(),
        eventType: 'SUPPLIER_APPROVAL_APPROVED',
      },
      orderBy: { id: 'desc' },
    });
    expect(audit?.reason).toContain('bypass_sod privilege');
  });

  it('lists historical audit actions and pending approvals for a supplier', async () => {
    const history = await approvalService.listSupplierApprovalHistory(
      supplierId,
      companyId
    );

    expect(history.length).toBeGreaterThan(0);
    expect(history[0].action).toBe('APPROVED');
    expect(history[0].documentType).toBe('SUPPLIER_ONBOARDING');
  });
});
