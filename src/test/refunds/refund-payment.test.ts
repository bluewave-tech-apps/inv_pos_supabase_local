/**
 * Split Refund Payments, Mocked Gateway Failure + Retry, Outbox Non-Blocking Execution,
 * Idempotency Deduplication, Cash Session Cash-Out Movement & Reconciliation Tests (T051)
 */

import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { refundService, RefundConflictError } from '@/modules/refunds/services/refund.service'
import { refundApprovalService } from '@/modules/refunds/services/refund-approval.service'
import { refundPaymentService } from '@/modules/refunds/services/refund-payment.service'
import { refundOutboxWorkerService } from '@/modules/refunds/services/refund-outbox-worker.service'

describe('Refund Payments, Outbox Worker, Cash Movements, Retry & Reconciliation (US5)', () => {
  const suffix = Date.now().toString().slice(-6)

  let companyId: bigint
  let branchId: bigint
  let storeId: string
  let warehouseId: bigint
  let currencyId: number
  let uomId: bigint
  let productId: bigint
  let variantId: bigint
  let inventoryItemId: bigint
  let requesterId: bigint
  let approverId: bigint
  let reasonId: bigint
  let salesInvoiceId: bigint
  let salesItemId: bigint
  let posTerminalId: string
  let registerSessionId: bigint
  let posSessionId: bigint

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
        branchCode: `PAY-BR-${suffix}`,
        name: `Payment Refund Branch ${suffix}`,
        isActive: true,
      },
    })
    branchId = branch.id

    const warehouse = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `PAY-WH-${suffix}`,
        name: `Payment Refund Warehouse ${suffix}`,
      },
    })
    warehouseId = warehouse.id

    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `PAY-ST-${suffix}`,
        name: `Payment Refund Store ${suffix}`,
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
        terminalCode: `PAY-TERM-${suffix}`,
        name: `POS Terminal ${suffix}`,
        status: 'ACTIVE',
      },
    })
    posTerminalId = terminal.id

    const cashRegister = await prisma.posCashRegister.create({
      data: {
        companyId,
        branchId,
        storeId,
        registerCode: `PAY-REG-${suffix}`,
        name: `Register ${suffix}`,
        currencyId,
        status: 'ACTIVE',
        isActive: true,
      },
    })

    const [reqEmp, appEmp] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `PAY-REQ-${suffix}`,
          firstName: 'Refund',
          lastName: 'Cashier',
          email: `pay.req.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `PAY-APP-${suffix}`,
          firstName: 'Refund',
          lastName: 'Admin',
          email: `pay.app.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
    ])
    requesterId = reqEmp.id
    approverId = appEmp.id

    const regSes = await prisma.posRegisterSession.create({
      data: {
        companyId,
        branchId,
        storeId,
        cashRegisterId: cashRegister.id,
        posTerminalId,
        openedByEmployeeId: requesterId,
        status: 'OPEN',
        openingBalance: '1000.0000',
        expectedCash: '1000.0000',
      },
    })
    registerSessionId = regSes.id

    const posSes = await prisma.posSession.create({
      data: {
        companyId,
        terminalId: posTerminalId,
        registerSessionId,
        cashierEmployeeId: requesterId,
        startedByEmployeeId: requesterId,
        status: 'OPEN',
        openingFloat: '1000.0000',
        expectedCash: '1000.0000',
      },
    })
    posSessionId = posSes.id

    const [cashierRole, adminRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { key: 'cashier' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'super_admin' } }),
    ])

    await Promise.all([
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: requesterId,
          roleId: cashierRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: approverId,
          roleId: adminRole.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'COMPANY' }] },
        },
      }),
    ])

    const withoutReturnPerm = await prisma.permission.findUniqueOrThrow({
      where: { key: 'refunds.exception.without_return' },
    })
    await prisma.userPermissionOverride.create({
      data: {
        employeeId: requesterId,
        permissionId: withoutReturnPerm.id,
        effect: 'GRANT',
        scopeType: 'BRANCH',
        branchId,
        status: 'ACTIVE',
        reason: 'Test setup grant for refund without return',
        createdById: approverId,
      },
    })

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-RPAY-${suffix}`,
        name: `Payment Refund Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-RPAY-${suffix}`,
      },
    })
    productId = prod.id
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-RPAY-${suffix}`,
        variantName: 'Default',
        sku: `VAR-SKU-RPAY-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    variantId = variant.id
    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INVIT-RPAY-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    inventoryItemId = inv.id

    const reason = await prisma.refundReason.create({
      data: {
        companyId,
        code: `RPAY_${suffix}`,
        nameEn: 'Customer Dissatisfied',
        nameAr: 'عدم رضا العميل',
        requiresPhysicalReturn: false,
        requiresInspection: false,
        isActive: true,
      },
    })
    reasonId = reason.id

    // Policy allowing refund without physical return and split payments
    await prisma.refundPolicy.create({
      data: {
        companyId,
        policyCode: `POL-RPAY-${suffix}`,
        nameEn: `Payment Policy ${suffix}`,
        nameAr: `سياسة الدفع ${suffix}`,
        isDefault: false,
        isActive: true,
        createdBy: approverId,
        rules: {
          create: [
            {
              companyId,
              branchId,
              maxReturnDays: 30,
              maxAmountWithoutApproval: '100.0000',
              approvalLevelsRequired: 1,
              allowSelfApproval: false,
              allowRefundWithoutInvoice: false,
              allowRefundWithoutReturn: true,
              requireReturnInspection: false,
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
        invoiceNumber: `INV-RPAY-${suffix}`,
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
        cashierEmployeeId: requesterId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId,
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
    })
    salesInvoiceId = invoice.id
    salesItemId = invoice.lines[0].id
  })

  async function createApprovedRefund(qty: string, suffixTag: string) {
    const reqActor = { employeeId: requesterId, companyId }
    const appActor = { employeeId: approverId, companyId }

    const created = await refundService.createRefundRequest(reqActor, {
      branchId: branchId.toString(),
      storeId,
      salesInvoiceId: salesInvoiceId.toString(),
      refundType: 'REFUND_WITHOUT_RETURN',
      refundSource: 'POS',
      reasonId: reasonId.toString(),
      posTerminalId,
      cashSessionId: posSessionId.toString(),
      registerSessionId: registerSessionId.toString(),
      idempotencyKey: `req-rpay-${suffixTag}-${suffix}`,
      items: [
        {
          salesItemId: salesItemId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: qty,
          condition: 'GOOD',
        },
      ],
      notes: `Payment test ${suffixTag}`,
    })
    await refundService.submitRefundRequest(reqActor, created.id)
    return refundApprovalService.approveRefund(appActor, created.id, {
      approvalLevel: 1,
      comments: 'Approved for payout',
    })
  }

  it('processes split payments (CASH + CARD failure/retry), creates CashMovement & financial ledger rows, and enforces idempotency', async () => {
    const appActor = { employeeId: approverId, companyId }
    const approved = await createApprovedRefund('3.0000', 'split-retry')
    // Total refund = 300.0000
    expect(Number(approved.approvedAmount)).toBeCloseTo(300, 2)
    expect(Number(approved.totalAmount)).toBeCloseTo(300, 2)

    const cashKey = `rpay-cash-${suffix}`
    const cardKey = `rpay-card-${suffix}`

    // Initiate split payout: 100 CASH (succeeds) + 200 CARD (simulated failure)
    const afterSplit = await refundPaymentService.initiatePayment(appActor, approved.id, {
      posSessionId: posSessionId.toString(),
      registerSessionId: registerSessionId.toString(),
      posTerminalId,
      executeSynchronously: true,
      payments: [
        {
          paymentMethod: 'CASH',
          amount: '100.0000',
          idempotencyKey: cashKey,
        },
        {
          paymentMethod: 'CARD',
          amount: '200.0000',
          simulateFailure: true,
          idempotencyKey: cardKey,
        },
      ],
    })

    expect(afterSplit.paymentStatus).toBe('PARTIALLY_REFUNDED')
    expect(afterSplit.status).toBe('PARTIALLY_COMPLETED')
    expect(afterSplit.payments).toHaveLength(2)

    const cashPay = afterSplit.payments!.find((p) => p.paymentMethod === 'CASH')!
    const cardPay = afterSplit.payments!.find((p) => p.paymentMethod === 'CARD')!
    expect(cashPay.status).toBe('REFUNDED')
    expect(cashPay.paymentTransactionId).toBeTruthy()
    expect(cashPay.refundTransactionId).toBeTruthy()
    expect(cashPay.cashMovementId).toBeTruthy()

    // Verify RegisterSession & CashMovement updated accurately (1000 - 100 = 900)
    const updatedReg = await prisma.posRegisterSession.findUniqueOrThrow({
      where: { id: registerSessionId },
    })
    expect(Number(updatedReg.cashRefundsTotal)).toBeCloseTo(100, 2)
    expect(Number(updatedReg.expectedCash)).toBeCloseTo(900, 2)

    const cashMov = await prisma.posSessionCashMovement.findUniqueOrThrow({
      where: { id: BigInt(cashPay.cashMovementId!) },
    })
    expect(cashMov.movementType).toBe('CASH_REFUND')
    expect(Number(cashMov.amount)).toBeCloseTo(100, 2)

    // Verify failed CARD preserved attempt #1
    expect(cardPay.status).toBe('FAILED')
    expect(cardPay.paymentTransactionId).toBeNull()
    expect(cardPay.attempts).toHaveLength(1)
    expect(cardPay.attempts[0].attemptNumber).toBe(1)
    expect(cardPay.attempts[0].status).toBe('FAILED')

    // Idempotency deduplication: re-submitting cashKey creates NO duplicate payment rows
    const afterIdempotentRepeat = await refundPaymentService.initiatePayment(appActor, approved.id, {
      posSessionId: posSessionId.toString(),
      registerSessionId: registerSessionId.toString(),
      executeSynchronously: true,
      payments: [
        {
          paymentMethod: 'CASH',
          amount: '100.0000',
          idempotencyKey: cashKey,
        },
      ],
    })
    expect(afterIdempotentRepeat.payments).toHaveLength(2)

    // Guard against overpaying beyond approved cap
    await expect(
      refundPaymentService.initiatePayment(appActor, approved.id, {
        executeSynchronously: true,
        payments: [
          {
            paymentMethod: 'CASH',
            amount: '250.0000',
            idempotencyKey: `rpay-overcap-${suffix}`,
          },
        ],
      }),
    ).rejects.toThrowError(RefundConflictError)

    // Retry failed CARD payment -> succeeds on attempt #2, completes refund!
    const afterRetry = await refundPaymentService.retryFailedPayment(appActor, approved.id, {
      refundPaymentId: cardPay.id,
      externalReference: `CARD-RETRY-OK-${suffix}`,
    })
    expect(afterRetry.paymentStatus).toBe('REFUNDED')
    expect(afterRetry.status).toBe('COMPLETED')

    const retriedCard = afterRetry.payments!.find((p) => p.id === cardPay.id)!
    expect(retriedCard.status).toBe('REFUNDED')
    expect(retriedCard.attempts).toHaveLength(2)
    expect(retriedCard.attempts.map((a) => a.attemptNumber)).toEqual([1, 2])
    expect(retriedCard.attempts[1].status).toBe('SUCCEEDED')
    expect(retriedCard.paymentTransactionId).toBeTruthy()
    expect(retriedCard.refundTransactionId).toBeTruthy()

    const payTxCount = await prisma.paymentTransaction.count({
      where: {
        id: {
          in: [BigInt(cashPay.paymentTransactionId!), BigInt(retriedCard.paymentTransactionId!)],
        },
        paymentType: 'CUSTOMER_REFUND',
      },
    })
    expect(payTxCount).toBe(2)

    // Reconcile the card refund payment
    const reconciled = await refundPaymentService.reconcilePayment(appActor, approved.id, {
      refundPaymentId: cardPay.id,
      externalReference: `SETTLE-REF-${suffix}`,
    })
    const recCard = reconciled.payments!.find((p) => p.id === cardPay.id)!
    expect(recCard.isReconciled).toBe(true)
    expect(recCard.externalReference).toBe(`SETTLE-REF-${suffix}`)
  })

  it('queues refund.payment_requested outbox event and settles payment asynchronously via RefundOutboxWorkerService', async () => {
    const appActor = { employeeId: approverId, companyId }
    const approved = await createApprovedRefund('1.0000', 'outbox-async')
    // Total refund = 100.0000

    const queued = await refundPaymentService.initiatePayment(appActor, approved.id, {
      executeSynchronously: false,
      payments: [
        {
          paymentMethod: 'BANK_TRANSFER',
          amount: '100.0000',
          externalReference: `BNK-QUEUED-${suffix}`,
          idempotencyKey: `rpay-outbox-${suffix}`,
        },
      ],
    })

    expect(queued.paymentStatus).toBe('PENDING')
    expect(queued.payments![0].status).toBe('PENDING')

    // Drain pending refund outbox events via worker (prior test suites may have queued older PENDING events)
    for (let i = 0; i < 10; i++) {
      const batch = await refundOutboxWorkerService.processPendingBatch(50)
      if (batch.processed === 0 && batch.failed === 0) break
    }

    const settled = await refundService.getRefundById(appActor, approved.id)
    expect(settled.paymentStatus).toBe('REFUNDED')
    expect(settled.status).toBe('COMPLETED')
    expect(settled.payments![0].status).toBe('REFUNDED')
    expect(settled.payments![0].paymentTransactionId).toBeTruthy()
    expect(settled.payments![0].refundTransactionId).toBeTruthy()
  })
})
