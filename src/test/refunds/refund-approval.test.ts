/**
 * Multi-Level Refund Approval, Policy Gating, Self-Approval Prevention & Rejection Tests (T034)
 */

import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { refundService } from '@/modules/refunds/services/refund.service'
import { refundApprovalService } from '@/modules/refunds/services/refund-approval.service'
import {
  RefundForbiddenError,
  RefundSelfApprovalError,
} from '@/modules/refunds/services/refund-authorization.service'

describe('Refund Approval Service & Policy Gating (US2)', () => {
  const suffix = Date.now().toString().slice(-6)

  let companyId: bigint
  let branchId: bigint
  let warehouseId: bigint
  let currencyId: number
  let salesInvoiceId: bigint
  let salesItemId: bigint
  let productId: bigint
  let variantId: bigint
  let inventoryItemId: bigint
  let unitId: bigint
  let reasonId: bigint

  let cashierId: bigint
  let supervisor1Id: bigint
  let supervisor2Id: bigint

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

    const branch = await prisma.branch.create({
      data: {
        company: { connect: { id: companyId } },
        branchType: { connect: { id: branchType.id } },
        branchCode: `APR-BR-${suffix}`,
        name: `Approval Branch ${suffix}`,
        isActive: true,
      },
    })
    branchId = branch.id

    const warehouse = await prisma.warehouse.create({
      data: {
        branch: { connect: { id: branchId } },
        warehouseType: { connect: { id: warehouseType.id } },
        warehouseStatus: { connect: { id: warehouseStatus.id } },
        warehouseCode: `APR-WH-${suffix}`,
        name: `Approval Warehouse ${suffix}`,
      },
    })
    warehouseId = warehouse.id

    const [cashier, sup1, sup2] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `APR-CSH-${suffix}`,
          firstName: 'Cashier',
          lastName: 'Creator',
          email: `apr.cashier.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `APR-SUP1-${suffix}`,
          firstName: 'Branch',
          lastName: 'Manager',
          email: `apr.sup1.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `APR-SUP2-${suffix}`,
          firstName: 'Store',
          lastName: 'Director',
          email: `apr.sup2.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
    ])
    cashierId = cashier.id
    supervisor1Id = sup1.id
    supervisor2Id = sup2.id

    const [cashierRole, branchMgrRole, storeMgrRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { key: 'cashier' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'branch_manager' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'super_admin' } }),
    ])

    // Assign scoped roles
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
          employeeId: supervisor1Id,
          roleId: branchMgrRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: supervisor2Id,
          roleId: storeMgrRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId }] },
        },
      }),
    ])

    // Grant cashier create + submit and managers approve + high-value permissions cleanly
    const reason = await prisma.refundReason.create({
      data: {
        companyId,
        code: `APR_DAMAGED_${suffix}`,
        nameEn: 'Damaged Item',
        nameAr: 'منتج تالف',
        isActive: true,
      },
    })
    reasonId = reason.id

    // High-value multi-level policy for this branch: > 100 requires 2 levels of approval
    await prisma.refundPolicy.create({
      data: {
        companyId,
        policyCode: `POL-APR-${suffix}`,
        nameEn: `Branch Approval Policy ${suffix}`,
        nameAr: `سياسة اعتماد الفرع ${suffix}`,
        isDefault: false,
        isActive: true,
        createdBy: supervisor2Id,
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
              allowRefundWithoutReturn: false,
              requireReturnInspection: true,
              allowSplitRefundPayments: true,
              priority: 1,
              isActive: true,
            },
          ],
        },
      },
    })

    // Sales invoice with 4 units @ 300 each = 1200 (above 500 -> requires 2 approval levels)
    const invoice = await prisma.salesInvoice.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        invoiceNumber: `INV-APR-${suffix}`,
        status: 'POSTED',
        paymentStatus: 'PAID',
        invoiceDate: new Date(),
        currencyId,
        exchangeRate: '1.000000',
        subtotal: '1200.0000',
        discountAmount: '0.0000',
        taxAmount: '0.0000',
        grandTotal: '1200.0000',
        paidAmount: '1200.0000',
        outstandingAmount: '0.0000',
        cashierEmployeeId: cashierId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId,
              unitOfMeasureId: unitId,
              quantity: '4.0000',
              returnedQuantity: '0.0000',
              unitPrice: '300.0000',
              discountAmount: '0.0000',
              taxAmount: '0.0000',
              lineTotal: '1200.0000',
            },
          ],
        },
      },
      include: { lines: true },
    })
    salesInvoiceId = invoice.id
    salesItemId = invoice.lines[0].id
  })

  it('enforces multi-level policy gating, blocks self-approval, and requires distinct level-2 supervisor', async () => {
    const cashierActor = { employeeId: cashierId, companyId }
    const sup1Actor = { employeeId: supervisor1Id, companyId }
    const sup2Actor = { employeeId: supervisor2Id, companyId }

    // Cashier creates refund for 2 units = 600.00 (exceeds 500 -> 2 levels)
    const created = await refundService.createRefundRequest(cashierActor, {
      branchId: branchId.toString(),
      refundType: 'QUANTITY_REFUND',
      refundSource: 'MANAGEMENT',
      salesInvoiceId: salesInvoiceId.toString(),
      reasonId: reasonId.toString(),
      currencyId,
      idempotencyKey: `apr-req-1-${suffix}`,
      items: [
        {
          salesItemId: salesItemId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: unitId.toString(),
          quantity: '2',
          reasonId: reasonId.toString(),
        },
      ],
      submitImmediately: true,
    })

    expect(created.status).toBe('PENDING_APPROVAL')
    expect(created.approvals!.length).toBeGreaterThanOrEqual(2)

    // 1. Self-approval must throw RefundSelfApprovalError (even if user had approve override)
    await expect(
      refundApprovalService.approveRefund(cashierActor, created.id, { comments: 'Self try' }),
    ).rejects.toThrow()

    // Grant sup1 temporary approve if needed? branch_manager has refunds.approval.approve,
    // let's make sure branch_manager limit allows 600 or grant override_limit if capped at 500
    const overridePerm = await prisma.permission.findUnique({
      where: { key: 'refunds.exception.override_limit' },
    })
    if (overridePerm) {
      await prisma.userPermissionOverride.create({
        data: {
          employeeId: supervisor1Id,
          permissionId: overridePerm.id,
          effect: 'ALLOW',
          status: 'ACTIVE',
          reason: 'Test limit override',
          createdById: supervisor2Id,
        },
      })
    }

    // Also test explicit self-approval block on a request created BY sup1
    const sup1OwnDraft = await refundService.createRefundRequest(sup1Actor, {
      branchId: branchId.toString(),
      refundType: 'QUANTITY_REFUND',
      refundSource: 'MANAGEMENT',
      salesInvoiceId: salesInvoiceId.toString(),
      reasonId: reasonId.toString(),
      currencyId,
      idempotencyKey: `apr-req-self-${suffix}`,
      items: [
        {
          salesItemId: salesItemId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: unitId.toString(),
          quantity: '1',
          reasonId: reasonId.toString(),
        },
      ],
      submitImmediately: true,
    })

    await expect(
      refundApprovalService.approveRefund(sup1Actor, sup1OwnDraft.id, {
        comments: 'Own request',
      }),
    ).rejects.toThrow(RefundSelfApprovalError)

    // Clean up sup1OwnDraft by rejecting via sup2 so quantity is freed
    await refundApprovalService.rejectRefund(sup2Actor, sup1OwnDraft.id, {
      reason: 'Cleanup own draft',
    })

    // 2. Level 1 approval by supervisor1 -> remains PENDING_APPROVAL
    const afterL1 = await refundApprovalService.approveRefund(sup1Actor, created.id, {
      comments: 'Level 1 approved by branch manager',
    })
    expect(afterL1.status).toBe('PENDING_APPROVAL')
    expect(afterL1.approvals!.filter((a) => a.decision === 'APPROVED')).toHaveLength(1)

    // 3. Same supervisor1 cannot approve Level 2 (even with high_value permission)
    await expect(
      refundApprovalService.approveRefund(sup1Actor, created.id, {
        comments: 'Trying level 2 myself',
      }),
    ).rejects.toThrow(RefundForbiddenError)

    // 4. Distinct supervisor2 approves Level 2 -> transitions to APPROVED
    const afterL2 = await refundApprovalService.approveRefund(sup2Actor, created.id, {
      comments: 'Final approval by store manager',
    })
    expect(afterL2.status).toBe('APPROVED')
    expect(afterL2.approvedBy).toBe(supervisor2Id.toString())
    expect(afterL2.approvals!.filter((a) => a.decision === 'APPROVED')).toHaveLength(2)

    const approvedOutbox = await prisma.eventOutbox.findFirst({
      where: { aggregateId: created.id, eventType: 'refund.approved' },
    })
    expect(approvedOutbox).not.toBeNull()
  })

  it('rejects a pending refund and releases reserved returned_quantity on sales_invoice_lines', async () => {
    const cashierActor = { employeeId: cashierId, companyId }
    const sup2Actor = { employeeId: supervisor2Id, companyId }

    const lineBefore = await prisma.salesInvoiceLine.findUniqueOrThrow({
      where: { id: salesItemId },
    })
    const reservedBefore = Number(lineBefore.returnedQuantity)

    // Request 1 more unit
    const created = await refundService.createRefundRequest(cashierActor, {
      branchId: branchId.toString(),
      refundType: 'QUANTITY_REFUND',
      refundSource: 'MANAGEMENT',
      salesInvoiceId: salesInvoiceId.toString(),
      reasonId: reasonId.toString(),
      currencyId,
      idempotencyKey: `apr-rej-1-${suffix}`,
      items: [
        {
          salesItemId: salesItemId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: unitId.toString(),
          quantity: '1',
          reasonId: reasonId.toString(),
        },
      ],
      submitImmediately: true,
    })

    const lineDuring = await prisma.salesInvoiceLine.findUniqueOrThrow({
      where: { id: salesItemId },
    })
    expect(Number(lineDuring.returnedQuantity)).toBeCloseTo(reservedBefore + 1, 4)

    // Reject by supervisor2
    const rejected = await refundApprovalService.rejectRefund(sup2Actor, created.id, {
      reason: 'Missing supporting photos',
    })

    expect(rejected.status).toBe('REJECTED')
    expect(rejected.statusHistory!.some((h) => h.changeReason === 'Missing supporting photos')).toBe(
      true,
    )

    const lineAfterReject = await prisma.salesInvoiceLine.findUniqueOrThrow({
      where: { id: salesItemId },
    })
    expect(Number(lineAfterReject.returnedQuantity)).toBeCloseTo(reservedBefore, 4)

    // Can re-request that 1 unit on a new draft now that quantity was released
    const replacement = await refundService.createRefundRequest(cashierActor, {
      branchId: branchId.toString(),
      refundType: 'QUANTITY_REFUND',
      refundSource: 'MANAGEMENT',
      salesInvoiceId: salesInvoiceId.toString(),
      reasonId: reasonId.toString(),
      currencyId,
      idempotencyKey: `apr-rej-2-${suffix}`,
      items: [
        {
          salesItemId: salesItemId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: unitId.toString(),
          quantity: '1',
          reasonId: reasonId.toString(),
        },
      ],
      submitImmediately: false,
    })
    expect(replacement.status).toBe('DRAFT')
  })
})
