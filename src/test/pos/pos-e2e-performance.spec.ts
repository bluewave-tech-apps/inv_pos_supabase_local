/**
 * End-to-End POS Lifecycle Workflow & P95 Performance Benchmark Suite
 * Feature: 014-pos-management-module (Phase 10: T060)
 *
 * Exercises the complete enterprise retail lifecycle against live PostgreSQL + Prisma 7:
 *   create terminal (DRAFT -> ACTIVE) -> assign warehouse & employee -> register device & printer ->
 *   create & pair cash register -> open register session & POS operating session/shift ->
 *   lookup products -> suspend & resume cart -> execute split-payment checkout (CASH + CARD) ->
 *   verify invoice, stock movement, ledger, print log & outbox -> partial return & restock ->
 *   close register session & reconcile variance with SoD -> close POS session ->
 *   verify Dashboard KPIs, Z-report, Cash Variance, Employee Performance & CSV export ->
 *   benchmark P95 latency for barcode lookup (SC-001) & settings/pricing/checkout (SC-002).
 */

import Decimal from 'decimal.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service'
import { customerService } from '@/modules/sales/services/customer.service'
import { posDeviceService } from '@/modules/pos/services/pos-device.service'
import { posEmployeeService } from '@/modules/pos/services/pos-employee.service'
import { PosPricingService } from '@/modules/pos/services/pos-pricing.service'
import { posRegisterService } from '@/modules/pos/services/pos-register.service'
import { posReportsService } from '@/modules/pos/services/pos-reports.service'
import { posReturnsService } from '@/modules/pos/services/pos-returns.service'
import { posSalesService } from '@/modules/pos/services/pos-sales.service'
import { posSessionService } from '@/modules/pos/services/pos-session.service'
import { posSettingsService } from '@/modules/pos/services/pos-settings.service'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'

function calculatePercentile(samplesMs: number[], percentile: number): { p50: number; p95: number; max: number } {
  const sorted = [...samplesMs].sort((a, b) => a - b)
  const p50Idx = Math.max(0, Math.ceil(0.5 * sorted.length) - 1)
  const p95Idx = Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1)
  return {
    p50: Number(sorted[p50Idx].toFixed(2)),
    p95: Number(sorted[p95Idx].toFixed(2)),
    max: Number(sorted[sorted.length - 1].toFixed(2)),
  }
}

