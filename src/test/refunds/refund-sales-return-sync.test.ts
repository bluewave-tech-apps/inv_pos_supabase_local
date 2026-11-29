/**
 * Refund -> SalesReturn & PosActionApproval Synchronization Tests
 * Covers status mapping, POS pending return submission, rejection without underflow,
 * approval quantity reservation, cancellation release, full completion (no double stock posting),
 * and non-linked refund independence.
 */

import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { posEmployeeService } from '@/modules/pos/services/pos-employee.service'
import { posRegisterService } from '@/modules/pos/services/pos-register.service'
import { posReturnsService } from '@/modules/pos/services/pos-returns.service'
import { posSessionService } from '@/modules/pos/services/pos-session.service'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'
import { refundApprovalService } from '@/modules/refunds/services/refund-approval.service'
import { refundInventoryService } from '@/modules/refunds/services/refund-inventory.service'
import { refundInspectionService } from '@/modules/refunds/services/refund-inspection.service'
import { refundPaymentService } from '@/modules/refunds/services/refund-payment.service'
import { mapRefundToSalesReturnStatus } from '@/modules/refunds/services/refund-sales-return-sync.service'
import { refundService } from '@/modules/refunds/services/refund.service'
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service'

describe('Refund -> SalesReturn Synchronization', () => {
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
  let cashierId: bigint
  let managerId: bigint
  let creator2Id: bigint
  let adminActorId: bigint
  let customerId: bigint
  let reasonId: bigint
  let terminalId: string
  let regId: string
  let regSessionId: string
  let posSessionId: string

  it('maps every RefundStatus to the expected SalesReturnStatus', () => {
    expect(mapRefundToSalesReturnStatus('DRAFT')).toBe('DRAFT')
    expect(mapRefundToSalesReturnStatus('REQUESTED')).toBe('SUBMITTED')
    expect(mapRefundToSalesReturnStatus('PENDING_APPROVAL')).toBe('SUBMITTED')
    expect(mapRefundToSalesReturnStatus('APPROVED')).toBe('APPROVED')
    expect(mapRefundToSalesReturnStatus('RECEIVED')).toBe('APPROVED')
    expect(mapRefundToSalesReturnStatus('INSPECTION_PENDING')).toBe('APPROVED')
    expect(mapRefundToSalesReturnStatus('INSPECTED')).toBe('APPROVED')
    expect(mapRefundToSalesReturnStatus('PROCESSING')).toBe('APPROVED')
    expect(mapRefundToSalesReturnStatus('PARTIALLY_COMPLETED')).toBe('APPROVED')
    expect(mapRefundToSalesReturnStatus('COMPLETED')).toBe('POSTED')
    expect(mapRefundToSalesReturnStatus('CLOSED')).toBe('POSTED')
    expect(mapRefundToSalesReturnStatus('REJECTED')).toBe('REJECTED')
    expect(mapRefundToSalesReturnStatus('CANCELLED')).toBe('REJECTED')
  })

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id
    const currency = await prisma.currency.findFirstOrThrow()
    currencyId = currency.id
    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow({
      where: { code: 'ACTIVE' },
    })
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } })
    uomId = uom.id
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } })
    const adminEmp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })
    adminActorId = adminEmp.id

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `RSYNC-BR-${suffix}`,
        name: `Refund Sync Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchId = branch.id

    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `RSYNC-ST-${suffix}`,
        name: `Refund Sync Store ${suffix}`,
        storeType: 'RETAIL',
        currencyId,
        allowReturns: true,
        isActive: true,
      },
    })
    storeId = store.id

    const warehouse = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `RSYNC-WH-${suffix}`,
        name: `Refund Sync Warehouse ${suffix}`,
      },
    })
    warehouseId = warehouse.id

    await prisma.storeWarehouse.create({
      data: {
        storeId,
        warehouseId,
        isDefaultSalesSource: true,
        approvalStatus: 'APPROVED',
        isActive: true,
      },
    })

    const [cashier, manager, creator2] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `RSYNC-CSH-${suffix}`,
          firstName: 'Sync',
          lastName: 'Cashier',
          email: `rsync.cashier.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `RSYNC-MGR-${suffix}`,
          firstName: 'Sync',
          lastName: 'Manager',
          email: `rsync.mgr.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `RSYNC-CR2-${suffix}`,
          firstName: 'Sync',
          lastName: 'Creator2',
          email: `rsync.cr2.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
    ])
    cashierId = cashier.id
    managerId = manager.id
    creator2Id = creator2.id

    const [cashierRole, superAdminRole] = await Promise.all([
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
          roleId: superAdminRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: creator2Id,
          roleId: superAdminRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId }] },
        },
      }),
    ])

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-RSYNC-${suffix}`,
        name: `Refund Sync Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-RSYNC-${suffix}`,
      },
    })
    productId = prod.id

    const variant = await prisma.productVariant.create({
      data: {
        productId,
        companyId,
        variantCode: `VAR-RSYNC-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-RSYNC-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    variantId = variant.id

    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variantId,
        inventoryCode: `INV-RSYNC-${suffix}`,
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
        referenceType: 'RSYNC_SEED',
        referenceId: `SEED-RSYNC-${suffix}`,
        idempotencyKey: `RSYNC-SEED-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '20.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '20.0000',
          },
        ],
      },
      adminActorId.toString(),
    )

    const customer = await prisma.customer.create({
      data: {
        companyId,
        customerCode: `CUST-RSYNC-${suffix}`,
        name: `Refund Sync Customer ${suffix}`,
        isActive: true,
        individualDetails: {
          create: { firstName: 'Sync', lastName: `Buyer ${suffix}` },
        },
      },
    })
    customerId = customer.id

    const reason = await prisma.refundReason.create({
      data: {
        companyId,
        code: `RSYNC_REASON_${suffix}`,
        nameEn: 'Defective',
        nameAr: 'تالف',
        requiresApproval: true,
        requiresPhysicalReturn: true,
        requiresInspection: false,
        isActive: true,
      },
    })
    reasonId = reason.id

    const terminal = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId: adminActorId,
      initialStatus: 'ACTIVE',
      data: {
        terminalCode: `TERM-RSYNC-${suffix}`,
        name: `Refund Sync Term ${suffix}`,
        storeId,
        defaultWarehouseId: warehouseId.toString(),
        allowReturns: true,
        returnWarehousePolicy: 'DEFAULT_WAREHOUSE',
      },
    })
    terminalId = terminal.id

    await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId: adminActorId,
      data: { terminalId, employeeId: cashierId.toString(), isPrimary: true },
    })

    const reg = await posRegisterService.createCashRegister({
      companyId,
      actorEmployeeId: adminActorId,
      data: {
        storeId,
        registerCode: `REG-RSYNC-${suffix}`,
        name: `Refund Sync Drawer ${suffix}`,
        currencyId,
      },
    })
    regId = reg.id

    await posRegisterService.pairTerminalRegister({
      companyId,
      actorEmployeeId: adminActorId,
      data: { posTerminalId: terminalId, cashRegisterId: regId, isDefault: true, isActive: true },
    })

    const regSes = await posRegisterService.openRegisterSession({
      companyId,
      actorEmployeeId: cashierId,
      data: { cashRegisterId: regId, posTerminalId: terminalId, openingBalance: '500.0000' },
    })
    regSessionId = regSes.id

    const posSes = await posSessionService.openOperatingSession({
      companyId,
      actorEmployeeId: cashierId,
      data: {
        terminalId,
        registerSessionId: regSessionId,
        openingFloat: '500.0000',
      },
    })
    posSessionId = posSes.session.id
  })

  async function createPostedInvoice(tag: string, qty = '3.0000', unitPrice = '50.0000') {
    const subtotal = (Number(qty) * Number(unitPrice)).toFixed(4)
    return prisma.salesInvoice.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        storeId,
        posTerminalId: terminalId,
        posSessionId: BigInt(posSessionId),
        registerSessionId: BigInt(regSessionId),
        customerId,
        invoiceNumber: `INV-RSYNC-${tag}-${suffix}`,
        invoiceDate: new Date(),
        status: 'POSTED',
        paymentStatus: 'PAID',
        currencyId,
        exchangeRate: '1.000000',
        subtotal,
        discountAmount: '0.0000',
        taxAmount: '0.0000',
        grandTotal: subtotal,
        paidAmount: subtotal,
        outstandingAmount: '0.0000',
        cashierEmployeeId: cashierId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId,
              quantity: qty,
              unitOfMeasureId: uomId,
              unitPrice,
              discountAmount: '0.0000',
              taxAmount: '0.0000',
              lineTotal: subtotal,
              returnedQuantity: '0.0000',
            },
          ],
        },
      },
      include: { lines: true },
    })
  }

  it('rejecting a pending POS return marks SalesReturn REJECTED without decrementing invoice returnedQuantity below 0', async () => {
    const inv = await createPostedInvoice('REJ')
    const lineId = inv.lines[0].id

    const staged = await posReturnsService.executePosReturn(
      {
        originalSalesInvoiceId: inv.id.toString(),
        posTerminalId: terminalId,
        posSessionId,
        registerSessionId: regSessionId,
        refundMethod: 'CARD',
        returnReason: 'Pending approval then reject',
        idempotencyKey: `RSYNC-REJ-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: lineId.toString(),
            quantityReturned: '2',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
          },
        ],
      },
      cashierId.toString(),
      { enforceRbac: false, submitOnlyForApproval: true },
    )

    expect(staged.status).toBe('SUBMITTED')
    const refundId = staged.refundRequest!.id

    // Verify invoice line returnedQuantity is still 0 while SUBMITTED
    const invLineBefore = await prisma.salesInvoiceLine.findUniqueOrThrow({ where: { id: lineId } })
    expect(Number(invLineBefore.returnedQuantity)).toBe(0)

    // Verify listPosReturns exposes the linked refund summary
    const recent = await posReturnsService.listPosReturns(companyId.toString(), {
      branchId: branchId.toString(),
      search: staged.returnNumber,
    })
    expect(recent).toHaveLength(1)
    expect(recent[0].refund?.id).toBe(refundId)
    expect(recent[0].refund?.status).toBe('PENDING_APPROVAL')

    // Reject via Refunds module
    await refundApprovalService.rejectRefund(
      { employeeId: managerId, companyId },
      refundId,
      { reason: 'Receipt missing original stamp' },
    )

    const [srAfter, approvalAfter, invLineAfter] = await Promise.all([
      prisma.salesReturn.findUniqueOrThrow({ where: { id: BigInt(staged.id) } }),
      prisma.posActionApproval.findUniqueOrThrow({ where: { id: staged.approvalId! } }),
      prisma.salesInvoiceLine.findUniqueOrThrow({ where: { id: lineId } }),
    ])

    expect(srAfter.status).toBe('REJECTED')
    expect(srAfter.rejectionReason).toBe('Receipt missing original stamp')
    expect(approvalAfter.status).toBe('REJECTED')
    expect(Number(invLineAfter.returnedQuantity)).toBe(0)
  })

  it('approving then cancelling a POS return reserves returnedQuantity on approve and releases it once on cancel', async () => {
    const inv = await createPostedInvoice('CAN')
    const lineId = inv.lines[0].id

    const staged = await posReturnsService.executePosReturn(
      {
        originalSalesInvoiceId: inv.id.toString(),
        posTerminalId: terminalId,
        posSessionId,
        registerSessionId: regSessionId,
        refundMethod: 'CARD',
        returnReason: 'Pending approval then cancel',
        idempotencyKey: `RSYNC-CAN-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: lineId.toString(),
            quantityReturned: '2',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
          },
        ],
      },
      cashierId.toString(),
      { enforceRbac: false, submitOnlyForApproval: true },
    )

    const refundId = staged.refundRequest!.id
    const mgrActor = { employeeId: managerId, companyId }

    await refundApprovalService.approveRefund(mgrActor, refundId, { comments: 'Approved by manager' })

    const [srApproved, approvalApproved, invLineApproved] = await Promise.all([
      prisma.salesReturn.findUniqueOrThrow({ where: { id: BigInt(staged.id) } }),
      prisma.posActionApproval.findUniqueOrThrow({ where: { id: staged.approvalId! } }),
      prisma.salesInvoiceLine.findUniqueOrThrow({ where: { id: lineId } }),
    ])

    expect(srApproved.status).toBe('APPROVED')
    expect(approvalApproved.status).toBe('APPROVED')
    expect(Number(invLineApproved.returnedQuantity)).toBe(2)

    await refundService.cancelRefundRequest(mgrActor, refundId, 'Customer decided to keep item')

    const [srCancelled, invLineCancelled] = await Promise.all([
      prisma.salesReturn.findUniqueOrThrow({ where: { id: BigInt(staged.id) } }),
      prisma.salesInvoiceLine.findUniqueOrThrow({ where: { id: lineId } }),
    ])

    expect(srCancelled.status).toBe('REJECTED')
    expect(Number(invLineCancelled.returnedQuantity)).toBe(0)
  })

  it('completing receive -> dispose -> payment marks SalesReturn POSTED without double-posting stock', async () => {
    const inv = await createPostedInvoice('COMP', '4.0000', '25.0000')
    const lineId = inv.lines[0].id

    const stockBefore = await prisma.stockBalance.findFirst({
      where: { companyId, warehouseId, inventoryItemId, stockStatus: 'AVAILABLE' },
    })
    const qtyBefore = Number(stockBefore?.quantityOnHand ?? 0)

    const staged = await posReturnsService.executePosReturn(
      {
        originalSalesInvoiceId: inv.id.toString(),
        posTerminalId: terminalId,
        posSessionId,
        registerSessionId: regSessionId,
        refundMethod: 'CARD',
        returnReason: 'Full workflow completion',
        idempotencyKey: `RSYNC-COMP-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: lineId.toString(),
            quantityReturned: '2',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
          },
        ],
      },
      cashierId.toString(),
      { enforceRbac: false, submitOnlyForApproval: true },
    )

    const refundId = staged.refundRequest!.id
    const refundItemId = staged.refundRequest!.items[0].id
    const mgrActor = { employeeId: managerId, companyId }

    await refundApprovalService.approveRefund(mgrActor, refundId, { comments: 'OK for restock' })
    await refundInspectionService.receiveItems(mgrActor, refundId, {
      warehouseId: warehouseId.toString(),
      items: [{ refundItemId, receivedQuantity: '2.0000' }],
    })
    await refundInventoryService.recordDispositions(mgrActor, refundId, {
      dispositions: [
        {
          refundItemId,
          warehouseId: warehouseId.toString(),
          dispositionType: 'RESTOCK',
          quantity: '2.0000',
        },
      ],
    })
    await refundPaymentService.initiatePayment(mgrActor, refundId, {
      posSessionId,
      registerSessionId: regSessionId,
      executeSynchronously: true,
      payments: [
        {
          paymentMethod: 'CARD',
          amount: '50.0000',
          idempotencyKey: `RSYNC-PAY-${suffix}`,
        },
      ],
    })

    const [srCompleted, invLineCompleted, stockAfter, recent] = await Promise.all([
      prisma.salesReturn.findUniqueOrThrow({ where: { id: BigInt(staged.id) } }),
      prisma.salesInvoiceLine.findUniqueOrThrow({ where: { id: lineId } }),
      prisma.stockBalance.findFirst({
        where: { companyId, warehouseId, inventoryItemId, stockStatus: 'AVAILABLE' },
      }),
      posReturnsService.listPosReturns(companyId.toString(), {
        branchId: branchId.toString(),
        search: staged.returnNumber,
      }),
    ])

    expect(srCompleted.status).toBe('POSTED')
    expect(srCompleted.isRefunded).toBe(true)
    expect(Number(invLineCompleted.returnedQuantity)).toBe(2)
    expect(Number(stockAfter?.quantityOnHand ?? 0) - qtyBefore).toBe(2)
    expect(recent[0].refund?.status).toBe('COMPLETED')
    expect(recent[0].refund?.paymentStatus).toBe('REFUNDED')
    expect(recent[0].refund?.inventoryStatus).toBe('PROCESSED')
  })

  it('non-linked RefundRequest reject still decrements returnedQuantity normally', async () => {
    const inv = await createPostedInvoice('UNLINKED', '3.0000', '30.0000')
    const lineId = inv.lines[0].id
    const creatorActor = { employeeId: creator2Id, companyId }
    const mgrActor = { employeeId: managerId, companyId }

    const created = await refundService.createRefundRequest(creatorActor, {
      salesInvoiceId: inv.id.toString(),
      branchId: branchId.toString(),
      refundSource: 'MANAGEMENT',
      refundType: 'PARTIAL_REFUND',
      reasonId: reasonId.toString(),
      submitImmediately: true,
      idempotencyKey: `RSYNC-UNLINKED-${suffix}`,
      items: [
        {
          salesItemId: lineId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '1.0000',
        },
      ],
    })

    const invLineReserved = await prisma.salesInvoiceLine.findUniqueOrThrow({ where: { id: lineId } })
    expect(Number(invLineReserved.returnedQuantity)).toBe(1)

    await refundApprovalService.rejectRefund(
      mgrActor,
      created.id,
      { reason: 'Rejected unlinked refund' },
    )

    const invLineReleased = await prisma.salesInvoiceLine.findUniqueOrThrow({ where: { id: lineId } })
    expect(Number(invLineReleased.returnedQuantity)).toBe(0)
  })
})
