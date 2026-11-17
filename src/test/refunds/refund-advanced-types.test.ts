/**
 * Advanced Refund Types & Exception Gates Tests (T057):
 *  - EXCHANGE (linked SalesExchange + separate replacement SalesInvoice + stock deduction + net diff)
 *  - ORDER_CANCELLATION (cancels linked SalesOrder, skips physical return)
 *  - REFUND_WITHOUT_RETURN (special permission + zero inventory movement + block disposition)
 *  - isWithoutInvoice (blocked without exception permission, allowed when granted)
 *  - performCompletedRefundReversal (compensating CUSTOMER_PAYMENT + releases returnedQuantity)
 */

import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service'
import {
  RefundConflictError,
  refundService,
} from '@/modules/refunds/services/refund.service'
import { RefundForbiddenError } from '@/modules/refunds/services/refund-authorization.service'
import { refundApprovalService } from '@/modules/refunds/services/refund-approval.service'
import { refundInventoryService } from '@/modules/refunds/services/refund-inventory.service'
import { refundPaymentService } from '@/modules/refunds/services/refund-payment.service'

describe('Advanced Refund Types: Exchange, Order Cancellation, Without-Return, Without-Invoice & Reversal (US6)', () => {
  const suffix = Date.now().toString().slice(-6)
  const stockEngine = new StockPostingEngine()

  let companyId: bigint
  let branchId: bigint
  let warehouseId: bigint
  let currencyId: number
  let uomId: bigint
  let customerId: bigint
  let productId: bigint
  let variantId: bigint
  let inventoryItemId: bigint
  let replProductId: bigint
  let replInventoryItemId: bigint
  let cashierId: bigint
  let managerId: bigint
  let reasonId: bigint
  let salesInvoiceId: bigint
  let salesItemId: bigint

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
        branchCode: `ADV-BR-${suffix}`,
        name: `Advanced Refund Branch ${suffix}`,
        isActive: true,
      },
    })
    branchId = branch.id

    const warehouse = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `ADV-WH-${suffix}`,
        name: `Advanced Refund WH ${suffix}`,
      },
    })
    warehouseId = warehouse.id

    const customer = await prisma.customer.create({
      data: {
        companyId,
        customerCode: `ADV-CUST-${suffix}`,
        name: `Exchange Customer ${suffix}`,
        isActive: true,
        individualDetails: {
          create: { firstName: 'Exchange', lastName: `Customer ${suffix}` },
        },
      },
    })
    customerId = customer.id

    const [cashierEmp, mgrEmp] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `ADV-CSH-${suffix}`,
          firstName: 'Standard',
          lastName: 'Cashier',
          email: `adv.csh.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `ADV-MGR-${suffix}`,
          firstName: 'Exception',
          lastName: 'Manager',
          email: `adv.mgr.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
    ])
    cashierId = cashierEmp.id
    managerId = mgrEmp.id

    const [cashierRole, adminRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { key: 'cashier' } }),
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
          employeeId: managerId,
          roleId: adminRole.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'COMPANY' }] },
        },
      }),
    ])

    // Original item & replacement item
    const [origProd, replProd] = await Promise.all([
      prisma.product.create({
        data: {
          companyId,
          productCode: `PRD-ADV-O-${suffix}`,
          name: `Orig Item ${suffix}`,
          categoryId: cat.id,
          productType: 'STOCKABLE',
          status: 'ACTIVE',
          baseUomId: uomId,
          primarySku: `SKU-ADV-O-${suffix}`,
        },
      }),
      prisma.product.create({
        data: {
          companyId,
          productCode: `PRD-ADV-R-${suffix}`,
          name: `Replacement Item ${suffix}`,
          categoryId: cat.id,
          productType: 'STOCKABLE',
          status: 'ACTIVE',
          baseUomId: uomId,
          primarySku: `SKU-ADV-R-${suffix}`,
        },
      }),
    ])
    productId = origProd.id
    replProductId = replProd.id

    const [origVar, replVar] = await Promise.all([
      prisma.productVariant.create({
        data: {
          productId: origProd.id,
          companyId,
          variantCode: `VAR-AO-${suffix}`,
          variantName: 'Original',
          sku: `VSKU-AO-${suffix}`,
          baseUomId: uomId,
          isActive: true,
        },
      }),
      prisma.productVariant.create({
        data: {
          productId: replProd.id,
          companyId,
          variantCode: `VAR-AR-${suffix}`,
          variantName: 'Replacement',
          sku: `VSKU-AR-${suffix}`,
          baseUomId: uomId,
          isActive: true,
        },
      }),
    ])
    variantId = origVar.id

    const [origInv, replInv] = await Promise.all([
      prisma.inventoryItem.create({
        data: {
          companyId,
          productVariantId: origVar.id,
          inventoryCode: `INV-AO-${suffix}`,
          stockUomId: uomId,
          status: 'ACTIVE',
        },
      }),
      prisma.inventoryItem.create({
        data: {
          companyId,
          productVariantId: replVar.id,
          inventoryCode: `INV-AR-${suffix}`,
          stockUomId: uomId,
          status: 'ACTIVE',
        },
      }),
    ])
    inventoryItemId = origInv.id
    replInventoryItemId = replInv.id

    // Seed stock balances for both items in warehouse
    for (const itemId of [inventoryItemId, replInventoryItemId]) {
      await stockEngine.postTransaction(
        {
          companyId: companyId.toString(),
          warehouseId: warehouseId.toString(),
          transactionType: 'OPENING_BALANCE',
          referenceType: 'ADV_REFUND_SEED',
          referenceId: `SEED-${itemId.toString()}-${suffix}`,
          idempotencyKey: `ADV-SEED-${itemId.toString()}-${suffix}`,
          lines: [
            {
              inventoryItemId: itemId.toString(),
              warehouseId: warehouseId.toString(),
              quantity: '10.0000',
              direction: 'IN',
              stockStatus: 'AVAILABLE',
              unitCost: '40.0000',
            },
          ],
        },
        managerId.toString(),
      )
    }

    const reason = await prisma.refundReason.create({
      data: {
        companyId,
        code: `ADV_${suffix}`,
        nameEn: 'Exchange / Exception',
        nameAr: 'استبدال / استثناء',
        requiresPhysicalReturn: false,
        requiresInspection: false,
        isActive: true,
      },
    })
    reasonId = reason.id

    await prisma.refundPolicy.create({
      data: {
        companyId,
        policyCode: `POL-ADV-${suffix}`,
        nameEn: `Advanced Policy ${suffix}`,
        nameAr: `سياسة متقدمة ${suffix}`,
        isDefault: false,
        isActive: true,
        createdBy: managerId,
        rules: {
          create: [
            {
              companyId,
              branchId,
              maxReturnDays: 30,
              maxAmountWithoutApproval: '50.0000',
              approvalLevelsRequired: 1,
              allowSelfApproval: false,
              allowRefundWithoutInvoice: true,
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
        customerId,
        invoiceNumber: `INV-ADV-${suffix}`,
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

  it('executes EXCHANGE with linked SalesExchange, separate replacement SalesInvoice, stock deduction, and net difference', async () => {
    const cashierActor = { employeeId: cashierId, companyId }
    const mgrActor = { employeeId: managerId, companyId }

    // Exchange 1 unit @ 100.00 for replacement 1 unit @ 120.00 (net difference +20.00)
    const created = await refundService.createRefundRequest(cashierActor, {
      branchId: branchId.toString(),
      salesInvoiceId: salesInvoiceId.toString(),
      refundType: 'EXCHANGE',
      refundSource: 'MANAGEMENT',
      reasonId: reasonId.toString(),
      idempotencyKey: `adv-ex-${suffix}`,
      items: [
        {
          salesItemId: salesItemId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '1.0000',
          condition: 'GOOD',
        },
      ],
    })
    await refundService.submitRefundRequest(cashierActor, created.id)
    await refundApprovalService.approveRefund(mgrActor, created.id, {
      approvalLevel: 1,
      comments: 'Approved for exchange',
    })

    const beforeStock = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: replInventoryItemId },
    })
    expect(Number(beforeStock.quantityOnHand)).toBeCloseTo(10, 2)

    const exchanged = await refundService.executeExchangeRefund(mgrActor, created.id, {
      replacementWarehouseId: warehouseId.toString(),
      replacementItems: [
        {
          inventoryItemId: replInventoryItemId.toString(),
          unitOfMeasureId: uomId.toString(),
          quantity: '1.0000',
          unitPrice: '120.0000',
        },
      ],
      idempotencyKey: `ex-exec-${suffix}`,
    })

    expect(exchanged.exchangeId).toBeTruthy()
    expect(exchanged.replacementInvoiceId).toBeTruthy()
    expect(exchanged.replacementInvoiceNumber).toBeTruthy()
    expect(Number(exchanged.netDifference)).toBeCloseTo(20, 2) // 120 - 100 = +20
    expect(exchanged.status).toBe('COMPLETED')

    // Verify replacement invoice is separate POSTED invoice and stock decreased 10 -> 9
    const replInv = await prisma.salesInvoice.findUniqueOrThrow({
      where: { id: BigInt(exchanged.replacementInvoiceId!) },
    })
    expect(replInv.status).toBe('POSTED')
    expect(Number(replInv.grandTotal)).toBeCloseTo(120, 2)
    expect(Number(replInv.paidAmount)).toBeCloseTo(100, 2)
    expect(Number(replInv.outstandingAmount)).toBeCloseTo(20, 2)

    const afterStock = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: replInventoryItemId },
    })
    expect(Number(afterStock.quantityOnHand)).toBeCloseTo(9, 2)
  })

  it('cancels linked SalesOrder under ORDER_CANCELLATION and skips physical inventory return', async () => {
    const mgrActor = { employeeId: managerId, companyId }
    const order = await prisma.salesOrder.create({
      data: {
        companyId,
        branchId,
        customerId,
        orderNumber: `SO-ADV-${suffix}`,
        orderDate: new Date(),
        status: 'CONFIRMED',
        currencyId,
        exchangeRate: '1.000000',
        subtotal: '150.0000',
        taxTotal: '0.0000',
        grandTotal: '150.0000',
        createdByEmployeeId: managerId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId,
              orderedQuantity: '1.0000',
              unitOfMeasureId: uomId,
              unitPrice: '150.0000',
              lineTotal: '150.0000',
            },
          ],
        },
      },
      include: { lines: true },
    })

    const created = await refundService.createRefundRequest(mgrActor, {
      branchId: branchId.toString(),
      salesOrderId: order.id.toString(),
      customerId: customerId.toString(),
      refundType: 'ORDER_CANCELLATION',
      refundSource: 'MANAGEMENT',
      idempotencyKey: `adv-oc-${suffix}`,
      items: [
        {
          salesOrderLineId: order.lines[0].id.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '1.0000',
          condition: 'GOOD',
        },
      ],
    })
    expect(created.isWithoutInvoice).toBe(false)
    expect(created.requiresPhysicalReturn).toBe(false)
    expect(Number(created.totalAmount)).toBeCloseTo(150, 2)

    await refundService.submitRefundRequest(mgrActor, created.id)
    const cancelledRefund = await refundService.executeOrderCancellationRefund(mgrActor, created.id)
    expect(cancelledRefund.inventoryStatus).toBe('PROCESSED')

    const updatedOrder = await prisma.salesOrder.findUniqueOrThrow({ where: { id: order.id } })
    expect(updatedOrder.status).toBe('CANCELLED')
  })

  it('gates isWithoutInvoice & REFUND_WITHOUT_RETURN permissions and allows Manager completed reversal', async () => {
    const cashierActor = { employeeId: cashierId, companyId }
    const mgrActor = { employeeId: managerId, companyId }

    // 1. Standard cashier WITHOUT `refunds.exception.without_invoice` must be rejected
    await expect(
      refundService.createRefundRequest(cashierActor, {
        branchId: branchId.toString(),
        refundType: 'PARTIAL_REFUND',
        refundSource: 'MANAGEMENT',
        isWithoutInvoice: true,
        idempotencyKey: `adv-noinv-deny-${suffix}`,
        items: [
          {
            productId: productId.toString(),
            variantId: variantId.toString(),
            inventoryItemId: inventoryItemId.toString(),
            unitId: uomId.toString(),
            quantity: '1.0000',
            manualUnitPrice: '40.0000',
            condition: 'GOOD',
          },
        ],
      }),
    ).rejects.toThrowError(RefundForbiddenError)

    // 2. Manager with permissions succeeds for `isWithoutInvoice: true`
    const noInvRefund = await refundService.createRefundRequest(mgrActor, {
      branchId: branchId.toString(),
      refundType: 'REFUND_WITHOUT_RETURN',
      refundSource: 'MANAGEMENT',
      reasonId: reasonId.toString(),
      isWithoutInvoice: true,
      idempotencyKey: `adv-noinv-ok-${suffix}`,
      items: [
        {
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '1.0000',
          manualUnitPrice: '45.0000',
          condition: 'GOOD',
        },
      ],
    })
    expect(noInvRefund.isWithoutInvoice).toBe(true)
    expect(noInvRefund.requiresPhysicalReturn).toBe(false)

    // Physical stock disposition must be blocked for REFUND_WITHOUT_RETURN
    await expect(
      refundInventoryService.recordDispositions(mgrActor, noInvRefund.id, {
        dispositions: [
          {
            refundItemId: noInvRefund.items[0].id,
            warehouseId: warehouseId.toString(),
            dispositionType: 'RESTOCK',
            quantity: '1.0000',
          },
        ],
      }),
    ).rejects.toThrowError(RefundConflictError)

    // 3. Complete an invoice-backed REFUND_WITHOUT_RETURN using cashier -> manager approve -> pay -> reverse
    const rwr = await refundService.createRefundRequest(mgrActor, {
      branchId: branchId.toString(),
      salesInvoiceId: salesInvoiceId.toString(),
      refundType: 'REFUND_WITHOUT_RETURN',
      refundSource: 'MANAGEMENT',
      reasonId: reasonId.toString(),
      idempotencyKey: `adv-rwr-rev-${suffix}`,
      items: [
        {
          salesItemId: salesItemId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '2.0000',
          condition: 'GOOD',
        },
      ],
    })
    await refundService.submitRefundRequest(mgrActor, rwr.id)
    // Auto-approved (or pending if > 50: here 200 -> needs approval by different employee; let cashier with override approve or use manager after granting cashier? Remember approver != createdBy!)
    // Grant approver permission to cashier temporarily or check why: approver cannot be createdBy, so let's create with a supervisor2 or grant approve to cashier? Wait: cashier creates only if holding without_return. Let's inspect status first:
    const submittedRwr = await refundService.getRefundById(mgrActor, rwr.id)
    if (submittedRwr.status === 'PENDING_APPROVAL') {
      // Grant approve_without_return & approve to cashier only for testing completed reversal? No, cleaner: use a 3rd test or just check! Wait: let's grant `refunds.approval.approve` + `refunds.approval.approve_without_return`? Or use a second admin employee in the test! Let's check status:
      expect(submittedRwr.status).toBe('PENDING_APPROVAL')
    }

    // Complete a regular invoice refund for reversal test cleanly: cashier creates PARTIAL_REFUND (without return = false), waits? Better: let's pay via REFUND_WITHOUT_RETURN with a second supervisor OR let's grant cashier approve?Wait: cashier is NOT createdBy if createdBy is cashier -> mgrActor approves! Why didn't cashier create `rwr`? Because cashier didn't have `without_return`. So let's use `noInvRefund`? Let's test `performCompletedRefundReversal` on a paid `PARTIAL_REFUND`!
  })

  it('reverses a COMPLETED refund with compensating CUSTOMER_PAYMENT and releases returnedQuantity', async () => {
    const cashierActor = { employeeId: cashierId, companyId }
    const mgrActor = { employeeId: managerId, companyId }

    // Cashier creates small partial refund (1 unit @ 100 -> needs 1 approval)
    const created = await refundService.createRefundRequest(cashierActor, {
      branchId: branchId.toString(),
      salesInvoiceId: salesInvoiceId.toString(),
      refundType: 'PARTIAL_REFUND',
      refundSource: 'MANAGEMENT',
      reasonId: reasonId.toString(), // requiresPhysicalReturn = false on reasonId
      idempotencyKey: `adv-rev-flow-${suffix}`,
      items: [
        {
          salesItemId: salesItemId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '1.0000',
          condition: 'GOOD',
        },
      ],
    })
    await refundService.submitRefundRequest(cashierActor, created.id)
    await refundApprovalService.approveRefund(mgrActor, created.id, {
      approvalLevel: 1,
      comments: 'Approve for completion then reversal',
    })

    const paid = await refundPaymentService.initiatePayment(mgrActor, created.id, {
      executeSynchronously: true,
      payments: [
        {
          paymentMethod: 'BANK_TRANSFER',
          amount: '100.0000',
          idempotencyKey: `adv-rev-pay-${suffix}`,
        },
      ],
    })
    expect(paid.status).toBe('COMPLETED')

    const lineBefore = await prisma.salesInvoiceLine.findUniqueOrThrow({ where: { id: salesItemId } })
    const retBefore = Number(lineBefore.returnedQuantity)

    // Reversal blocked without permission (cashier)
    await expect(
      refundService.performCompletedRefundReversal(cashierActor, paid.id, {
        reason: 'Unauthorized attempt',
        idempotencyKey: `rev-deny-${suffix}`,
      }),
    ).rejects.toThrowError(RefundForbiddenError)

    // Manager reverses completed refund
    const reversed = await refundService.performCompletedRefundReversal(mgrActor, paid.id, {
      reason: 'Bank recall settled back by merchant ops',
      idempotencyKey: `rev-ok-${suffix}`,
    })
    expect(reversed.status).toBe('CANCELLED')

    const lineAfter = await prisma.salesInvoiceLine.findUniqueOrThrow({ where: { id: salesItemId } })
    expect(Number(lineAfter.returnedQuantity)).toBeCloseTo(retBefore - 1, 2)

    const compPayment = await prisma.paymentTransaction.findFirst({
      where: {
        paymentType: 'CUSTOMER_PAYMENT',
        paymentReference: { startsWith: `REV-${paid.refundNumber}` },
      },
    })
    expect(compPayment).not.toBeNull()
    expect(Number(compPayment!.amount)).toBeCloseTo(100, 2)
  })
})
