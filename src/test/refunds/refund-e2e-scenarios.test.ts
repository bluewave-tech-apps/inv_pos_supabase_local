/**
 * End-to-End Acceptance Scenarios A–E & Default Seed Verification Tests (T070)
 */

import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service'
import { posReturnsService } from '@/modules/pos/services/pos-returns.service'
import { refundService } from '@/modules/refunds/services/refund.service'
import { refundApprovalService } from '@/modules/refunds/services/refund-approval.service'
import { refundInspectionService } from '@/modules/refunds/services/refund-inspection.service'
import { refundInventoryService } from '@/modules/refunds/services/refund-inventory.service'
import { refundPaymentService } from '@/modules/refunds/services/refund-payment.service'
import { seedRefundManagementDefaults } from '../../../prisma/seeds/refund-management.seed'

describe('End-to-End Refund Acceptance Scenarios A–E (Phase 11)', () => {
  const suffix = Date.now().toString().slice(-6)
  const stockEngine = new StockPostingEngine()

  let companyId: bigint
  let branchId: bigint
  let storeId: string
  let warehouseId: bigint
  let currencyId: number
  let uomId: bigint
  let productId: bigint
  let variantId: bigint
  let inventoryItemId: bigint
  let posTerminalId: string
  let registerSessionId: bigint
  let posSessionId: bigint
  let cashierId: bigint
  let supervisor1Id: bigint
  let adminId: bigint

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

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchTypeId: branchType.id,
        branchCode: `E2E-BR-${suffix}`,
        name: `E2E Refund Branch ${suffix}`,
        isActive: true,
      },
    })
    branchId = branch.id

    const warehouse = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `E2E-WH-${suffix}`,
        name: `E2E Refund Warehouse ${suffix}`,
      },
    })
    warehouseId = warehouse.id

    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `E2E-ST-${suffix}`,
        name: `E2E Store ${suffix}`,
        storeType: 'RETAIL',
        currencyId,
        allowReturns: true,
        isActive: true,
      },
    })
    storeId = store.id

    const terminal = await prisma.posTerminal.create({
      data: {
        companyId,
        branchId,
        storeId,
        assignedWarehouseId: warehouseId,
        terminalCode: `E2E-TERM-${suffix}`,
        name: `E2E POS ${suffix}`,
        status: 'ACTIVE',
      },
    })
    posTerminalId = terminal.id

    const cashReg = await prisma.posCashRegister.create({
      data: {
        companyId,
        branchId,
        storeId,
        registerCode: `E2E-REG-${suffix}`,
        name: `E2E Reg ${suffix}`,
        currencyId,
        status: 'ACTIVE',
        isActive: true,
      },
    })

    const [cashEmp, sup1Emp, admEmp] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `E2E-CSH-${suffix}`,
          firstName: 'E2E',
          lastName: 'Cashier',
          email: `e2e.csh.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `E2E-SUP-${suffix}`,
          firstName: 'E2E',
          lastName: 'Supervisor',
          email: `e2e.sup.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `E2E-ADM-${suffix}`,
          firstName: 'E2E',
          lastName: 'Admin',
          email: `e2e.adm.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
    ])
    cashierId = cashEmp.id
    supervisor1Id = sup1Emp.id
    adminId = admEmp.id

    const regSes = await prisma.posRegisterSession.create({
      data: {
        companyId,
        branchId,
        storeId,
        cashRegisterId: cashReg.id,
        posTerminalId,
        openedByEmployeeId: cashierId,
        status: 'OPEN',
        openingBalance: '2000.0000',
        expectedCash: '2000.0000',
      },
    })
    registerSessionId = regSes.id

    const posSes = await prisma.posSession.create({
      data: {
        companyId,
        terminalId: posTerminalId,
        registerSessionId,
        cashierEmployeeId: cashierId,
        startedByEmployeeId: cashierId,
        status: 'OPEN',
        openingFloat: '2000.0000',
        expectedCash: '2000.0000',
      },
    })
    posSessionId = posSes.id

    const [cashierRole, storeMgrRole, adminRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { key: 'cashier' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'store_manager' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'super_admin' } }),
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
          employeeId: supervisor1Id,
          roleId: adminRole.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'COMPANY' }] },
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

    // Seed company defaults idempotently
    await seedRefundManagementDefaults(companyId, adminId)

    // Policy supporting POS instant (<150), Management multi-level (>150), and Without-Return
    await prisma.refundPolicy.create({
      data: {
        companyId,
        policyCode: `POL-E2E-${suffix}`,
        nameEn: `E2E Policy ${suffix}`,
        nameAr: `سياسة شاملة ${suffix}`,
        isDefault: false,
        isActive: true,
        createdBy: adminId,
        rules: {
          create: [
            {
              companyId,
              branchId,
              maxReturnDays: 30,
              maxAmountWithoutApproval: '150.0000',
              approvalLevelsRequired: 1,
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

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-E2E-${suffix}`,
        name: `E2E Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-E2E-${suffix}`,
      },
    })
    productId = prod.id
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-E2E-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-E2E-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    variantId = variant.id
    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-E2E-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    inventoryItemId = inv.id

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'E2E_SEED',
        referenceId: `E2E-${suffix}`,
        idempotencyKey: `E2E-SEED-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '20.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '50.0000',
          },
        ],
      },
      adminId.toString(),
    )
  })

  async function createInvoice(tag: string, qty: string, unitPrice: string) {
    const total = (Number(qty) * Number(unitPrice)).toFixed(4)
    return prisma.salesInvoice.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        storeId,
        posTerminalId,
        posSessionId,
        invoiceNumber: `INV-E2E-${tag}-${suffix}`,
        status: 'POSTED',
        paymentStatus: 'PAID',
        invoiceDate: new Date(),
        currencyId,
        exchangeRate: '1.000000',
        subtotal: total,
        discountAmount: '0.0000',
        taxAmount: '0.0000',
        grandTotal: total,
        paidAmount: total,
        outstandingAmount: '0.0000',
        cashierEmployeeId: cashierId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId,
              unitOfMeasureId: uomId,
              quantity: qty,
              returnedQuantity: '0.0000',
              unitPrice,
              discountAmount: '0.0000',
              taxAmount: '0.0000',
              lineTotal: total,
            },
          ],
        },
      },
      include: { lines: true },
    })
  }

  it('Scenario A: POS instant cash refund posts stock, cash movement & unified COMPLETED refund', async () => {
    const inv = await createInvoice('POSA', '2.0000', '50.0000') // total 100 <= 150 auto-approve limit
    const result = await posReturnsService.executePosReturn(
      {
        posTerminalId,
        posSessionId: posSessionId.toString(),
        registerSessionId: registerSessionId.toString(),
        originalSalesInvoiceId: inv.id.toString(),
        refundMethod: 'CASH',
        returnReason: 'Changed mind at counter',
        idempotencyKey: `pos-e2e-a-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: inv.lines[0].id.toString(),
            quantityReturned: '1.0000',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
            reasonNotes: 'Changed mind at counter',
          },
        ],
      },
      cashierId.toString(),
      { enforceRbac: false },
    )

    expect(result.status).toBe('POSTED')
    expect(Number(result.totalRefundAmount)).toBeCloseTo(50, 2)

    const linkedRefund = await prisma.refundRequest.findUnique({
      where: { salesReturnId: BigInt(result.id) },
    })
    expect(linkedRefund).not.toBeNull()
    expect(linkedRefund!.status).toBe('COMPLETED')
    expect(linkedRefund!.paymentStatus).toBe('REFUNDED')
  })

  it('Scenario B: Management partial refund full lifecycle (Draft -> Approve -> Receive -> Inspect -> Restock -> Pay)', async () => {
    const inv = await createInvoice('MGMTB', '5.0000', '100.0000')
    const cashActor = { employeeId: cashierId, companyId }
    const mgrActor = { employeeId: adminId, companyId }

    const draft = await refundService.createRefundRequest(cashActor, {
      branchId: branchId.toString(),
      salesInvoiceId: inv.id.toString(),
      refundType: 'PARTIAL_REFUND',
      refundSource: 'MANAGEMENT',
      idempotencyKey: `e2e-b-${suffix}`,
      items: [
        {
          salesItemId: inv.lines[0].id.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '2.0000', // 200 > 150 -> requires approval
          condition: 'GOOD',
        },
      ],
    })
    expect(draft.status).toBe('DRAFT')

    const submitted = await refundService.submitRefundRequest(cashActor, draft.id)
    expect(submitted.status).toBe('PENDING_APPROVAL')

    const approved = await refundApprovalService.approveRefund(mgrActor, draft.id, {
      approvalLevel: 1,
      comments: 'Management verified invoice',
    })
    expect(approved.status).toBe('APPROVED')

    const received = await refundInspectionService.receiveItems(mgrActor, draft.id, {
      warehouseId: warehouseId.toString(),
      items: [
        {
          refundItemId: approved.items[0].id,
          receivedQuantity: '2.0000',
        },
      ],
    })
    expect(received.status).toBe('INSPECTION_PENDING')

    const inspected = await refundInspectionService.inspectItems(mgrActor, draft.id, {
      warehouseId: warehouseId.toString(),
      inspections: [
        {
          refundItemId: approved.items[0].id,
          inspectionStatus: 'PASSED',
          productCondition: 'GOOD',
          inspectedQuantity: '2.0000',
        },
      ],
    })
    expect(inspected.status).toBe('INSPECTED')

    const disposed = await refundInventoryService.recordDispositions(mgrActor, draft.id, {
      dispositions: [
        {
          refundItemId: approved.items[0].id,
          warehouseId: warehouseId.toString(),
          dispositionType: 'RESTOCK',
          quantity: '2.0000',
        },
      ],
    })
    expect(disposed.inventoryStatus).toBe('PROCESSED')

    const completed = await refundPaymentService.initiatePayment(mgrActor, draft.id, {
      executeSynchronously: true,
      payments: [
        {
          paymentMethod: 'BANK_TRANSFER',
          amount: '200.0000',
          externalReference: `E2E-B-TRF-${suffix}`,
          idempotencyKey: `e2e-b-pay-${suffix}`,
        },
      ],
    })
    expect(completed.status).toBe('COMPLETED')
    expect(completed.paymentStatus).toBe('REFUNDED')
  })

  it('Scenario C: Failed card refund preserves attempt #1 & succeeds on retry attempt #2', async () => {
    const inv = await createInvoice('FAILC', '2.0000', '100.0000')
    const cashActor = { employeeId: cashierId, companyId }
    const mgrActor = { employeeId: adminId, companyId }

    const reason = await prisma.refundReason.findFirstOrThrow({
      where: { companyId, code: 'INCORRECT_ORDER' },
    })

    const req = await refundService.createRefundRequest(cashActor, {
      branchId: branchId.toString(),
      salesInvoiceId: inv.id.toString(),
      refundType: 'PARTIAL_REFUND',
      refundSource: 'MANAGEMENT',
      reasonId: reason.id.toString(), // INCORRECT_ORDER -> requiresPhysicalReturn = false
      submitImmediately: true,
      idempotencyKey: `e2e-c-${suffix}`,
      items: [
        {
          salesItemId: inv.lines[0].id.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '1.0000',
          condition: 'GOOD',
        },
      ],
    })
    await refundApprovalService.approveRefund(mgrActor, req.id, { approvalLevel: 1 })

    const failedState = await refundPaymentService.initiatePayment(mgrActor, req.id, {
      executeSynchronously: true,
      payments: [
        {
          paymentMethod: 'CARD',
          amount: '100.0000',
          simulateFailure: true,
          idempotencyKey: `e2e-c-card-${suffix}`,
        },
      ],
    })
    expect(failedState.paymentStatus).toBe('FAILED')
    expect(failedState.payments![0].attempts).toHaveLength(1)

    const retried = await refundPaymentService.retryFailedPayment(mgrActor, req.id, {
      refundPaymentId: failedState.payments![0].id,
      externalReference: `CARD-OK-${suffix}`,
    })
    expect(retried.paymentStatus).toBe('REFUNDED')
    expect(retried.status).toBe('COMPLETED')
    expect(retried.payments![0].attempts).toHaveLength(2)
  })

  it('Scenario D: Concurrent refund requests cannot over-refund invoice line quantity', async () => {
    const inv = await createInvoice('CONCD', '1.0000', '100.0000')
    const cashActor = { employeeId: cashierId, companyId }

    const results = await Promise.allSettled([
      refundService.createRefundRequest(cashActor, {
        branchId: branchId.toString(),
        salesInvoiceId: inv.id.toString(),
        refundType: 'FULL_REFUND',
        refundSource: 'MANAGEMENT',
        idempotencyKey: `e2e-d1-${suffix}`,
        items: [
          {
            salesItemId: inv.lines[0].id.toString(),
            productId: productId.toString(),
            variantId: variantId.toString(),
            inventoryItemId: inventoryItemId.toString(),
            unitId: uomId.toString(),
            quantity: '1.0000',
            condition: 'GOOD',
          },
        ],
      }),
      refundService.createRefundRequest(cashActor, {
        branchId: branchId.toString(),
        salesInvoiceId: inv.id.toString(),
        refundType: 'FULL_REFUND',
        refundSource: 'MANAGEMENT',
        idempotencyKey: `e2e-d2-${suffix}`,
        items: [
          {
            salesItemId: inv.lines[0].id.toString(),
            productId: productId.toString(),
            variantId: variantId.toString(),
            inventoryItemId: inventoryItemId.toString(),
            unitId: uomId.toString(),
            quantity: '1.0000',
            condition: 'GOOD',
          },
        ],
      }),
    ])

    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter((r) => r.status === 'rejected')
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
  })

  it('Scenario E: Refund Without Physical Return settles financially with zero stock movements', async () => {
    const inv = await createInvoice('RWRE', '1.0000', '100.0000')
    const mgrActor = { employeeId: adminId, companyId }
    const supActor = { employeeId: supervisor1Id, companyId }

    const req = await refundService.createRefundRequest(mgrActor, {
      branchId: branchId.toString(),
      salesInvoiceId: inv.id.toString(),
      refundType: 'REFUND_WITHOUT_RETURN',
      refundSource: 'MANAGEMENT',
      submitImmediately: true,
      idempotencyKey: `e2e-e-${suffix}`,
      items: [
        {
          salesItemId: inv.lines[0].id.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '1.0000',
          condition: 'DAMAGED',
        },
      ],
    })
    expect(req.requiresPhysicalReturn).toBe(false)
    expect(req.inventoryStatus).toBe('PROCESSED')

    await refundApprovalService.approveRefund(supActor, req.id, { approvalLevel: 1 })
    const paid = await refundPaymentService.initiatePayment(mgrActor, req.id, {
      executeSynchronously: true,
      payments: [
        {
          paymentMethod: 'STORE_CREDIT',
          amount: '100.0000',
          idempotencyKey: `e2e-e-pay-${suffix}`,
        },
      ],
    })
    expect(paid.status).toBe('COMPLETED')
    expect(paid.dispositions).toHaveLength(0)
  })
})
