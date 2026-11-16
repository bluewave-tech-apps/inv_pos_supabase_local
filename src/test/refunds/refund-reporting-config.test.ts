/**
 * Dashboard KPIs, 15 Scoped Reports (with Branch Isolation & Financial Reconciliation),
 * and Policy/Reason Configuration CRUD Tests (T062)
 */

import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { refundService } from '@/modules/refunds/services/refund.service'
import { RefundForbiddenError } from '@/modules/refunds/services/refund-authorization.service'
import { refundApprovalService } from '@/modules/refunds/services/refund-approval.service'
import { refundPaymentService } from '@/modules/refunds/services/refund-payment.service'
import { refundPolicyService } from '@/modules/refunds/services/refund-policy.service'
import { refundReportingService } from '@/modules/refunds/services/refund-reporting.service'

describe('Refund Dashboard KPIs, 15 Scoped Reports & Config CRUD (US8)', () => {
  const suffix = Date.now().toString().slice(-6)

  let companyId: bigint
  let branchAId: bigint
  let branchBId: bigint
  let warehouseAId: bigint
  let warehouseBId: bigint
  let currencyId: number
  let uomId: bigint
  let productId: bigint
  let variantId: bigint
  let inventoryItemId: bigint
  let requesterAId: bigint
  let managerAId: bigint
  let adminId: bigint
  let salesInvoiceAId: bigint
  let salesItemAId: bigint
  let salesInvoiceBId: bigint
  let salesItemBId: bigint

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id
    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow()
    const currency = await prisma.currency.findFirstOrThrow()
    currencyId = currency.id
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } })
    uomId = uom.id
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } })

    const [brA, brB] = await Promise.all([
      prisma.branch.create({
        data: {
          companyId,
          branchTypeId: branchType.id,
          branchCode: `REP-BRA-${suffix}`,
          name: `Report Branch A ${suffix}`,
          isActive: true,
        },
      }),
      prisma.branch.create({
        data: {
          companyId,
          branchTypeId: branchType.id,
          branchCode: `REP-BRB-${suffix}`,
          name: `Report Branch B ${suffix}`,
          isActive: true,
        },
      }),
    ])
    branchAId = brA.id
    branchBId = brB.id

    const [whA, whB] = await Promise.all([
      prisma.warehouse.create({
        data: {
          branchId: branchAId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `REP-WHA-${suffix}`,
          name: `Report WH A ${suffix}`,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId: branchBId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `REP-WHB-${suffix}`,
          name: `Report WH B ${suffix}`,
        },
      }),
    ])
    warehouseAId = whA.id
    warehouseBId = whB.id

    const [reqA, mgrA, adm] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `REP-REQA-${suffix}`,
          firstName: 'BranchA',
          lastName: 'Cashier',
          email: `rep.reqa.${suffix}@test.local`,
          primaryBranchId: branchAId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `REP-MGRA-${suffix}`,
          firstName: 'BranchA',
          lastName: 'Manager',
          email: `rep.mgra.${suffix}@test.local`,
          primaryBranchId: branchAId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `REP-ADM-${suffix}`,
          firstName: 'Company',
          lastName: 'Admin',
          email: `rep.adm.${suffix}@test.local`,
          primaryBranchId: branchAId,
          status: 'ACTIVE',
        },
      }),
    ])
    requesterAId = reqA.id
    managerAId = mgrA.id
    adminId = adm.id

    const [cashierRole, storeMgrRole, adminRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { key: 'cashier' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'store_manager' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'super_admin' } }),
    ])

    await Promise.all([
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: requesterAId,
          roleId: cashierRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId: branchAId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: managerAId,
          roleId: storeMgrRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId: branchAId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: adminId,
          roleId: adminRole.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'COMPANY' }] },
        },
      }),
    ])

    // Grant reports permission explicitly to branch-scoped managerAId if store_manager doesn't include it, to test branch isolation
    const reportsPerm = await prisma.permission.findUniqueOrThrow({
      where: { key: 'refunds.reports.view' },
    })
    await prisma.userPermissionOverride.create({
      data: {
        employeeId: managerAId,
        permissionId: reportsPerm.id,
        effect: 'GRANT',
        scopeType: 'BRANCH',
        branchId: branchAId,
        status: 'ACTIVE',
        reason: 'Scoped Branch A report viewer',
        createdById: adminId,
      },
    })

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-REP-${suffix}`,
        name: `Report Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-REP-${suffix}`,
      },
    })
    productId = prod.id
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-REP-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-REP-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    variantId = variant.id
    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-REP-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    inventoryItemId = inv.id

    const [invA, invB] = await Promise.all([
      prisma.salesInvoice.create({
        data: {
          companyId,
          branchId: branchAId,
          warehouseId: warehouseAId,
          invoiceNumber: `INV-REPA-${suffix}`,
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
          cashierEmployeeId: requesterAId,
          lines: {
            create: [
              {
                inventoryItemId,
                warehouseId: warehouseAId,
                unitOfMeasureId: uomId,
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
      }),
      prisma.salesInvoice.create({
        data: {
          companyId,
          branchId: branchBId,
          warehouseId: warehouseBId,
          invoiceNumber: `INV-REPB-${suffix}`,
          status: 'POSTED',
          paymentStatus: 'PAID',
          invoiceDate: new Date(),
          currencyId,
          exchangeRate: '1.000000',
          subtotal: '500.0000',
          discountAmount: '0.0000',
          taxAmount: '0.0000',
          grandTotal: '500.0000',
          paidAmount: '500.0000',
          outstandingAmount: '0.0000',
          cashierEmployeeId: adminId,
          lines: {
            create: [
              {
                inventoryItemId,
                warehouseId: warehouseBId,
                unitOfMeasureId: uomId,
                quantity: '5.0000',
                returnedQuantity: '0.0000',
                unitPrice: '100.0000',
                discountAmount: '0.0000',
                taxAmount: '0.0000',
                lineTotal: '500.0000',
              },
            ],
          },
        },
        include: { lines: true },
      }),
    ])
    salesInvoiceAId = invA.id
    salesItemAId = invA.lines[0].id
    salesInvoiceBId = invB.id
    salesItemBId = invB.lines[0].id
  })

  it('upserts RefundReasons & RefundPolicies and enforces updated thresholds on new refunds', async () => {
    const reason = await refundPolicyService.upsertReason(companyId, {
      code: `REP_RSN_${suffix}`,
      nameEn: 'Wrong Size',
      nameAr: 'مقاس خاطئ',
      requiresApproval: false,
      requiresPhysicalReturn: false,
      requiresInspection: false,
      isActive: true,
    })
    expect(reason.code).toBe(`REP_RSN_${suffix}`)

    const policy = await refundPolicyService.upsertPolicy(companyId, adminId, {
      policyCode: `POL-REP-${suffix}`,
      nameEn: `Reporting Test Policy ${suffix}`,
      nameAr: `سياسة تقارير ${suffix}`,
      isDefault: false,
      isActive: true,
      rules: [
        {
          branchId: branchAId.toString(),
          maxReturnDays: 20,
          maxAmountWithoutApproval: '150.0000',
          approvalLevelsRequired: 1,
          allowSelfApproval: false,
          allowRefundWithoutInvoice: false,
          allowRefundWithoutReturn: true,
          requireReturnInspection: false,
          allowSplitRefundPayments: true,
          allowedPaymentMethods: ['CASH', 'CARD'],
          priority: 1,
          isActive: true,
        },
      ],
    })
    expect(policy?.rules).toHaveLength(1)
    expect(Number(policy?.rules[0].maxAmountWithoutApproval)).toBeCloseTo(150, 2)

    const reasons = await refundPolicyService.listReasons(companyId)
    expect(reasons.some((r) => r.code === `REP_RSN_${suffix}`)).toBe(true)

    const policies = await refundPolicyService.listPolicies(companyId)
    expect(policies.some((p) => p.policyCode === `POL-REP-${suffix}`)).toBe(true)

    // Verify policy allows 100.00 (<= 150) auto-approval but forces 200.00 (> 150) into PENDING_APPROVAL
    const reqActor = { employeeId: requesterAId, companyId }
    const admActor = { employeeId: adminId, companyId }

    const autoApproved = await refundService.createRefundRequest(reqActor, {
      branchId: branchAId.toString(),
      salesInvoiceId: salesInvoiceAId.toString(),
      refundType: 'PARTIAL_REFUND',
      refundSource: 'POS',
      reasonId: reason.id.toString(),
      submitImmediately: true,
      idempotencyKey: `rep-auto-${suffix}`,
      items: [
        {
          salesItemId: salesItemAId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '1.0000', // 100.00 <= 150
          condition: 'GOOD',
        },
      ],
    })
    expect(autoApproved.status).toBe('APPROVED')

    // Settle 100.00 via CASH on Branch A
    await refundPaymentService.initiatePayment(admActor, autoApproved.id, {
      executeSynchronously: true,
      payments: [
        {
          paymentMethod: 'CASH',
          amount: '100.0000',
          idempotencyKey: `rep-pay-a-${suffix}`,
        },
      ],
    })

    // Also create a 200.00 refund on Branch A requiring approval -> left in PENDING_APPROVAL
    const pendingReq = await refundService.createRefundRequest(reqActor, {
      branchId: branchAId.toString(),
      salesInvoiceId: salesInvoiceAId.toString(),
      refundType: 'DEFECTIVE_RETURN',
      refundSource: 'MANAGEMENT',
      reasonId: reason.id.toString(),
      submitImmediately: true,
      idempotencyKey: `rep-pend-${suffix}`,
      items: [
        {
          salesItemId: salesItemAId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '2.0000', // 200.00 > 150
          condition: 'DEFECTIVE',
        },
      ],
    })
    expect(pendingReq.status).toBe('PENDING_APPROVAL')

    // Create a refund on Branch B (100.00) so branch isolation can verify Manager A cannot see Branch B
    const brBReq = await refundService.createRefundRequest(admActor, {
      branchId: branchBId.toString(),
      salesInvoiceId: salesInvoiceBId.toString(),
      refundType: 'PARTIAL_REFUND',
      refundSource: 'POS',
      reasonId: reason.id.toString(),
      submitImmediately: true,
      idempotencyKey: `rep-brb-${suffix}`,
      items: [
        {
          salesItemId: salesItemBId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '1.0000',
          condition: 'GOOD',
        },
      ],
    })
    expect(brBReq.branchId).toBe(branchBId.toString())
  })

  it('generates Dashboard KPIs and all 15 scoped reports with strict branch isolation and PaymentTransaction reconciliation', async () => {
    const mgrAActor = { employeeId: managerAId, companyId }
    const admActor = { employeeId: adminId, companyId }

    // Branch-scoped Manager A queries dashboard without explicit branchId -> auto-scoped to Branch A only
    const dashA = await refundReportingService.getDashboardSummary(mgrAActor)
    expect(dashA.refundCount).toBe(2) // autoApproved (100) + pendingReq (200) ONLY
    expect(Number(dashA.totalSettledAmount)).toBeCloseTo(100, 2)
    expect(Number(dashA.totalSalesVolume)).toBeCloseTo(1000, 2)
    expect(Number(dashA.refundRatePercent)).toBeCloseTo(10, 1) // 100 / 1000 = 10%
    expect(dashA.pendingApprovals).toBe(1)
    expect(dashA.byBranch).toHaveLength(1)
    expect(dashA.byBranch[0].branchId).toBe(branchAId.toString())

    // Manager A attempting to filter by Branch B must be rejected cleanly
    await expect(
      refundReportingService.getDashboardSummary(mgrAActor, { branchId: branchBId.toString() }),
    ).rejects.toThrowError(RefundForbiddenError)

    await expect(
      refundReportingService.getReport(mgrAActor, {
        reportType: 'BY_BRANCH',
        branchId: branchBId.toString(),
      }),
    ).rejects.toThrowError(RefundForbiddenError)

    // Verify all 15 reports + SUMMARY run cleanly and reconcile totals
    const reportTypes = [
      'SUMMARY',
      'BY_DATE',
      'BY_BRANCH',
      'BY_TERMINAL',
      'BY_EMPLOYEE',
      'BY_CHANNEL',
      'BY_PAYMENT_METHOD',
      'BY_REASON',
      'REFUND_RATE',
      'BY_PRODUCT_VARIANT',
      'DAMAGED_DEFECTIVE',
      'PENDING_RETURNS',
      'PENDING_APPROVALS',
      'FAILED_PAYMENTS',
      'WITHOUT_PHYSICAL_RETURN',
      'BY_INVOICE',
    ] as const

    for (const reportType of reportTypes) {
      const rep = await refundReportingService.getReport(mgrAActor, { reportType })
      expect(rep.reportType).toBe(reportType)
      expect(rep.columns.length).toBeGreaterThan(0)
      if (reportType === 'BY_BRANCH') {
        expect(rep.rows).toHaveLength(1)
        expect(Number(rep.totals.settledAmount)).toBeCloseTo(100, 2)
      }
      if (reportType === 'BY_PAYMENT_METHOD') {
        expect(rep.rows.some((r) => r.key === 'CASH')).toBe(true)
        expect(Number(rep.totals.settledAmount)).toBeCloseTo(100, 2)
      }
      if (reportType === 'DAMAGED_DEFECTIVE') {
        expect(rep.rows).toHaveLength(1)
      }
      if (reportType === 'PENDING_APPROVALS') {
        expect(rep.rows).toHaveLength(1)
      }
    }

    // Admin sees both Branch A & Branch B
    const adminByBranch = await refundReportingService.getReport(admActor, {
      reportType: 'BY_BRANCH',
    })
    expect(adminByBranch.rows.some((r) => r.key === branchBId.toString())).toBe(true)
  })
})
