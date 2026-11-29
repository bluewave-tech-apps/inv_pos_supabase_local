/**
 * Unit & Integration Tests for:
 *  - Refund Reason validation (required on submit, active check, physical return conflict)
 *  - Permission-filtered multi-level Eligible Approver lookup
 *  - Assigned Approver persistence, outbox notification routing, and strict enforcement
 */

import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { CreateRefundRequestSchema } from '@/modules/refunds/schemas/refund.schema'
import { refundApprovalService } from '@/modules/refunds/services/refund-approval.service'
import {
  refundAuthorizationService,
  RefundForbiddenError,
} from '@/modules/refunds/services/refund-authorization.service'
import { refundOutboxWorkerService } from '@/modules/refunds/services/refund-outbox-worker.service'
import { RefundPolicyViolationError } from '@/modules/refunds/services/refund-policy.service'
import {
  refundService,
  RefundValidationError,
} from '@/modules/refunds/services/refund.service'

describe('Refund Reason Validation & Permission-Filtered Approver Assignment', () => {
  const suffix = Date.now().toString().slice(-6)

  let companyId: bigint
  let branchId: bigint
  let otherBranchId: bigint
  let warehouseId: bigint
  let currencyId: number
  let salesInvoiceId: bigint
  let salesItemId: bigint
  let productId: bigint
  let variantId: bigint
  let inventoryItemId: bigint
  let unitId: bigint

  let activeReturnReasonId: bigint
  let inactiveReasonId: bigint

  let cashierId: bigint
  let branchManager1Id: bigint
  let branchManager2Id: bigint
  let otherBranchManagerId: bigint
  let superAdminId: bigint

  beforeAll(async () => {
    const invItem = await prisma.inventoryItem.findFirstOrThrow({
      include: { productVariant: { include: { product: true } } },
    })
    companyId = invItem.companyId
    inventoryItemId = invItem.id
    variantId = invItem.productVariantId
    productId = invItem.productVariant.productId
    unitId = invItem.stockUomId

    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow()
    const currency = await prisma.currency.findFirstOrThrow()
    currencyId = currency.id

    const [branch, otherBranch] = await Promise.all([
      prisma.branch.create({
        data: {
          company: { connect: { id: companyId } },
          branchType: { connect: { id: branchType.id } },
          branchCode: `RAA-BR1-${suffix}`,
          name: `Reason Approver Branch 1 ${suffix}`,
          isActive: true,
        },
      }),
      prisma.branch.create({
        data: {
          company: { connect: { id: companyId } },
          branchType: { connect: { id: branchType.id } },
          branchCode: `RAA-BR2-${suffix}`,
          name: `Reason Approver Branch 2 ${suffix}`,
          isActive: true,
        },
      }),
    ])
    branchId = branch.id
    otherBranchId = otherBranch.id

    const warehouse = await prisma.warehouse.create({
      data: {
        branch: { connect: { id: branchId } },
        warehouseType: { connect: { id: warehouseType.id } },
        warehouseStatus: { connect: { id: warehouseStatus.id } },
        warehouseCode: `RAA-WH-${suffix}`,
        name: `Reason Approver WH ${suffix}`,
      },
    })
    warehouseId = warehouse.id

    const [cashier, mgr1, mgr2, otherMgr, admin] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `RAA-CSH-${suffix}`,
          firstName: 'Cashier',
          lastName: 'User',
          email: `raa.cashier.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `RAA-MGR1-${suffix}`,
          firstName: 'Branch',
          lastName: 'ManagerOne',
          email: `raa.mgr1.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `RAA-MGR2-${suffix}`,
          firstName: 'Branch',
          lastName: 'ManagerTwo',
          email: `raa.mgr2.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `RAA-OTHR-${suffix}`,
          firstName: 'OtherBranch',
          lastName: 'Manager',
          email: `raa.othermgr.${suffix}@test.local`,
          primaryBranch: { connect: { id: otherBranchId } },
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `RAA-ADM-${suffix}`,
          firstName: 'Super',
          lastName: 'Admin',
          email: `raa.admin.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
    ])

    cashierId = cashier.id
    branchManager1Id = mgr1.id
    branchManager2Id = mgr2.id
    otherBranchManagerId = otherMgr.id
    superAdminId = admin.id

    const [cashierRole, branchMgrRole, superAdminRole, highValPerm] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { key: 'cashier' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'branch_manager' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'super_admin' } }),
      prisma.permission.findUnique({ where: { key: 'refunds.approval.approve_high_value' } }),
    ])

    await Promise.all([
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: cashierId,
          roleId: cashierRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: branchManager1Id,
          roleId: branchMgrRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: branchManager2Id,
          roleId: branchMgrRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: otherBranchManagerId,
          roleId: branchMgrRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId: otherBranchId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: superAdminId,
          roleId: superAdminRole.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
        },
      }),
    ])

    if (highValPerm) {
      await prisma.userPermissionOverride.create({
        data: {
          employee: { connect: { id: branchManager2Id } },
          permission: { connect: { id: highValPerm.id } },
          effect: 'GRANT',
          scopeType: 'BRANCH',
          branch: { connect: { id: branchId } },
          status: 'ACTIVE',
          reason: 'Test level-2 senior approver grant',
          createdBy: { connect: { id: superAdminId } },
        },
      })
    }

    const [activeReason, inactiveReason] = await Promise.all([
      prisma.refundReason.create({
        data: {
          companyId,
          code: `RAA_ACTIVE_${suffix}`,
          nameEn: 'Damaged Product',
          nameAr: 'منتج تالف',
          requiresApproval: true,
          requiresPhysicalReturn: true,
          requiresInspection: true,
          isActive: true,
        },
      }),
      prisma.refundReason.create({
        data: {
          companyId,
          code: `RAA_INACTIVE_${suffix}`,
          nameEn: 'Retired Reason',
          nameAr: 'سبب متوقف',
          requiresApproval: false,
          requiresPhysicalReturn: true,
          requiresInspection: false,
          isActive: false,
        },
      }),
    ])
    activeReturnReasonId = activeReason.id
    inactiveReasonId = inactiveReason.id

    // Policy for branchId: 2 approval levels when approval is required
    await prisma.refundPolicy.create({
      data: {
        companyId,
        policyCode: `POL-RAA-${suffix}`,
        nameEn: `RAA Policy ${suffix}`,
        nameAr: `سياسة ${suffix}`,
        isDefault: false,
        isActive: true,
        createdBy: superAdminId,
        rules: {
          create: [
            {
              companyId,
              branchId,
              maxReturnDays: 14,
              maxAmountWithoutApproval: '100.0000',
              approvalLevelsRequired: 2,
              allowSelfApproval: false,
              allowRefundWithoutInvoice: false,
              allowRefundWithoutReturn: true,
              requireReturnInspection: true,
              allowSplitRefundPayments: true,
              priority: 1,
              isActive: true,
            },
          ],
        },
      },
    })

    const invoice = await prisma.salesInvoice.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        invoiceNumber: `INV-RAA-${suffix}`,
        status: 'POSTED',
        paymentStatus: 'PAID',
        invoiceDate: new Date(),
        currencyId,
        exchangeRate: '1.000000',
        subtotal: '1000.0000',
        discountAmount: '0.0000',
        taxAmount: '0.0000',
        grandTotal: '1000.0000',
        paidAmount: '1000.0000',
        outstandingAmount: '0.0000',
        cashierEmployeeId: cashierId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId,
              unitOfMeasureId: unitId,
              quantity: '10.0000',
              returnedQuantity: '0.0000',
              unitPrice: '100.0000',
              discountAmount: '0.0000',
              taxAmount: '0.0000',
              lineTotal: '1000.0000',
            },
          ],
        },
      },
      include: { lines: true },
    })
    salesInvoiceId = invoice.id
    salesItemId = invoice.lines[0].id
  })

  it('validates CreateRefundRequestSchema: reason required on submit, optional on draft, distinct approvers', () => {
    const baseItem = {
      salesItemId: salesItemId.toString(),
      productId: productId.toString(),
      variantId: variantId.toString(),
      inventoryItemId: inventoryItemId.toString(),
      unitId: unitId.toString(),
      quantity: '1',
    }

    // Draft without reasonId passes schema
    const draftParse = CreateRefundRequestSchema.safeParse({
      salesInvoiceId: salesInvoiceId.toString(),
      branchId: branchId.toString(),
      refundSource: 'MANAGEMENT',
      refundType: 'PARTIAL_REFUND',
      reasonId: '',
      submitImmediately: false,
      idempotencyKey: `schema-draft-${suffix}`,
      items: [baseItem],
    })
    expect(draftParse.success).toBe(true)

    // Submit without reasonId fails schema
    const submitNoReason = CreateRefundRequestSchema.safeParse({
      salesInvoiceId: salesInvoiceId.toString(),
      branchId: branchId.toString(),
      refundSource: 'MANAGEMENT',
      refundType: 'PARTIAL_REFUND',
      reasonId: '',
      submitImmediately: true,
      idempotencyKey: `schema-sub-${suffix}`,
      items: [baseItem],
    })
    expect(submitNoReason.success).toBe(false)

    // Duplicate approver across levels fails schema
    const dupApprover = CreateRefundRequestSchema.safeParse({
      salesInvoiceId: salesInvoiceId.toString(),
      branchId: branchId.toString(),
      refundSource: 'MANAGEMENT',
      refundType: 'PARTIAL_REFUND',
      reasonId: activeReturnReasonId.toString(),
      submitImmediately: true,
      idempotencyKey: `schema-dup-${suffix}`,
      assignedApprovers: [
        { approvalLevel: 1, approverEmployeeId: branchManager1Id.toString() },
        { approvalLevel: 2, approverEmployeeId: branchManager1Id.toString() },
      ],
      items: [baseItem],
    })
    expect(dupApprover.success).toBe(false)
  })

  it('rejects inactive refund reason and blocks REFUND_WITHOUT_RETURN when reason requires physical return', async () => {
    const cashierActor = { employeeId: cashierId, companyId }
    const mgrActor = { employeeId: branchManager1Id, companyId }

    await expect(
      refundService.createRefundRequest(cashierActor, {
        salesInvoiceId: salesInvoiceId.toString(),
        branchId: branchId.toString(),
        refundSource: 'MANAGEMENT',
        refundType: 'PARTIAL_REFUND',
        reasonId: inactiveReasonId.toString(),
        submitImmediately: false,
        idempotencyKey: `inactive-rsn-${suffix}`,
        items: [
          {
            salesItemId: salesItemId.toString(),
            productId: productId.toString(),
            variantId: variantId.toString(),
            inventoryItemId: inventoryItemId.toString(),
            unitId: unitId.toString(),
            quantity: '1',
          },
        ],
      }),
    ).rejects.toThrow(RefundValidationError)

    // Reason requires physical return -> REFUND_WITHOUT_RETURN blocked unless policy override is applied
    await expect(
      refundService.createRefundRequest(mgrActor, {
        salesInvoiceId: salesInvoiceId.toString(),
        branchId: branchId.toString(),
        refundSource: 'MANAGEMENT',
        refundType: 'REFUND_WITHOUT_RETURN',
        reasonId: activeReturnReasonId.toString(),
        submitImmediately: false,
        idempotencyKey: `conflict-rwr-${suffix}`,
        items: [
          {
            salesItemId: salesItemId.toString(),
            productId: productId.toString(),
            variantId: variantId.toString(),
            inventoryItemId: inventoryItemId.toString(),
            unitId: unitId.toString(),
            quantity: '1',
          },
        ],
      }),
    ).rejects.toThrow(RefundPolicyViolationError)
  })

  it('filters eligible approvers by branch scope, permissions, monetary limit, and SoD', async () => {
    const cashierActor = { employeeId: cashierId, companyId }
    const eligible = await refundAuthorizationService.listEligibleApprovers(cashierActor, {
      branchId,
      totalAmount: '200.0000',
      refundType: 'PARTIAL_REFUND',
      isWithoutInvoice: false,
      hasPolicyOverride: false,
      approvalLevelsRequired: 2,
    })

    const ids = eligible.map((e) => e.employeeId)
    // Cashier (self) excluded by SoD
    expect(ids).not.toContain(cashierId.toString())
    // Other branch manager excluded by branch scope
    expect(ids).not.toContain(otherBranchManagerId.toString())
    // Branch managers in branchId & superAdmin included
    expect(ids).toContain(branchManager1Id.toString())
    expect(ids).toContain(branchManager2Id.toString())
    expect(ids).toContain(superAdminId.toString())

    // Level 2 requires approve_high_value (granted to branchManager2Id & superAdminId)
    const mgr2Entry = eligible.find((e) => e.employeeId === branchManager2Id.toString())
    expect(mgr2Entry?.eligibleForLevels).toContain(2)

    // Exception permission check: override_policy requires refunds.approval.override_policy
    const overrideEligible = await refundAuthorizationService.listEligibleApprovers(
      cashierActor,
      {
        branchId,
        totalAmount: '200.0000',
        refundType: 'PARTIAL_REFUND',
        isWithoutInvoice: false,
        hasPolicyOverride: true,
        approvalLevelsRequired: 1,
      },
    )
    expect(overrideEligible.some((e) => e.employeeId === superAdminId.toString())).toBe(true)
  })

  it('persists assigned approvers, routes targeted notifications, and enforces assigned approver on approval', async () => {
    const cashierActor = { employeeId: cashierId, companyId }
    const mgr1Actor = { employeeId: branchManager1Id, companyId }
    const mgr2Actor = { employeeId: branchManager2Id, companyId }

    const created = await refundService.createRefundRequest(
      cashierActor,
      {
        salesInvoiceId: salesInvoiceId.toString(),
        branchId: branchId.toString(),
        refundSource: 'MANAGEMENT',
        refundType: 'PARTIAL_REFUND',
        reasonId: activeReturnReasonId.toString(),
        submitImmediately: true,
        idempotencyKey: `assigned-flow-${suffix}`,
        assignedApprovers: [
          { approvalLevel: 1, approverEmployeeId: branchManager1Id.toString() },
          { approvalLevel: 2, approverEmployeeId: branchManager2Id.toString() },
        ],
        items: [
          {
            salesItemId: salesItemId.toString(),
            productId: productId.toString(),
            variantId: variantId.toString(),
            inventoryItemId: inventoryItemId.toString(),
            unitId: unitId.toString(),
            quantity: '2',
            reasonId: activeReturnReasonId.toString(),
          },
        ],
      },
      { requireAssignedApprovers: true },
    )

    expect(created.status).toBe('PENDING_APPROVAL')
    expect(created.approvals).toHaveLength(2)
    expect(created.approvals![0].assignedApproverId).toBe(branchManager1Id.toString())
    expect(created.approvals![1].assignedApproverId).toBe(branchManager2Id.toString())

    // Outbox worker should emit a targeted AppNotification to Level 1 assigned approver
    await refundOutboxWorkerService.processPendingBatch(50)
    const level1Notif = await prisma.appNotification.findFirst({
      where: {
        entityId: created.id,
        eventType: 'refund.approval_required',
        recipientEmployeeId: branchManager1Id,
      },
    })
    expect(level1Notif).not.toBeNull()

    // Manager 2 (not assigned to Level 1) cannot approve Level 1
    await expect(
      refundApprovalService.approveRefund(mgr2Actor, created.id, { comments: 'Jumping queue' }),
    ).rejects.toThrow(RefundForbiddenError)

    // Manager 1 (assigned to Level 1) approves Level 1 -> advances to Level 2 pending
    const afterLvl1 = await refundApprovalService.approveRefund(mgr1Actor, created.id, {
      comments: 'Level 1 approved',
    })
    expect(afterLvl1.status).toBe('PENDING_APPROVAL')

    // Process outbox -> Level 2 notification targeted to branchManager2Id
    await refundOutboxWorkerService.processPendingBatch(50)
    const level2Notif = await prisma.appNotification.findFirst({
      where: {
        entityId: created.id,
        eventType: 'refund.approval_required',
        recipientEmployeeId: branchManager2Id,
      },
    })
    expect(level2Notif).not.toBeNull()

    // Manager 2 (assigned to Level 2) approves Level 2 -> APPROVED
    const finalApproved = await refundApprovalService.approveRefund(mgr2Actor, created.id, {
      comments: 'Level 2 final approval',
    })
    expect(finalApproved.status).toBe('APPROVED')
  })
})
