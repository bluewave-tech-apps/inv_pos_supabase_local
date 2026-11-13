/**
 * Integration & Security Tests: POS Dashboards, Branch-Scoped Financial Reports,
 * Auditor Read-Only Enforcement, Offline Sync Limits, Idempotency & Conflict Resolution
 * Feature: 014-pos-management-module (US7: T053)
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service'
import { customerService } from '@/modules/sales/services/customer.service'
import { posApprovalService } from '@/modules/pos/services/pos-approval.service'
import { PosAuthorizationError } from '@/modules/pos/services/pos-authorization.service'
import { posEmployeeService } from '@/modules/pos/services/pos-employee.service'
import { posOfflineSyncService } from '@/modules/pos/services/pos-offline-sync.service'
import { posRegisterService } from '@/modules/pos/services/pos-register.service'
import { posReportsService } from '@/modules/pos/services/pos-reports.service'
import { posSalesService } from '@/modules/pos/services/pos-sales.service'
import { posSessionService } from '@/modules/pos/services/pos-session.service'
import { posSettingsService } from '@/modules/pos/services/pos-settings.service'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'

describe('US7: POS Dashboards, Branch-Scoped Reports, Audit Logs & Offline Sync', () => {
  const suffix = Date.now().toString().slice(-6)
  const stockEngine = new StockPostingEngine()

  let companyId: bigint
  let adminActorId: bigint
  let branch1Id: bigint
  let branch2Id: bigint
  let store1Id: string
  let store2Id: string
  let wh1Id: bigint
  let wh2Id: bigint
  let currencyId: number
  let pieceUomId: bigint

  let terminal1Id: string // allowOfflineSales: true
  let terminal2Id: string // allowOfflineSales: false (Branch 2)
  let reg1Id: string
  let reg2Id: string
  let regSess1Id: string
  let regSess2Id: string
  let posSess1Id: string
  let posSess2Id: string

  let cashierId: bigint
  let branch1MgrId: bigint
  let auditorId: bigint
  let globalMgrId: bigint

  let customerId: string
  let item1Id: bigint
  let item2Id: bigint

  async function ensureRoleAndPerms(
    roleKey: string,
    roleName: string,
    permKeys: Array<{ key: string; resource: string; action: string }>
  ) {
    const mod = await prisma.module.findFirst({ orderBy: { id: 'asc' } })
    const modId = mod?.id ?? 1
    let role = await prisma.role.findUnique({ where: { key: roleKey } })
    if (!role) {
      role = await prisma.role.create({
        data: { key: roleKey, name: roleName, roleType: 'BUSINESS', isActive: true },
      })
    }
    for (const p of permKeys) {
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

  async function createItemWithStock(codeTag: string, whId: bigint, qty: string) {
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } })
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-REP-${codeTag}-${suffix}`,
        name: `=POS Report Item ${codeTag} ${suffix}`, // Intentionally begins with '=' to test CSV sanitization
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUomId,
        primarySku: `SKU-REP-${codeTag}-${suffix}`,
      },
    })
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-REP-${codeTag}-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-REP-${codeTag}-${suffix}`,
        baseUomId: pieceUomId,
        isActive: true,
      },
    })
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-REP-${codeTag}-${suffix}`,
        stockUomId: pieceUomId,
        status: 'ACTIVE',
      },
    })

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: whId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'POS_REP_SEED',
        referenceId: `SEED-${codeTag}-${suffix}`,
        idempotencyKey: `POS-REP-SEED-${codeTag}-${whId.toString()}-${suffix}`,
        lines: [
          {
            inventoryItemId: invItem.id.toString(),
            warehouseId: whId.toString(),
            quantity: qty,
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '15.0000',
          },
        ],
      },
      adminActorId.toString()
    )

    return invItem.id
  }

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow()
    const currency = await prisma.currency.findFirstOrThrow()
    currencyId = currency.id
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } })
    pieceUomId = uom.id
    const actor = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })
    adminActorId = actor.id

    // Create 2 distinct branches + stores + warehouses
    const [b1, b2] = await Promise.all([
      prisma.branch.create({
        data: {
          companyId,
          branchCode: `BR1-REP-${suffix}`,
          name: `Branch One ${suffix}`,
          branchTypeId: branchType.id,
          isActive: true,
        },
      }),
      prisma.branch.create({
        data: {
          companyId,
          branchCode: `BR2-REP-${suffix}`,
          name: `Branch Two ${suffix}`,
          branchTypeId: branchType.id,
          isActive: true,
        },
      }),
    ])
    branch1Id = b1.id
    branch2Id = b2.id

    const [s1, s2] = await Promise.all([
      prisma.store.create({
        data: {
          branchId: branch1Id,
          storeCode: `ST1-REP-${suffix}`,
          name: `Store One ${suffix}`,
          storeType: 'RETAIL',
          currencyId,
          allowReturns: true,
          isActive: true,
        },
      }),
      prisma.store.create({
        data: {
          branchId: branch2Id,
          storeCode: `ST2-REP-${suffix}`,
          name: `Store Two ${suffix}`,
          storeType: 'RETAIL',
          currencyId,
          allowReturns: true,
          isActive: true,
        },
      }),
    ])
    store1Id = s1.id
    store2Id = s2.id

    const [w1, w2] = await Promise.all([
      prisma.warehouse.create({
        data: {
          branchId: branch1Id,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH1-REP-${suffix}`,
          name: `WH Branch 1 ${suffix}`,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId: branch2Id,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH2-REP-${suffix}`,
          name: `WH Branch 2 ${suffix}`,
        },
      }),
    ])
    wh1Id = w1.id
    wh2Id = w2.id

    await prisma.storeWarehouse.createMany({
      data: [
        {
          storeId: store1Id,
          warehouseId: wh1Id,
          isDefaultSalesSource: true,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
        {
          storeId: store2Id,
          warehouseId: wh2Id,
          isDefaultSalesSource: true,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
      ],
    })

    const [t1, t2] = await Promise.all([
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: adminActorId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `TERM1-REP-${suffix}`,
          name: `Branch 1 Offline Terminal ${suffix}`,
          storeId: store1Id,
          defaultWarehouseId: wh1Id.toString(),
          allowOfflineSales: true,
          allowCashSales: true,
          allowCardSales: true,
          inventoryAvailabilityPolicy: 'BLOCK',
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: adminActorId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `TERM2-REP-${suffix}`,
          name: `Branch 2 Online Terminal ${suffix}`,
          storeId: store2Id,
          defaultWarehouseId: wh2Id.toString(),
          allowOfflineSales: false,
          allowCashSales: true,
          allowCardSales: true,
          inventoryAvailabilityPolicy: 'BLOCK',
        },
      }),
    ])
    terminal1Id = t1.id
    terminal2Id = t2.id

    // Configure strict OFFLINE limits on Terminal 1
    await posSettingsService.bulkUpsertSettings({
      companyId,
      actorEmployeeId: adminActorId,
      data: {
        scopeType: 'TERMINAL',
        posTerminalId: terminal1Id,
        settingGroup: 'OFFLINE',
        entries: [
          { settingKey: 'max_offline_sale_amount', settingValue: 200 },
          { settingKey: 'max_offline_queue_count', settingValue: 2 },
          { settingKey: 'max_offline_hours', settingValue: 24 },
          { settingKey: 'sync_batch_size', settingValue: 10 },
        ],
      },
    })

    // Payment methods enabled on both terminals
    await prisma.posTerminalPaymentMethod.createMany({
      data: [
        {
          companyId,
          posTerminalId: terminal1Id,
          paymentMethod: 'CASH',
          isEnabled: true,
          allowRefund: true,
          displayOrder: 1,
        },
        {
          companyId,
          posTerminalId: terminal1Id,
          paymentMethod: 'CARD',
          isEnabled: true,
          allowRefund: true,
          displayOrder: 2,
        },
        {
          companyId,
          posTerminalId: terminal2Id,
          paymentMethod: 'CASH',
          isEnabled: true,
          allowRefund: true,
          displayOrder: 1,
        },
      ],
    })

    // Setup distinct roles & employees
    const [cashierRole, brMgrRole, auditorRole, globalMgrRole] = await Promise.all([
      ensureRoleAndPerms(`rep_cashier_${suffix}`, 'Report Test Cashier', [
        { key: 'pos.sale.create', resource: 'pos_sale', action: 'create' },
        { key: 'pos.offline.transact', resource: 'pos_offline', action: 'transact' },
        { key: 'pos.offline.sync', resource: 'pos_offline', action: 'sync' },
        { key: 'pos.offline.queue.view', resource: 'pos_offline', action: 'view' },
        { key: 'pos.session.open', resource: 'pos_session', action: 'open' },
      ]),
      ensureRoleAndPerms(`rep_br_mgr_${suffix}`, 'Report Branch Manager', [
        { key: 'pos.admin.view', resource: 'pos_admin', action: 'view' },
        { key: 'pos.admin.dashboard.view', resource: 'pos_admin', action: 'dashboard' },
        { key: 'pos.admin.audit.view', resource: 'pos_audit', action: 'view' },
        { key: 'pos.reports.view', resource: 'pos_reports', action: 'view' },
        { key: 'pos.reports.performance.view', resource: 'pos_reports', action: 'perf' },
        { key: 'pos.reports.register_variance.view', resource: 'pos_reports', action: 'var' },
        { key: 'pos.reports.export', resource: 'pos_reports', action: 'export' },
      ]),
      ensureRoleAndPerms(`rep_auditor_${suffix}`, 'POS Auditor ReadOnly', [
        { key: 'pos.admin.view', resource: 'pos_admin', action: 'view' },
        { key: 'pos.admin.dashboard.view', resource: 'pos_admin', action: 'dashboard' },
        { key: 'pos.admin.audit.view', resource: 'pos_audit', action: 'view' },
        { key: 'pos.reports.view', resource: 'pos_reports', action: 'view' },
        { key: 'pos.reports.performance.view', resource: 'pos_reports', action: 'perf' },
        { key: 'pos.reports.register_variance.view', resource: 'pos_reports', action: 'var' },
        { key: 'pos.offline.queue.view', resource: 'pos_offline', action: 'view' },
      ]),
      ensureRoleAndPerms(`rep_global_mgr_${suffix}`, 'POS Global Supervisor', [
        { key: 'pos.admin.view', resource: 'pos_admin', action: 'view' },
        { key: 'pos.reports.view', resource: 'pos_reports', action: 'view' },
        { key: 'pos.reports.export', resource: 'pos_reports', action: 'export' },
        { key: 'pos.offline.conflict.resolve', resource: 'pos_offline', action: 'resolve' },
        { key: 'pos.offline.conflict.discard', resource: 'pos_offline', action: 'discard' },
        { key: 'pos.approval.grant', resource: 'pos_approval', action: 'grant' },
      ]),
    ])

    const [cEmp, bmEmp, audEmp, gmEmp] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `REP-CSH-${suffix}`,
          firstName: '=Cashier',
          lastName: `Tariq ${suffix}`,
          email: `tariq.rep.${suffix}@pos.test`,
          primaryBranchId: branch1Id,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `REP-BM-${suffix}`,
          firstName: 'Nadia',
          lastName: 'BranchMgr',
          email: `nadia.rep.${suffix}@pos.test`,
          primaryBranchId: branch1Id,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `REP-AUD-${suffix}`,
          firstName: 'Karim',
          lastName: 'Auditor',
          email: `karim.rep.${suffix}@pos.test`,
          primaryBranchId: branch1Id,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `REP-GM-${suffix}`,
          firstName: 'Salma',
          lastName: 'GlobalMgr',
          email: `salma.rep.${suffix}@pos.test`,
          primaryBranchId: branch1Id,
          status: 'ACTIVE',
        },
      }),
    ])
    cashierId = cEmp.id
    branch1MgrId = bmEmp.id
    auditorId = audEmp.id
    globalMgrId = gmEmp.id

    await Promise.all([
      // Cashier & Branch Manager scoped to branch 1/2 accordingly
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: cashierId,
          roleId: cashierRole.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: branch1MgrId,
          roleId: brMgrRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: { scopeType: 'BRANCH', branchId: branch1Id } },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: auditorId,
          roleId: auditorRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: { scopeType: 'BRANCH', branchId: branch1Id } },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: globalMgrId,
          roleId: globalMgrRole.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
        },
      }),
    ])

    await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId: adminActorId,
      data: { terminalId: terminal1Id, employeeId: cashierId.toString(), isPrimary: true },
    })
    await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId: adminActorId,
      data: { terminalId: terminal2Id, employeeId: cashierId.toString(), isPrimary: false },
    })

    // Registers & sessions
    const [r1, r2] = await Promise.all([
      posRegisterService.createCashRegister({
        companyId,
        actorEmployeeId: adminActorId,
        data: { storeId: store1Id, registerCode: `DRW1-REP-${suffix}`, name: 'Reg 1', currencyId },
      }),
      posRegisterService.createCashRegister({
        companyId,
        actorEmployeeId: adminActorId,
        data: { storeId: store2Id, registerCode: `DRW2-REP-${suffix}`, name: 'Reg 2', currencyId },
      }),
    ])
    reg1Id = r1.id
    reg2Id = r2.id

    await Promise.all([
      posRegisterService.pairTerminalRegister({
        companyId,
        actorEmployeeId: adminActorId,
        data: { posTerminalId: terminal1Id, cashRegisterId: reg1Id, isDefault: true, isActive: true },
      }),
      posRegisterService.pairTerminalRegister({
        companyId,
        actorEmployeeId: adminActorId,
        data: { posTerminalId: terminal2Id, cashRegisterId: reg2Id, isDefault: true, isActive: true },
      }),
    ])

    const rs1 = await posRegisterService.openRegisterSession({
      companyId,
      actorEmployeeId: cashierId,
      data: { cashRegisterId: reg1Id, posTerminalId: terminal1Id, openingBalance: '200.00' },
    })
    const rs2 = await posRegisterService.openRegisterSession({
      companyId,
      actorEmployeeId: cashierId,
      data: { cashRegisterId: reg2Id, posTerminalId: terminal2Id, openingBalance: '300.00' },
    })
    regSess1Id = rs1.id
    regSess2Id = rs2.id

    const [ps1, ps2] = await Promise.all([
      posSessionService.openOperatingSession({
        companyId,
        actorEmployeeId: cashierId,
        data: { terminalId: terminal1Id, registerSessionId: regSess1Id, openingFloat: '200.00' },
      }),
      posSessionService.openOperatingSession({
        companyId,
        actorEmployeeId: cashierId,
        data: { terminalId: terminal2Id, registerSessionId: regSess2Id, openingFloat: '300.00' },
      }),
    ])
    posSess1Id = ps1.session.id
    posSess2Id = ps2.session.id

    const customer = await customerService.createCustomer({
      companyId: companyId.toString(),
      branchId: branch1Id.toString(),
      code: `CUST-REP-${suffix}`,
      name: `POS Reports Buyer ${suffix}`,
      creditLimit: '5000.0000',
      paymentTermsDays: 15,
    })
    customerId = customer.id

    item1Id = await createItemWithStock('A1', wh1Id, '15.0000')
    item2Id = await createItemWithStock('B2', wh2Id, '15.0000')
  })

  afterAll(async () => {
    try {
      await prisma.posEmployeeShift.deleteMany({
        where: { employeeId: { in: [cashierId, branch1MgrId, auditorId, globalMgrId] } },
      })
    } catch {
      // Ignore cleanup constraints
    }
  })

  it('1. Aggregates live Dashboard KPIs, Terminal Z-Report, Employee Performance, Cash Variance & sanitized CSV exports', async () => {
    // Perform one split sale on Terminal 1 (Branch 1) and one cash sale on Terminal 2 (Branch 2)
    await posSalesService.executeCheckout(
      {
        posTerminalId: terminal1Id,
        posSessionId: posSess1Id,
        customerId,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `REP-CHK-B1-${suffix}`,
        items: [
          {
            inventoryItemId: item1Id.toString(),
            quantity: '2.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [
          { paymentMethod: 'CASH', amount: '40.0000' },
          { paymentMethod: 'CARD', amount: '60.0000', paymentReference: 'AUTH-REP-01' },
        ],
      },
      cashierId.toString()
    )

    await posSalesService.executeCheckout(
      {
        posTerminalId: terminal2Id,
        posSessionId: posSess2Id,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `REP-CHK-B2-${suffix}`,
        items: [
          {
            inventoryItemId: item2Id.toString(),
            quantity: '3.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '80.0000',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '240.0000' }],
      },
      cashierId.toString()
    )

    const kpis = await posReportsService.getDashboardKpis({
      companyId,
      actorEmployeeId: branch1MgrId,
      branchId: branch1Id.toString(),
      enforceRbac: true,
    })
    expect(kpis.health.totalTerminals).toBe(1)
    expect(kpis.salesSummary.invoiceCount).toBe(1)
    expect(kpis.salesSummary.netSales).toBeCloseTo(100, 2)
    expect(kpis.paymentMix.find((p) => p.paymentMethod === 'CASH')?.amount).toBeCloseTo(40, 2)
    expect(kpis.paymentMix.find((p) => p.paymentMethod === 'CARD')?.amount).toBeCloseTo(60, 2)

    const termReport = await posReportsService.getTerminalSalesReport({
      companyId,
      actorEmployeeId: globalMgrId,
      terminalId: terminal1Id,
      enforceRbac: true,
    })
    expect(termReport.rows.length).toBe(1)
    expect(termReport.rows[0].cashTotal).toBeCloseTo(40, 2)
    expect(termReport.rows[0].cardTotal).toBeCloseTo(60, 2)

    const empPerf = await posReportsService.getEmployeePerformanceReport({
      companyId,
      actorEmployeeId: branch1MgrId,
      enforceRbac: true,
    })
    const cashierRow = empPerf.rows.find((r) => r.employeeId === cashierId.toString())
    expect(cashierRow).toBeDefined()
    expect(cashierRow!.salesCount).toBeGreaterThanOrEqual(1)
    expect(cashierRow!.grossSales).toBeCloseTo(100, 2)

    // CSV export must neutralize '=' formula prefix on employee/product names
    const csvRes = await posReportsService.exportReportCsv({
      companyId,
      actorEmployeeId: branch1MgrId,
      reportType: 'EMPLOYEE_PERFORMANCE',
      enforceRbac: true,
    })
    expect(csvRes.filename).toContain('pos-employee-performance')
    expect(csvRes.content).toContain(`"'=Cashier Tariq ${suffix}"`.replace(/"/g, '') ? `'=Cashier` : `'=Cashier`)
  })

  it('2. Strictly enforces branch scope on reports and read-only enforcement for POS Auditor', async () => {
    // Branch 1 manager querying WITHOUT branch filter must ONLY receive Branch 1 totals, not Branch 2's $240
    const br1AutoKpis = await posReportsService.getDashboardKpis({
      companyId,
      actorEmployeeId: branch1MgrId,
      enforceRbac: true,
    })
    expect(br1AutoKpis.health.totalTerminals).toBe(1)
    expect(br1AutoKpis.salesSummary.netSales).toBeCloseTo(100, 2)

    // Explicitly requesting Branch 2 must throw RBAC_DENIED
    await expect(
      posReportsService.getTerminalSalesReport({
        companyId,
        actorEmployeeId: branch1MgrId,
        branchId: branch2Id.toString(),
        enforceRbac: true,
      })
    ).rejects.toThrow(PosAuthorizationError)

    // POS Auditor can read reports and immutable POS audit logs within Branch 1 scope
    const auditLogs = await posReportsService.queryAuditLogs({
      companyId,
      actorEmployeeId: auditorId,
      enforceRbac: true,
    })
    expect(auditLogs.logs.length).toBeGreaterThanOrEqual(1)

    // POS Auditor attempting mutations MUST fail RBAC enforcement
    await expect(
      posSalesService.executeCheckout(
        {
          posTerminalId: terminal1Id,
          posSessionId: posSess1Id,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          idempotencyKey: `AUD-MUTATE-${suffix}`,
          items: [
            {
              inventoryItemId: item1Id.toString(),
              quantity: '1.0000',
              unitOfMeasureId: pieceUomId.toString(),
              unitPrice: '50.0000',
              discountAmount: '0.0000',
              taxRatePercent: '0.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '50.0000' }],
        },
        auditorId.toString(),
        { enforceRbac: true }
      )
    ).rejects.toThrow(PosAuthorizationError)

    await expect(
      posApprovalService.decideApproval({
        companyId,
        approverEmployeeId: auditorId,
        enforceRbac: true,
        data: { approvalId: '00000000-0000-4000-8000-000000000001', decision: 'APPROVED' },
      })
    ).rejects.toThrow()
  })

  it('3. Enforces allowOfflineSales flag and server-authoritative OFFLINE amount/queue caps', async () => {
    // Terminal 2 has allowOfflineSales = false -> rejected
    await expect(
      posOfflineSyncService.queueAndSyncOfflineOperations({
        companyId,
        cashierEmployeeId: cashierId,
        enforceRbac: true,
        data: {
          posTerminalId: terminal2Id,
          operations: [
            {
              localOperationId: `OFF-T2-${suffix}`,
              idempotencyKey: `OFF-IDEM-T2-${suffix}`,
              operationType: 'CHECKOUT',
              offlineCreatedAt: new Date().toISOString(),
              payload: {
                posSessionId: posSess2Id,
                items: [
                  {
                    inventoryItemId: item2Id.toString(),
                    quantity: '1.0000',
                    unitOfMeasureId: pieceUomId.toString(),
                    unitPrice: '80.0000',
                  },
                ],
                payments: [{ paymentMethod: 'CASH', amount: '80.0000' }],
              },
            },
          ],
        },
      })
    ).rejects.toThrow(/Offline transactions are disabled/i)

    // Exceed max_offline_sale_amount (200) on Terminal 1 -> rejected even if cashier tries syncing $250 ticket
    await expect(
      posOfflineSyncService.queueAndSyncOfflineOperations({
        companyId,
        cashierEmployeeId: cashierId,
        enforceRbac: true,
        data: {
          posTerminalId: terminal1Id,
          operations: [
            {
              localOperationId: `OFF-CAP-${suffix}`,
              idempotencyKey: `OFF-IDEM-CAP-${suffix}`,
              operationType: 'CHECKOUT',
              offlineCreatedAt: new Date().toISOString(),
              payload: {
                posSessionId: posSess1Id,
                items: [
                  {
                    inventoryItemId: item1Id.toString(),
                    quantity: '5.0000',
                    unitOfMeasureId: pieceUomId.toString(),
                    unitPrice: '50.0000',
                  },
                ],
                payments: [{ paymentMethod: 'CASH', amount: '250.0000' }],
              },
            },
          ],
        },
      })
    ).rejects.toThrow(/max_offline_sale_amount/i)

    // Exceed max_offline_queue_count (2) -> 3 ops rejected
    await expect(
      posOfflineSyncService.queueAndSyncOfflineOperations({
        companyId,
        cashierEmployeeId: cashierId,
        enforceRbac: true,
        data: {
          posTerminalId: terminal1Id,
          operations: [1, 2, 3].map((idx) => ({
            localOperationId: `OFF-Q-${idx}-${suffix}`,
            idempotencyKey: `OFF-IDEM-Q-${idx}-${suffix}`,
            operationType: 'CHECKOUT' as const,
            offlineCreatedAt: new Date().toISOString(),
            payload: {
              posSessionId: posSess1Id,
              items: [
                {
                  inventoryItemId: item1Id.toString(),
                  quantity: '1.0000',
                  unitOfMeasureId: pieceUomId.toString(),
                  unitPrice: '40.0000',
                },
              ],
              payments: [{ paymentMethod: 'CASH', amount: '40.0000' }],
            },
          })),
        },
      })
    ).rejects.toThrow(/queue capacity/i)
  })

  it('4. Syncs offline CHECKOUT within limits cleanly and replays idempotently without double-posting', async () => {
    const localOpId = `OFF-OK-1-${suffix}`
    const idemKey = `OFF-IDEM-OK-1-${suffix}`
    const reqData = {
      posTerminalId: terminal1Id,
      operations: [
        {
          localOperationId: localOpId,
          idempotencyKey: idemKey,
          operationType: 'CHECKOUT' as const,
          offlineCreatedAt: new Date().toISOString(),
          payload: {
            posSessionId: posSess1Id,
            exchangeRate: '1.000000',
            allowPartialPayment: false,
            items: [
              {
                inventoryItemId: item1Id.toString(),
                quantity: '2.0000',
                unitOfMeasureId: pieceUomId.toString(),
                unitPrice: '50.0000',
                discountAmount: '0.0000',
                taxRatePercent: '0.00',
              },
            ],
            payments: [{ paymentMethod: 'CASH', amount: '100.0000' }],
          },
        },
      ],
    }

    const firstSync = await posOfflineSyncService.queueAndSyncOfflineOperations({
      companyId,
      cashierEmployeeId: cashierId,
      enforceRbac: true,
      data: reqData,
    })
    expect(firstSync.syncedCount).toBe(1)
    expect(firstSync.operations[0].status).toBe('SYNCED')
    const invoiceId = firstSync.operations[0].syncedInvoiceId
    expect(invoiceId).toBeTruthy()

    // Replaying exact same offline payload must NOT create duplicate invoice or deduct stock twice
    const secondSync = await posOfflineSyncService.queueAndSyncOfflineOperations({
      companyId,
      cashierEmployeeId: cashierId,
      enforceRbac: true,
      data: reqData,
    })
    expect(secondSync.syncedCount).toBe(0)
    expect(secondSync.alreadySyncedCount).toBe(1)
    expect(secondSync.operations[0].syncedInvoiceId).toBe(invoiceId)

    // Remaining stock: started with 15 - 2 (Test 1) - 2 (Offline Sync) = 11 available
    const sb = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId: wh1Id, inventoryItemId: item1Id },
    })
    expect(Number(sb.quantityOnHand.toString())).toBeCloseTo(11, 2)
  })

  it('5. Surfaces STOCK_DEPLETED offline conflicts with outbox event and enforces SoD-guarded supervisor resolution', async () => {
    // Drain 10 of remaining 11 units online so only 1 unit remains on hand
    await posSalesService.executeCheckout(
      {
        posTerminalId: terminal1Id,
        posSessionId: posSess1Id,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `REP-DRAIN-${suffix}`,
        items: [
          {
            inventoryItemId: item1Id.toString(),
            quantity: '10.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '10.0000',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '100.0000' }],
      },
      cashierId.toString()
    )

    // Sync queued offline sale asking for 3 units (stock depleted while offline!)
    const conflictBatch = await posOfflineSyncService.queueAndSyncOfflineOperations({
      companyId,
      cashierEmployeeId: cashierId,
      enforceRbac: true,
      data: {
        posTerminalId: terminal1Id,
        operations: [
          {
            localOperationId: `OFF-CONF-${suffix}`,
            idempotencyKey: `OFF-IDEM-CONF-${suffix}`,
            operationType: 'CHECKOUT',
            offlineCreatedAt: new Date().toISOString(),
            payload: {
              posSessionId: posSess1Id,
              exchangeRate: '1.000000',
              allowPartialPayment: false,
              items: [
                {
                  inventoryItemId: item1Id.toString(),
                  quantity: '3.0000',
                  unitOfMeasureId: pieceUomId.toString(),
                  unitPrice: '40.0000',
                  discountAmount: '0.0000',
                  taxRatePercent: '0.00',
                },
              ],
              payments: [{ paymentMethod: 'CASH', amount: '120.0000' }],
            },
          },
        ],
      },
    })

    expect(conflictBatch.conflictCount).toBe(1)
    const conflictOp = conflictBatch.operations[0]
    expect(conflictOp.status).toBe('CONFLICT')
    expect(conflictOp.conflictType).toBe('STOCK_DEPLETED')

    // Verify `pos.offline.sync_failed` domain outbox event was emitted atomically
    const outboxEvent = await prisma.eventOutbox.findFirst({
      where: {
        eventType: 'pos.offline.sync_failed',
        aggregateId: conflictOp.id,
      },
    })
    expect(outboxEvent).not.toBeNull()

    // SoD enforcement: cashier CANNOT resolve their own offline conflict even if ignoring RBAC
    await expect(
      posOfflineSyncService.resolveOfflineConflict({
        companyId,
        resolverEmployeeId: cashierId,
        enforceRbac: false,
        data: {
          offlineOperationId: conflictOp.id,
          resolution: 'RETRY_WITH_OVERRIDE',
          notes: 'Self-resolving attempt',
        },
      })
    ).rejects.toThrow(PosAuthorizationError)

    // Supervisor resolves offline conflict via RETRY_WITH_OVERRIDE
    const resolvedOp = await posOfflineSyncService.resolveOfflineConflict({
      companyId,
      resolverEmployeeId: globalMgrId,
      enforceRbac: true,
      data: {
        offlineOperationId: conflictOp.id,
        resolution: 'RETRY_WITH_OVERRIDE',
        notes: 'Customer already received stock prior to count adjustment.',
      },
    })

    expect(resolvedOp.status).toBe('RESOLVED')
    expect(resolvedOp.syncedInvoiceId).toBeTruthy()
    expect(resolvedOp.resolvedByEmployeeId).toBe(globalMgrId.toString())
  })
})
