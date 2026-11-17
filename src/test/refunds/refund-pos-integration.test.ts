/**
 * POS Integration Tests: Cash Session Enforcement, Supervisor PIN Override,
 * PosSessionCashMovement Totals & Unified RefundRequest Sync (T041)
 */

import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { posEmployeeService } from '@/modules/pos/services/pos-employee.service'
import { posRegisterService } from '@/modules/pos/services/pos-register.service'
import { posReturnsService } from '@/modules/pos/services/pos-returns.service'
import { posSessionService } from '@/modules/pos/services/pos-session.service'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service'

describe('POS Refund & Cash Register Integration (US3)', () => {
  const suffix = Date.now().toString().slice(-6)
  const stockEngine = new StockPostingEngine()

  let companyId: bigint
  let branchId: bigint
  let storeId: string
  let warehouseId: bigint
  let currencyId: number
  let uomId: bigint
  let cashierId: bigint
  let supervisorId: bigint
  let adminActorId: bigint
  let customerId: bigint
  let inventoryItemId: bigint
  let terminalId: string
  let regId: string
  let regSessionId: string
  let posSessionId: string

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id
    const currency = await prisma.currency.findFirstOrThrow()
    currencyId = currency.id
    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow()
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } })
    uomId = uom.id
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } })
    const adminEmp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })
    adminActorId = adminEmp.id

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `POSR-BR-${suffix}`,
        name: `POS Refund Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchId = branch.id

    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `POSR-ST-${suffix}`,
        name: `POS Refund Store ${suffix}`,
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
        warehouseCode: `POSR-WH-${suffix}`,
        name: `POS Refund Warehouse ${suffix}`,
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

    const [cashier, supervisor] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `POSR-CSH-${suffix}`,
          firstName: 'POS',
          lastName: 'Cashier',
          email: `posr.cashier.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `POSR-SUP-${suffix}`,
          firstName: 'POS',
          lastName: 'Supervisor',
          email: `posr.sup.${suffix}@test.local`,
          primaryBranch: { connect: { id: branchId } },
          status: 'ACTIVE',
        },
      }),
    ])
    cashierId = cashier.id
    supervisorId = supervisor.id

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-POSR-${suffix}`,
        name: `POS Refund Widget ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-POSR-${suffix}`,
      },
    })
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-POSR-${suffix}`,
        variantName: 'Default',
        sku: `VAR-SKU-POSR-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-POSR-${suffix}`,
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
        referenceType: 'POSR_SEED',
        referenceId: `SEED-POSR-${suffix}`,
        idempotencyKey: `POSR-SEED-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '20.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '25.0000',
          },
        ],
      },
      adminActorId.toString(),
    )

    const customer = await prisma.customer.create({
      data: {
        companyId,
        customerCode: `CUST-POSR-${suffix}`,
        name: `POS Refund Customer ${suffix}`,
        isActive: true,
        individualDetails: {
          create: { firstName: 'POS', lastName: `Refund ${suffix}` },
        },
      },
    })
    customerId = customer.id

    const terminal = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId: adminActorId,
      initialStatus: 'ACTIVE',
      data: {
        terminalCode: `TERM-POSR-${suffix}`,
        name: `POS Refund Term ${suffix}`,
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

    await posEmployeeService.setEmployeePin({
      companyId,
      actorEmployeeId: adminActorId,
      data: { employeeId: supervisorId.toString(), pin: '5824' },
    })

    const reg = await posRegisterService.createCashRegister({
      companyId,
      actorEmployeeId: adminActorId,
      data: {
        storeId,
        registerCode: `REG-POSR-${suffix}`,
        name: `POS Refund Drawer ${suffix}`,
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

    // Configure cap: refunds above 100 require supervisor approval
    await prisma.posSetting.create({
      data: {
        companyId,
        scopeType: 'TERMINAL',
        posTerminalId: terminalId,
        settingGroup: 'GENERAL',
        settingKey: 'max_refund_without_approval',
        settingValue: 100,
        updatedByEmployeeId: adminActorId,
      },
    })
  })

  it('processes immediate POS cash refund, updates PosSessionCashMovement & links unified RefundRequest', async () => {
    const inv = await prisma.salesInvoice.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        storeId,
        posTerminalId: terminalId,
        posSessionId: BigInt(posSessionId),
        registerSessionId: BigInt(regSessionId),
        customerId,
        invoiceNumber: `INV-POSR-1-${suffix}`,
        invoiceDate: new Date(),
        status: 'POSTED',
        paymentStatus: 'PAID',
        currencyId,
        exchangeRate: '1.000000',
        subtotal: '80.0000',
        discountAmount: '0.0000',
        taxAmount: '0.0000',
        grandTotal: '80.0000',
        paidAmount: '80.0000',
        outstandingAmount: '0.0000',
        cashierEmployeeId: cashierId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId,
              quantity: '2.0000',
              unitOfMeasureId: uomId,
              unitPrice: '40.0000',
              discountAmount: '0.0000',
              taxAmount: '0.0000',
              lineTotal: '80.0000',
              returnedQuantity: '0.0000',
            },
          ],
        },
      },
      include: { lines: true },
    })

    const result = await posReturnsService.executePosReturn(
      {
        originalSalesInvoiceId: inv.id.toString(),
        posTerminalId: terminalId,
        posSessionId,
        registerSessionId: regSessionId,
        refundMethod: 'CASH',
        returnReason: 'Damaged packaging on POS desk',
        idempotencyKey: `POSR-RET-1-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: inv.lines[0].id.toString(),
            quantityReturned: '1.0000',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
          },
        ],
      },
      cashierId.toString(),
      { enforceRbac: false },
    )

    expect(result.status).toBe('POSTED')
    expect(Number(result.totalRefundAmount)).toBeCloseTo(40, 2)

    const unified = (
      result as { refundRequest?: { id: string; refundNumber: string; status: string } | null }
    ).refundRequest
    expect(unified).toBeDefined()
    expect(unified?.status).toBe('COMPLETED')
    expect(unified?.refundNumber).toMatch(/RFD-/)

    const cashMovements = await prisma.posSessionCashMovement.findMany({
      where: { registerSessionId: BigInt(regSessionId), movementType: 'CASH_REFUND' },
    })
    expect(cashMovements.some((m) => Number(m.amount) === 40)).toBe(true)

    const regAfter = await prisma.posRegisterSession.findUniqueOrThrow({
      where: { id: BigInt(regSessionId) },
    })
    expect(Number(regAfter.cashRefundsTotal)).toBeCloseTo(40, 2)
    expect(Number(regAfter.expectedCash)).toBeCloseTo(460, 2)
  })

  it('requires supervisor PIN override above limit and rejects cash refund when register session is CLOSED', async () => {
    const inv2 = await prisma.salesInvoice.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        storeId,
        posTerminalId: terminalId,
        posSessionId: BigInt(posSessionId),
        registerSessionId: BigInt(regSessionId),
        customerId,
        invoiceNumber: `INV-POSR-2-${suffix}`,
        invoiceDate: new Date(),
        status: 'POSTED',
        paymentStatus: 'PAID',
        currencyId,
        exchangeRate: '1.000000',
        subtotal: '240.0000',
        discountAmount: '0.0000',
        taxAmount: '0.0000',
        grandTotal: '240.0000',
        paidAmount: '240.0000',
        outstandingAmount: '0.0000',
        cashierEmployeeId: cashierId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId,
              quantity: '2.0000',
              unitOfMeasureId: uomId,
              unitPrice: '120.0000',
              discountAmount: '0.0000',
              taxAmount: '0.0000',
              lineTotal: '240.0000',
              returnedQuantity: '0.0000',
            },
          ],
        },
      },
      include: { lines: true },
    })

    // Without PIN override, 120 > 100 cap throws APPROVAL_REQUIRED
    await expect(
      posReturnsService.executePosReturn(
        {
          originalSalesInvoiceId: inv2.id.toString(),
          posTerminalId: terminalId,
          posSessionId,
          registerSessionId: regSessionId,
          refundMethod: 'CASH',
          returnReason: 'Over limit test',
          idempotencyKey: `POSR-RET-2-FAIL-${suffix}`,
          lines: [
            {
              salesInvoiceLineId: inv2.lines[0].id.toString(),
              quantityReturned: '1.0000',
              condition: 'GOOD',
              disposition: 'RESTOCK_SELLABLE',
            },
          ],
        },
        cashierId.toString(),
        { enforceRbac: false },
      ),
    ).rejects.toThrow(/supervisor PIN or approval/i)

    // With supervisor PIN override, 120 succeeds
    const withPin = await posReturnsService.executePosReturn(
      {
        originalSalesInvoiceId: inv2.id.toString(),
        posTerminalId: terminalId,
        posSessionId,
        registerSessionId: regSessionId,
        refundMethod: 'CASH',
        returnReason: 'Over limit approved by PIN',
        supervisorEmployeeId: supervisorId.toString(),
        supervisorPin: '5824',
        overrideReason: 'Supervisor verified item',
        idempotencyKey: `POSR-RET-2-OK-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: inv2.lines[0].id.toString(),
            quantityReturned: '1.0000',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
          },
        ],
      },
      cashierId.toString(),
      { enforceRbac: false },
    )
    expect(withPin.status).toBe('POSTED')

    // Mark register session CLOSED and verify cash refund is rejected
    await prisma.posRegisterSession.update({
      where: { id: BigInt(regSessionId) },
      data: { status: 'CLOSED', closedAt: new Date() },
    })

    await expect(
      posReturnsService.executePosReturn(
        {
          originalSalesInvoiceId: inv2.id.toString(),
          posTerminalId: terminalId,
          posSessionId,
          registerSessionId: regSessionId,
          refundMethod: 'CASH',
          returnReason: 'Attempt while closed',
          idempotencyKey: `POSR-RET-2-CLOSED-${suffix}`,
          lines: [
            {
              salesInvoiceLineId: inv2.lines[0].id.toString(),
              quantityReturned: '1.0000',
              condition: 'GOOD',
              disposition: 'RESTOCK_SELLABLE',
            },
          ],
        },
        cashierId.toString(),
        { enforceRbac: false },
      ),
    ).rejects.toThrow(/OPEN register drawer session/i)
  })
})