describe('T060: Full E2E POS Lifecycle & P95 Performance Benchmarks', () => {
  const suffix = `E2E${Date.now().toString().slice(-6)}`
  const stockEngine = new StockPostingEngine()

  let companyId: bigint
  let bootstrapActorId: bigint
  let branchId: bigint
  let storeId: string
  let whId: bigint
  let currencyId: number
  let pieceUomId: bigint

  let cashierEmpId: bigint
  let managerEmpId: bigint
  let customerId: string

  let prodId: bigint
  let variantId: bigint
  let invItemId: bigint
  const testBarcode = `5901234${Date.now().toString().slice(-6)}`

  let lifecycleTerminalId: string
  let benchTerminalId: string

  async function ensureRoleWithPerms(
    roleKey: string,
    roleName: string,
    perms: Array<{ key: string; resource: string; action: string }>
  ) {
    const mod = await prisma.module.findFirst({ orderBy: { id: 'asc' } })
    const modId = mod?.id ?? 1
    let role = await prisma.role.findUnique({ where: { key: roleKey } })
    if (!role) {
      role = await prisma.role.create({
        data: { key: roleKey, name: roleName, roleType: 'BUSINESS', isActive: true },
      })
    }
    for (const p of perms) {
      let perm = await prisma.permission.findUnique({ where: { key: p.key } })
      if (!perm) {
        perm = await prisma.permission.create({
          data: {
            key: p.key,
            moduleId: modId,
            resource: p.resource,
            action: p.action,
            displayName: p.key,
          },
        })
      }
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      })
    }
    return role
  }

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id
    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow()
    const currency = await prisma.currency.findFirstOrThrow()
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } })
    const category = await prisma.productCategory.findFirstOrThrow({ where: { companyId } })
    const actor = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })

    bootstrapActorId = actor.id
    currencyId = currency.id
    pieceUomId = uom.id

    const cashierRole = await ensureRoleWithPerms('cashier', 'Cashier', [
      { key: 'pos.sale.create', resource: 'pos.sale', action: 'create' },
      { key: 'pos.terminal.use', resource: 'pos.terminal', action: 'use' },
      { key: 'pos.terminal.view', resource: 'pos.terminal', action: 'view' },
      { key: 'pos.cart.suspend', resource: 'pos.cart', action: 'suspend' },
      { key: 'pos.return.create', resource: 'pos.return', action: 'create' },
      { key: 'pos.session.open', resource: 'pos.session', action: 'open' },
      { key: 'pos.session.close', resource: 'pos.session', action: 'close' },
      { key: 'pos.session.cash_movement', resource: 'pos.session', action: 'cash_movement' },
      { key: 'pos.register_session.open', resource: 'pos.register_session', action: 'open' },
      { key: 'pos.register_session.close', resource: 'pos.register_session', action: 'close' },
      { key: 'pos.register_session.cash_movement', resource: 'pos.register_session', action: 'cash_movement' },
    ])

    const managerRole = await ensureRoleWithPerms('pos_manager', 'POS Manager', [
      { key: 'pos.terminal.view', resource: 'pos.terminal', action: 'view' },
      { key: 'pos.terminal.create', resource: 'pos.terminal', action: 'create' },
      { key: 'pos.terminal.manage', resource: 'pos.terminal', action: 'manage' },
      { key: 'pos.terminal.activate', resource: 'pos.terminal', action: 'activate' },
      { key: 'pos.admin.view', resource: 'pos.admin', action: 'view' },
      { key: 'pos.admin.audit.view', resource: 'pos.admin.audit', action: 'view' },
      { key: 'pos.settings.view', resource: 'pos.settings', action: 'view' },
      { key: 'pos.settings.manage', resource: 'pos.settings', action: 'manage' },
      { key: 'pos.register_session.reconcile', resource: 'pos.register_session', action: 'reconcile' },
      { key: 'pos.reports.view', resource: 'pos.reports', action: 'view' },
      { key: 'pos.reports.performance.view', resource: 'pos.reports', action: 'performance' },
      { key: 'pos.reports.register_variance.view', resource: 'pos.reports', action: 'variance' },
      { key: 'pos.reports.export', resource: 'pos.reports', action: 'export' },
    ])

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-E2E-${suffix}`,
        name: `E2E Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchId = branch.id

    const [store, wh] = await Promise.all([
      prisma.store.create({
        data: {
          branchId,
          storeCode: `STR-E2E-${suffix}`,
          name: `Flagship Store ${suffix}`,
          storeType: 'RETAIL',
          currencyId,
          isActive: true,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-E2E-${suffix}`,
          name: `Flagship WH ${suffix}`,
        },
      }),
    ])
    storeId = store.id
    whId = wh.id

    await prisma.storeWarehouse.create({
      data: {
        storeId,
        warehouseId: whId,
        isDefaultSalesSource: true,
        approvalStatus: 'APPROVED',
        priority: 1,
        isActive: true,
      },
    })

    const [cashier, manager] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `EMP-EC-${suffix}`,
          firstName: 'Nadia',
          lastName: 'Cashier',
          email: `nadia.${suffix}@pos.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
          jobTitle: 'Cashier',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `EMP-EM-${suffix}`,
          firstName: 'Karim',
          lastName: 'Manager',
          email: `karim.${suffix}@pos.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
          jobTitle: 'Store Manager',
        },
      }),
    ])
    cashierEmpId = cashier.id
    managerEmpId = manager.id

    await Promise.all([
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: cashierEmpId,
          roleId: cashierRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: { scopeType: 'BRANCH', branchId } },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: managerEmpId,
          roleId: managerRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: { scopeType: 'BRANCH', branchId } },
        },
      }),
    ])

    const customer = await customerService.createCustomer({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      code: `CUST-E2E-${suffix}`,
      name: `E2E Loyal Shopper ${suffix}`,
      creditLimit: '10000.0000',
      paymentTermsDays: 0,
    })
    customerId = customer.id

    // Stocked product + barcode
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-E2E-${suffix}`,
        name: `Espresso Machine ${suffix}`,
        categoryId: category.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUomId,
        primarySku: `SKU-E2E-${suffix}`,
      },
    })
    prodId = prod.id
    const variant = await prisma.productVariant.create({
      data: {
        productId: prodId,
        companyId,
        variantCode: `VAR-E2E-${suffix}`,
        variantName: 'Stainless Pro',
        sku: `VSKU-E2E-${suffix}`,
        baseUomId: pieceUomId,
        isActive: true,
      },
    })
    variantId = variant.id
    await prisma.productBarcode.create({
      data: {
        companyId,
        productId: prodId,
        variantId,
        barcode: testBarcode,
        barcodeType: 'EAN13',
        uomId: pieceUomId,
        isPrimary: true,
        isActive: true,
      },
    })
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variantId,
        inventoryCode: `INV-E2E-${suffix}`,
        stockUomId: pieceUomId,
        status: 'ACTIVE',
      },
    })
    invItemId = invItem.id

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: whId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'INITIAL_SEED',
        referenceId: `SEED-E2E-${suffix}`,
        idempotencyKey: `SEED-E2E-KEY-${suffix}`,
        lines: [
          {
            inventoryItemId: invItemId.toString(),
            warehouseId: whId.toString(),
            quantity: '100.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '25.0000',
          },
        ],
      },
      bootstrapActorId.toString()
    )
  }, 45_000)

  afterAll(async () => {
    try {
      const termIds = [lifecycleTerminalId, benchTerminalId].filter(Boolean)
      if (termIds.length > 0) {
        await prisma.posTerminalEmployee.deleteMany({
          where: { posTerminalId: { in: termIds } },
        })
      }
      await prisma.employeeRoleAssignment.deleteMany({
        where: { employeeId: { in: [cashierEmpId, managerEmpId] } },
      })
    } catch {
      // Preserve financial/audit-linked records cleanly
    }
  })

  it('1. Executes full POS lifecycle end-to-end with zero rounding or stock drift and verified Z/KPI reports', async () => {
    // 1) Create DRAFT terminal -> assign warehouse -> activate
    const draftTerminal = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId: managerEmpId,
      initialStatus: 'DRAFT',
      data: {
        terminalCode: `E2E-T1-${suffix}`,
        name: `Flagship Register ${suffix}`,
        storeId,
        defaultWarehouseId: whId.toString(),
        warehouseSelectionPolicy: 'DEFAULT_ONLY',
        allowCashSales: true,
        allowCardSales: true,
        allowReturns: true,
      },
    })
    lifecycleTerminalId = draftTerminal.id
    expect(draftTerminal.status).toBe('DRAFT')

    await posTerminalService.setTerminalWarehouses({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        terminalId: lifecycleTerminalId,
        warehouses: [
          { warehouseId: whId.toString(), isDefault: true, canSell: true, canReturn: true, priority: 1, isActive: true },
        ],
      },
    })

    const activeTerminal = await posTerminalService.transitionTerminalStatus({
      companyId,
      actorEmployeeId: managerEmpId,
      data: { terminalId: lifecycleTerminalId, targetStatus: 'ACTIVE', reason: 'Store go-live' },
    })
    expect(activeTerminal.status).toBe('ACTIVE')

    // 2) Assign cashier employee + configure hierarchical receipt header + CASH/CARD payment methods
    await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId: managerEmpId,
      data: { terminalId: lifecycleTerminalId, employeeId: cashierEmpId.toString(), isPrimary: true },
    })
    await posSettingsService.upsertSetting({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        scopeType: 'TERMINAL',
        posTerminalId: lifecycleTerminalId,
        settingGroup: 'RECEIPT',
        settingKey: 'receipt_header',
        settingValue: 'FLAGSHIP E2E STORE',
      },
    })
    await posSettingsService.upsertSetting({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        scopeType: 'TERMINAL',
        posTerminalId: lifecycleTerminalId,
        settingGroup: 'GENERAL',
        settingKey: 'max_cashier_refund_amount',
        settingValue: 200,
      },
    })
    await posSettingsService.configureTerminalPaymentMethod({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        posTerminalId: lifecycleTerminalId,
        paymentMethod: 'CASH',
        isEnabled: true,
        requiresReference: false,
        allowRefund: true,
        displayOrder: 1,
      },
    })
    await posSettingsService.configureTerminalPaymentMethod({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        posTerminalId: lifecycleTerminalId,
        paymentMethod: 'CARD',
        isEnabled: true,
        requiresReference: true,
        allowRefund: true,
        displayOrder: 2,
      },
    })

    // 3) Register hardware device -> ACTIVE -> record heartbeat + configure printer
    const device = await posDeviceService.registerDevice({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        storeId,
        posTerminalId: lifecycleTerminalId,
        deviceCode: `DEV-E2E-${suffix}`,
        deviceName: `Counter Workstation ${suffix}`,
        deviceType: 'COUNTER_TERMINAL',
        hardwareFingerprint: `FP-E2E-${suffix}`,
      },
    })
    await posDeviceService.updateDeviceStatus({
      companyId,
      actorEmployeeId: managerEmpId,
      data: { deviceId: device.id, status: 'ACTIVE' },
    })
    await posDeviceService.recordHeartbeat({
      companyId,
      deviceId: device.id,
      ipAddress: '10.20.1.10',
      appVersion: '3.0.0',
    })
    const printer = await posDeviceService.configurePrinter({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        posTerminalId: lifecycleTerminalId,
        posDeviceId: device.id,
        printerName: `Epson TM-T88 ${suffix}`,
        connectionType: 'NETWORK',
        ipAddress: '10.20.1.99',
        port: 9100,
        paperSize: 'THERMAL_80MM',
        isDefault: true,
        isActive: true,
      },
    })
    expect(printer.isDefault).toBe(true)

    // 4) Create cash register -> pair -> open register session -> open POS operating session
    const register = await posRegisterService.createCashRegister({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        storeId,
        registerCode: `REG-E2E-${suffix}`,
        name: `Main Drawer ${suffix}`,
        currencyId,
      },
    })
    await posRegisterService.pairTerminalRegister({
      companyId,
      actorEmployeeId: managerEmpId,
      data: { posTerminalId: lifecycleTerminalId, cashRegisterId: register.id, isDefault: true, isActive: true },
    })
    const regSess = await posRegisterService.openRegisterSession({
      companyId,
      actorEmployeeId: cashierEmpId,
      data: {
        cashRegisterId: register.id,
        posTerminalId: lifecycleTerminalId,
        openingBalance: '250.00',
        notes: 'Morning float',
      },
    })
    const { session: posSess, shift } = await posSessionService.openOperatingSession({
      companyId,
      actorEmployeeId: cashierEmpId,
      data: {
        terminalId: lifecycleTerminalId,
        deviceId: device.id,
        registerSessionId: regSess.id,
        openingFloat: '250.00',
      },
    })
    expect(posSess.status).toBe('OPEN')
    expect(shift.status).toBe('ACTIVE')

    // 5) Product barcode lookup -> suspend cart (verifies stock untouched) -> resume & split-pay checkout
    const foundItems = await posSalesService.lookupProductsForPOS({
      companyId: companyId.toString(),
      warehouseId: whId.toString(),
      search: testBarcode,
      limit: 5,
    })
    expect(foundItems.length).toBe(1)
    expect(foundItems[0].barcode).toBe(testBarcode)
    expect(foundItems[0].quantityAvailable).toBe('100.0000')

    const suspendedCart = await posSalesService.suspendCart(
      {
        posTerminalId: lifecycleTerminalId,
        posSessionId: posSess.id,
        customerId,
        cartReference: `HOLD-E2E-${suffix}`,
        couponCodes: [],
        notes: 'Customer stepping outside',
        lines: [
          {
            inventoryItemId: invItemId.toString(),
            warehouseId: whId.toString(),
            unitOfMeasureId: pieceUomId.toString(),
            quantity: '3.0000',
            manualDiscountAmount: '0.0000',
          },
        ],
      },
      cashierEmpId.toString(),
      companyId.toString(),
      { enforceRbac: true }
    )
    expect(suspendedCart.status).toBe('SUSPENDED')

    // Split payment: 3 units @ $50 = $150 subtotal (0% tax) -> CASH $60 + CARD $90
    const checkoutResult = await posSalesService.executeCheckout(
      {
        posTerminalId: lifecycleTerminalId,
        posSessionId: posSess.id,
        registerSessionId: regSess.id,
        employeeShiftId: shift.id,
        posDeviceId: device.id,
        customerId,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `E2E-CHK-1-${suffix}`,
        resumedFromSuspendedCartId: suspendedCart.id,
        items: [
          {
            inventoryItemId: invItemId.toString(),
            quantity: '3.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [
          { paymentMethod: 'CASH', amount: '60.0000' },
          { paymentMethod: 'CARD', amount: '90.0000', paymentReference: `AUTH-E2E-${suffix}` },
        ],
      },
      cashierEmpId.toString(),
      { enforceRbac: true }
    )
    expect(checkoutResult.success).toBe(true)
    expect(checkoutResult.status).toBe('POSTED')
    expect(checkoutResult.paymentStatus).toBe('PAID')
    expect(checkoutResult.totalAmount).toBe('150.0000')
    expect(checkoutResult.paymentIds.length).toBe(2)

    // Verify stock deducted 100 -> 97, suspended cart COMPLETED, ledger & print log recorded
    const [balAfterSale, ledgerRows, printLogs, updatedHold] = await Promise.all([
      prisma.stockBalance.findFirstOrThrow({
        where: { companyId, warehouseId: whId, inventoryItemId: invItemId, stockStatus: 'AVAILABLE' },
      }),
      prisma.inventoryLedgerEntry.findMany({
        where: { transactionId: BigInt(checkoutResult.inventoryTransactionId) },
      }),
      prisma.documentPrintLog.findMany({
        where: { companyId, documentType: 'SALES_INVOICE', documentId: BigInt(checkoutResult.invoiceId) },
      }),
      prisma.posSuspendedCart.findUniqueOrThrow({ where: { id: suspendedCart.id } }),
    ])
    expect(new Decimal(balAfterSale.quantityOnHand.toString()).toFixed(4)).toBe('97.0000')
    expect(ledgerRows.length).toBe(1)
    expect(printLogs.length).toBeGreaterThanOrEqual(1)
    expect(updatedHold.status).toBe('COMPLETED')

    // 6) Partial return of 1 unit ($50 CASH refund -> restocked 97 -> 98)
    const invLine = await prisma.salesInvoiceLine.findFirstOrThrow({
      where: { salesInvoiceId: BigInt(checkoutResult.invoiceId) },
    })
    const retResult = await posReturnsService.executePosReturn(
      {
        posTerminalId: lifecycleTerminalId,
        posSessionId: posSess.id,
        registerSessionId: regSess.id,
        originalSalesInvoiceId: checkoutResult.invoiceId,
        lines: [
          {
            salesInvoiceLineId: invLine.id.toString(),
            quantityReturned: '1.0000',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
          },
        ],
        refundMethod: 'CASH',
        idempotencyKey: `E2E-RET-1-${suffix}`,
        returnReason: 'Customer bought wrong size',
      },
      cashierEmpId,
      { enforceRbac: true }
    )
    expect(retResult.status).toBe('POSTED')

    const balAfterReturn = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId: whId, inventoryItemId: invItemId, stockStatus: 'AVAILABLE' },
    })
    expect(new Decimal(balAfterReturn.quantityOnHand.toString()).toFixed(4)).toBe('98.0000')

    // 7) Safe drop + blind-count close register session + SoD manager reconciliation + close operating session
    await posRegisterService.recordRegisterCashMovement({
      companyId,
      actorEmployeeId: cashierEmpId,
      data: {
        registerSessionId: regSess.id,
        posSessionId: posSess.id,
        movementType: 'CASH_OUT',
        amount: '10.00',
        reason: 'Till drop envelope #1',
      },
    })
    // Expected cash = 250 (open) + 60 (cash sale) - 50 (cash refund) - 10 (cash out) = 250.00
    // Count 245.00 to exercise -$5.00 variance + SoD manager approval workflow
    const closedReg = await posRegisterService.closeRegisterSession({
      companyId,
      actorEmployeeId: cashierEmpId,
      data: {
        registerSessionId: regSess.id,
        actualCash: '245.00',
        closingNotes: 'End of day drawer count',
      },
    })
    expect(Number(closedReg.expectedCash)).toBeCloseTo(250, 2)
    expect(Number(closedReg.cashVariance)).toBeCloseTo(-5, 2)

    const reconciledReg = await posRegisterService.reconcileRegisterSession({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        registerSessionId: regSess.id,
        decisionNotes: 'Verified missing $5 coin roll variance',
      },
    })
    expect(reconciledReg.status).toBe('RECONCILED')

    const closedPosSess = await posSessionService.closeOperatingSession({
      companyId,
      actorEmployeeId: cashierEmpId,
      data: {
        posSessionId: posSess.id,
        closingNotes: 'Shift complete',
      },
    })
    expect(closedPosSess.status).toBe('CLOSED')

    // 8) Verify Reports & CSV export reflect the exact lifecycle numbers
    const [kpis, zReport, varianceRep, perfRep, csv] = await Promise.all([
      posReportsService.getDashboardKpis({
        companyId,
        actorEmployeeId: managerEmpId,
        branchId: branchId.toString(),
        enforceRbac: true,
      }),
      posReportsService.getTerminalSalesReport({
        companyId,
        actorEmployeeId: managerEmpId,
        branchId: branchId.toString(),
        terminalId: lifecycleTerminalId,
        enforceRbac: true,
      }),
      posReportsService.getCashVarianceReport({
        companyId,
        actorEmployeeId: managerEmpId,
        branchId: branchId.toString(),
        onlyWithVariance: true,
        enforceRbac: true,
      }),
      posReportsService.getEmployeePerformanceReport({
        companyId,
        actorEmployeeId: managerEmpId,
        branchId: branchId.toString(),
        enforceRbac: true,
      }),
      posReportsService.exportReportCsv({
        companyId,
        actorEmployeeId: managerEmpId,
        branchId: branchId.toString(),
        terminalId: lifecycleTerminalId,
        reportType: 'DAILY_SALES',
        enforceRbac: true,
      }),
    ])

    expect(kpis.salesSummary.invoiceCount).toBe(1)
    expect(kpis.salesSummary.grossSales).toBeCloseTo(150, 2)
    expect(kpis.salesSummary.returnsTotal).toBeCloseTo(50, 2)
    expect(kpis.salesSummary.netSales).toBeCloseTo(150, 2)
    expect(kpis.salesSummary.cashVarianceTotal).toBeCloseTo(-5, 2)
    expect(zReport.rows.length).toBeGreaterThanOrEqual(1)
    expect(zReport.rows[0].cashTotal).toBeCloseTo(60, 2)
    expect(zReport.rows[0].cardTotal).toBeCloseTo(90, 2)
    expect(varianceRep.rows.some((r) => r.registerSessionId === regSess.id && r.cashVariance === -5)).toBe(true)
    expect(
      perfRep.rows.some(
        (r) => r.employeeId === cashierEmpId.toString() && r.salesCount === 1 && r.returnsProcessed === 1
      )
    ).toBe(true)
    expect(csv.mimeType).toBe('text/csv;charset=utf-8')
    expect(csv.content).toContain(`E2E-T1-${suffix}`)
  }, 45_000)

  it('2. Meets SC-001 (<500ms P95 barcode/SKU lookup) & SC-002 (<500ms P95 settings/pricing/checkout) latency targets', async () => {
    const benchTerm = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId: managerEmpId,
      initialStatus: 'ACTIVE',
      data: {
        terminalCode: `E2E-B1-${suffix}`,
        name: `Benchmark Terminal ${suffix}`,
        storeId,
        defaultWarehouseId: whId.toString(),
      },
    })
    benchTerminalId = benchTerm.id

    await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId: managerEmpId,
      data: { terminalId: benchTerminalId, employeeId: cashierEmpId.toString(), isPrimary: true },
    })

    const { session: benchSess } = await posSessionService.openOperatingSession({
      companyId,
      actorEmployeeId: cashierEmpId,
      data: { terminalId: benchTerminalId, openingFloat: '100.00' },
    })

    // Warmup passes to initialize connection pool & statement plans
    await posSalesService.lookupProductsForPOS({
      companyId: companyId.toString(),
      warehouseId: whId.toString(),
      search: testBarcode,
      limit: 10,
    })
    await posSettingsService.resolveEffectiveSettings({
      companyId,
      branchId: branchId.toString(),
      storeId,
      posTerminalId: benchTerminalId,
    })
    await PosPricingService.resolveScannedItemPrice({
      companyId: companyId.toString(),
      productId: prodId.toString(),
      productVariantId: variantId.toString(),
      unitOfMeasureId: pieceUomId.toString(),
      quantity: '1',
      customerId,
      posTerminalId: benchTerminalId,
      storeId,
      branchId: branchId.toString(),
    })

    // Benchmark 1: Barcode / Product Lookup (SC-001: P95 < 500ms)
    const lookupLatencies: number[] = []
    for (let i = 0; i < 15; i++) {
      const t0 = performance.now()
      const res = await posSalesService.lookupProductsForPOS({
        companyId: companyId.toString(),
        warehouseId: whId.toString(),
        search: testBarcode,
        limit: 10,
      })
      lookupLatencies.push(performance.now() - t0)
      expect(res.length).toBeGreaterThanOrEqual(1)
    }
    const lookupStats = calculatePercentile(lookupLatencies, 95)

    // Benchmark 2: 4-Tier Settings + Authoritative Price Resolution (SC-002: P95 < 500ms)
    const pricingLatencies: number[] = []
    for (let i = 0; i < 15; i++) {
      const t0 = performance.now()
      await posSettingsService.resolveEffectiveSettings({
        companyId,
        branchId: branchId.toString(),
        storeId,
        posTerminalId: benchTerminalId,
      })
      await PosPricingService.resolveScannedItemPrice({
        companyId: companyId.toString(),
        productId: prodId.toString(),
        productVariantId: variantId.toString(),
        unitOfMeasureId: pieceUomId.toString(),
        quantity: '1',
        customerId,
        posTerminalId: benchTerminalId,
        storeId,
        branchId: branchId.toString(),
      })
      pricingLatencies.push(performance.now() - t0)
    }
    const pricingStats = calculatePercentile(pricingLatencies, 95)

    // Benchmark 3: Atomic Transactional Checkout (warmed warmup + 10 runs, SC-002 P95 < 500ms)
    await posSalesService.executeCheckout(
      {
        posTerminalId: benchTerminalId,
        posSessionId: benchSess.id,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `BENCH-WARM-${suffix}`,
        items: [
          {
            inventoryItemId: invItemId.toString(),
            quantity: '1.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '50.0000' }],
      },
      cashierEmpId.toString(),
      { enforceRbac: true }
    )

    const checkoutLatencies: number[] = []
    for (let i = 0; i < 10; i++) {
      const t0 = performance.now()
      const res = await posSalesService.executeCheckout(
        {
          posTerminalId: benchTerminalId,
          posSessionId: benchSess.id,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          idempotencyKey: `BENCH-CHK-${i}-${suffix}`,
          items: [
            {
              inventoryItemId: invItemId.toString(),
              quantity: '1.0000',
              unitOfMeasureId: pieceUomId.toString(),
              unitPrice: '50.0000',
              discountAmount: '0.0000',
              taxRatePercent: '0.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '50.0000' }],
        },
        cashierEmpId.toString(),
        { enforceRbac: true }
      )
      checkoutLatencies.push(performance.now() - t0)
      expect(res.success).toBe(true)
    }
    const checkoutStats = calculatePercentile(checkoutLatencies, 95)

    console.info(
      JSON.stringify({
        benchmark: 'T060-POS-Latency',
        lookupMs: lookupStats,
        settingsAndPricingMs: pricingStats,
        atomicCheckoutMs: checkoutStats,
      })
    )

    expect(lookupStats.p95).toBeLessThan(500)
    expect(pricingStats.p95).toBeLessThan(500)
    expect(checkoutStats.p95).toBeLessThan(500)

    await posSessionService.closeOperatingSession({
      companyId,
      actorEmployeeId: cashierEmpId,
      data: { posSessionId: benchSess.id, closingNotes: 'Benchmark complete' },
    })
  }, 45_000)
})
