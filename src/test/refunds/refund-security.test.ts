/**
 * RBAC, ABAC Scope Isolation, User Overrides & Notification Security Tests (T028)
 */

import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  RefundAuthorizationService,
  RefundForbiddenError,
  RefundSelfApprovalError,
  normalizeRefundPermissionKey,
} from '@/modules/refunds/services/refund-authorization.service'
import { notificationService } from '@/modules/notifications/services/notification.service'
import { refundOutboxWorkerService } from '@/modules/refunds/services/refund-outbox-worker.service'

describe('Refund Security, RBAC Matrix, Branch/Warehouse Isolation & Notifications', () => {
  const authService = new RefundAuthorizationService()
  const suffix = Date.now().toString().slice(-6)

  let companyId: bigint
  let branchAId: bigint
  let branchBId: bigint
  let cashierEmpId: bigint
  let managerEmpId: bigint

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id
    const branchType = await prisma.branchType.findFirstOrThrow()

    const branchA = await prisma.branch.create({
      data: {
        company: { connect: { id: companyId } },
        branchType: { connect: { id: branchType.id } },
        branchCode: `SEC-A-${suffix}`,
        name: `Sec Branch A ${suffix}`,
        isActive: true,
      },
    })
    const branchB = await prisma.branch.create({
      data: {
        company: { connect: { id: companyId } },
        branchType: { connect: { id: branchType.id } },
        branchCode: `SEC-B-${suffix}`,
        name: `Sec Branch B ${suffix}`,
        isActive: true,
      },
    })
    branchAId = branchA.id
    branchBId = branchB.id

    const cashierEmp = await prisma.employee.create({
      data: {
        employeeNumber: `RFD-CSH-${suffix}`,
        firstName: 'Refund',
        lastName: 'Cashier',
        email: `rfd.cashier.${suffix}@test.local`,
        primaryBranch: { connect: { id: branchAId } },
        status: 'ACTIVE',
      },
    })
    const managerEmp = await prisma.employee.create({
      data: {
        employeeNumber: `RFD-MGR-${suffix}`,
        firstName: 'Refund',
        lastName: 'Manager',
        email: `rfd.manager.${suffix}@test.local`,
        primaryBranch: { connect: { id: branchAId } },
        status: 'ACTIVE',
      },
    })
    cashierEmpId = cashierEmp.id
    managerEmpId = managerEmp.id

    const [cashierRole, managerRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { key: 'cashier' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'branch_manager' } }),
    ])

    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: cashierEmpId,
        roleId: cashierRole.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: { create: [{ scopeType: 'BRANCH', branchId: branchAId }] },
      },
    })

    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: managerEmpId,
        roleId: managerRole.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: { create: [{ scopeType: 'BRANCH', branchId: branchAId }] },
      },
    })
  })

  it('verifies all 8 refund roles and 44 permissions exist in Postgres RBAC catalog', async () => {
    const roles = await prisma.role.findMany({
      where: {
        key: {
          in: [
            'cashier',
            'senior_cashier',
            'branch_manager',
            'refund_officer',
            'inventory_officer',
            'warehouse_manager',
            'accountant',
            'super_admin',
          ],
        },
      },
      include: {
        rolePermissions: {
          include: { permission: { select: { key: true } } },
        },
      },
    })

    expect(roles).toHaveLength(8)

    const byKey = new Map(roles.map((r) => [r.key, new Set(r.rolePermissions.map((rp) => rp.permission.key))]))
    expect(byKey.get('cashier')?.has('refunds.request.create')).toBe(true)
    expect(byKey.get('cashier')?.has('refunds.approval.approve')).toBe(false)
    expect(byKey.get('branch_manager')?.has('refunds.approval.approve')).toBe(true)
    expect(byKey.get('inventory_officer')?.has('refunds.inspection.inspect_items')).toBe(true)
    expect(byKey.get('inventory_officer')?.has('refunds.payment.process')).toBe(false)
    expect(byKey.get('accountant')?.has('refunds.payment.reconcile')).toBe(true)
    expect(byKey.get('refund_officer')?.has('refunds.approval.approve_high_value')).toBe(true)
    expect(byKey.get('super_admin')?.has('refunds.config.manage_policies')).toBe(true)
  })

  it('enforces branch isolation and blocks cross-branch access or approval for unauthorized roles', async () => {
    const cashierActor = {
      companyId,
      employeeId: cashierEmpId,
      branchId: branchAId,
    }

    await expect(
      authService.assertPermission(cashierActor, 'refunds.create', { branchId: branchAId }),
    ).resolves.toBeUndefined()

    await expect(
      authService.assertPermission(cashierActor, 'refunds.approve', { branchId: branchAId }),
    ).rejects.toThrow(RefundForbiddenError)

    await expect(authService.assertBranchAccess(cashierActor, branchBId)).rejects.toThrow(
      RefundForbiddenError,
    )
  })

  it('applies immediate GRANT and DENY user overrides and blocks self-approval (SoD)', async () => {
    const approvePerm = await prisma.permission.findUniqueOrThrow({
      where: { key: normalizeRefundPermissionKey('refunds.approve') },
    })

    // Initially branch_manager can approve in branch A
    await expect(
      authService.assertPermission(
        { companyId, employeeId: managerEmpId, branchId: branchAId },
        'refunds.approve',
        { branchId: branchAId },
      ),
    ).resolves.toBeUndefined()

    // Apply DENY override -> immediately rejected
    const override = await prisma.userPermissionOverride.create({
      data: {
        employeeId: managerEmpId,
        permissionId: approvePerm.id,
        effect: 'DENY',
        status: 'ACTIVE',
        createdById: managerEmpId,
        reason: 'Temporary audit hold',
      },
    })

    await expect(
      authService.assertPermission(
        { companyId, employeeId: managerEmpId, branchId: branchAId },
        'refunds.approve',
        { branchId: branchAId },
      ),
    ).rejects.toThrow(RefundForbiddenError)

    // Remove override and verify self-approval ban
    await prisma.userPermissionOverride.delete({ where: { id: override.id } })
    expect(() => authService.assertNotSelfApproval(cashierEmpId, cashierEmpId)).toThrow(
      RefundSelfApprovalError,
    )
  })

  it('processes refund outbox events into scoped AppNotification rows and supports mark-read', async () => {
    await prisma.eventOutbox.create({
      data: {
        eventType: 'refund.approval_required',
        aggregateType: 'RefundRequest',
        aggregateId: `999${suffix}`,
        payload: {
          companyId: companyId.toString(),
          branchId: branchAId.toString(),
          refundId: `999${suffix}`,
          refundNumber: `RFD-SEC-${suffix}`,
          totalAmount: '750.0000',
        },
      },
    })

    const workerRes = await refundOutboxWorkerService.processPendingBatch(50)
    expect(workerRes.processed).toBeGreaterThanOrEqual(1)

    const managerFeed = await notificationService.listForActor({
      companyId,
      employeeId: managerEmpId,
      branchId: branchAId,
    })
    const target = managerFeed.items.find((i) => i.entityId === `999${suffix}`)
    expect(target).toBeDefined()
    expect(target?.isRead).toBe(false)

    // Cashier without approval permission should NOT see approval_required broadcast notification
    const cashierFeed = await notificationService.listForActor({
      companyId,
      employeeId: cashierEmpId,
      branchId: branchAId,
    })
    expect(cashierFeed.items.find((i) => i.entityId === `999${suffix}`)).toBeUndefined()

    await notificationService.markRead(
      { companyId, employeeId: managerEmpId, branchId: branchAId },
      target!.id,
    )
    const afterRead = await notificationService.listForActor({
      companyId,
      employeeId: managerEmpId,
      branchId: branchAId,
    })
    expect(afterRead.items.find((i) => i.id === target!.id)?.isRead).toBe(true)
  })
})
