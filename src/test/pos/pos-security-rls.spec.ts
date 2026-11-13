/**
 * Security & Supabase RLS Negative Verification Suite
 * Feature: 014-pos-management-module (Phase 10: T059)
 *
 * Verifies all 12 security attack vectors against real PostgreSQL, Prisma 7,
 * Supabase RLS policies/helpers, DB immutability & constraint triggers,
 * RBAC/ABAC evaluators, SoD guards, and TanStack REST API route handlers:
 *  1. Unauthorized employee (no POS role) & cross-company tenant isolation
 *  2. Unassigned terminal operator rejected
 *  3. Cross-branch privilege & report isolation
 *  4. Unauthorized warehouse access (ABAC + DB trigger trg_validate_pos_terminal_warehouse)
 *  5. Cashier attempting manager operations & self-approval SoD block
 *  6. Unauthorized / over-cap refund & disabled-returns terminal
 *  7. Expired terminal assignment rejected
 *  8. Inactive / suspended employee rejected
 *  9. Suspended terminal & revoked hardware device rejected
 * 10. Direct API bypass (HTTP route handlers 403/400 & client-spoofed pricing/quantity)
 * 11. Supabase RLS bypass & immutable ledger/cash-movement trigger verification
 * 12. PIN brute-force lockout & security audit trail
 */

import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service'
import * as tenantContextModule from '@/modules/products/api/tenant-context.server'
import { Route as CheckoutRoute } from '@/routes/api/pos/checkout/index'
import { Route as ReportsRoute } from '@/routes/api/pos/reports/index'
import { Route as SettingsRoute } from '@/routes/api/pos/settings/index'
import { Route as TerminalsRoute } from '@/routes/api/pos/terminals/index'
import { posApprovalService } from '@/modules/pos/services/pos-approval.service'
import {
  PosAuthorizationError,
  posAuthorizationService,
} from '@/modules/pos/services/pos-authorization.service'
import { posDeviceService } from '@/modules/pos/services/pos-device.service'
import { posEmployeeService } from '@/modules/pos/services/pos-employee.service'
import { posOfflineSyncService } from '@/modules/pos/services/pos-offline-sync.service'
import { PosPinError, posPinService } from '@/modules/pos/services/pos-pin.service'
import { posRegisterService } from '@/modules/pos/services/pos-register.service'
import { posReportsService } from '@/modules/pos/services/pos-reports.service'
import { posReturnsService } from '@/modules/pos/services/pos-returns.service'
import { posSalesService } from '@/modules/pos/services/pos-sales.service'
import { posSessionService } from '@/modules/pos/services/pos-session.service'
import { posSettingsService } from '@/modules/pos/services/pos-settings.service'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'

describe('T059: POS Security & Supabase RLS Negative Verification (12 Attack Vectors)', () => {
  const suffix = `SEC${Date.now().toString().slice(-6)}`
  const stockEngine = new StockPostingEngine()

  let companyId: bigint
  let otherCompanyId: bigint
  let otherBranchId: bigint
  let otherStoreId: string
  let otherWhId: bigint
  let otherTerminalId: string
  let otherEmpId: bigint
  let otherEmpAuthUuid: string

  let branchAId: bigint
  let branchBId: bigint
  let storeAId: string
  let storeBId: string
  let whAId: bigint
  let whSecAId: bigint
  let whUnmappedId: bigint
  let whBId: bigint
  let currencyId: number
  let pieceUomId: bigint

  let termA1Id: string // Active, DEFAULT_ONLY, returns enabled
  let termA2Id: string // Active in same Branch A/Store A, cashierA NOT assigned
  let termB1Id: string // Active in Branch B
  let termSuspId: string // Transitioned to SUSPENDED
  let termNoReturnId: string // Active, allowReturns: false
  let deviceA1Id: string
  let deviceRevokedId: string
  let regA1Id: string
  let regSessA1Id: string
  let posSessA1Id: string
  let posSessA2Id: string
  let posSessNoReturnId: string
  let cashMovementId: bigint

  let cashierAEmpId: bigint
  let cashierAAuthUuid: string
  let cashierBEmpId: bigint
  let noRoleEmpId: bigint
  let expiredEmpId: bigint
  let suspendedEmpId: bigint
  let managerAEmpId: bigint
  let managerAAuthUuid: string

  let itemAId: bigint
  let postedInvoiceId: string
  let postedInvoiceLineId: string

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
    const country = await prisma.country.findFirstOrThrow()
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } })
    const category = await prisma.productCategory.findFirstOrThrow({ where: { companyId } })
    const bootstrapActor = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })

    currencyId = currency.id
    pieceUomId = uom.id

    // Ensure cashier & manager roles exist with explicit POS permissions
    const cashierRole = await ensureRoleWithPerms('cashier', 'Cashier', [
      { key: 'pos.sale.create', resource: 'pos.sale', action: 'create' },
      { key: 'pos.terminal.use', resource: 'pos.terminal', action: 'use' },
      { key: 'pos.terminal.view', resource: 'pos.terminal', action: 'view' },
      { key: 'pos.return.create', resource: 'pos.return', action: 'create' },
      { key: 'pos.approval.request', resource: 'pos.approval', action: 'request' },
      { key: 'pos.session.open', resource: 'pos.session', action: 'open' },
      { key: 'pos.session.close', resource: 'pos.session', action: 'close' },
      { key: 'pos.register_session.open', resource: 'pos.register_session', action: 'open' },
      { key: 'pos.register_session.close', resource: 'pos.register_session', action: 'close' },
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
      { key: 'pos.approval.approve', resource: 'pos.approval', action: 'approve' },
      { key: 'pos.return.approve', resource: 'pos.return', action: 'approve' },
      { key: 'pos.return.override', resource: 'pos.return', action: 'override' },
      { key: 'pos.session.open', resource: 'pos.session', action: 'open' },
      { key: 'pos.session.force_close', resource: 'pos.session', action: 'force_close' },
      { key: 'pos.register_session.force_close', resource: 'pos.register_session', action: 'force_close' },
      { key: 'pos.offline.conflict.resolve', resource: 'pos.offline', action: 'resolve' },
      { key: 'pos.reports.view', resource: 'pos.reports', action: 'view' },
    ])

    // Branches & Stores & Warehouses
    const [bA, bB] = await Promise.all([
      prisma.branch.create({
        data: {
          companyId,
          branchCode: `BR-SA-${suffix}`,
          name: `Security Branch A ${suffix}`,
          branchTypeId: branchType.id,
          isActive: true,
        },
      }),
      prisma.branch.create({
        data: {
          companyId,
          branchCode: `BR-SB-${suffix}`,
          name: `Security Branch B ${suffix}`,
          branchTypeId: branchType.id,
          isActive: true,
        },
      }),
    ])
    branchAId = bA.id
    branchBId = bB.id

    const [sA, sB, wA, wSecA, wUnmap, wB] = await Promise.all([
      prisma.store.create({
        data: {
          branchId: branchAId,
          storeCode: `STR-SA-${suffix}`,
          name: `Security Store A ${suffix}`,
          storeType: 'RETAIL',
          currencyId,
          isActive: true,
        },
      }),
      prisma.store.create({
        data: {
          branchId: branchBId,
          storeCode: `STR-SB-${suffix}`,
          name: `Security Store B ${suffix}`,
          storeType: 'RETAIL',
          currencyId,
          isActive: true,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId: branchAId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-SA-${suffix}`,
          name: `Security Primary WH A ${suffix}`,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId: branchAId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-SA2-${suffix}`,
          name: `Security Secondary WH A ${suffix}`,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId: branchAId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-UNM-${suffix}`,
          name: `Unmapped Store WH ${suffix}`,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId: branchBId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-SB-${suffix}`,
          name: `Security WH B ${suffix}`,
        },
      }),
    ])
    storeAId = sA.id
    storeBId = sB.id
    whAId = wA.id
    whSecAId = wSecA.id
    whUnmappedId = wUnmap.id
    whBId = wB.id

    // Note: whUnmappedId is deliberately NOT mapped into store_warehouses
    await prisma.storeWarehouse.createMany({
      data: [
        {
          storeId: storeAId,
          warehouseId: whAId,
          isDefaultSalesSource: true,
          approvalStatus: 'APPROVED',
          priority: 1,
          isActive: true,
        },
        {
          storeId: storeAId,
          warehouseId: whSecAId,
          isDefaultSalesSource: false,
          approvalStatus: 'APPROVED',
          priority: 2,
          isActive: true,
        },
        {
          storeId: storeBId,
          warehouseId: whBId,
          isDefaultSalesSource: true,
          approvalStatus: 'APPROVED',
          priority: 1,
          isActive: true,
        },
      ],
    })

    // Isolated second company for strict tenant & Supabase RLS boundary checks
    const otherCompany = await prisma.company.create({
      data: {
        code: `CO-${suffix}`,
        legalName: `Other Tenant Corp ${suffix}`,
        countryId: country.id,
        defaultCurrencyId: currencyId,
        isActive: true,
      },
    })
    otherCompanyId = otherCompany.id
    const oBranch = await prisma.branch.create({
      data: {
        companyId: otherCompanyId,
        branchCode: `BR-OT-${suffix}`,
        name: `Other Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    otherBranchId = oBranch.id
    const oStore = await prisma.store.create({
      data: {
        branchId: otherBranchId,
        storeCode: `STR-OT-${suffix}`,
        name: `Other Store ${suffix}`,
        storeType: 'RETAIL',
        currencyId,
        isActive: true,
      },
    })
    otherStoreId = oStore.id
    const oWh = await prisma.warehouse.create({
      data: {
        branchId: otherBranchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH-OT-${suffix}`,
        name: `Other WH ${suffix}`,
      },
    })
    otherWhId = oWh.id
    await prisma.storeWarehouse.create({
      data: {
        storeId: otherStoreId,
        warehouseId: otherWhId,
        isDefaultSalesSource: true,
        approvalStatus: 'APPROVED',
        priority: 1,
        isActive: true,
      },
    })
    otherEmpAuthUuid = randomUUID()
    cashierAAuthUuid = randomUUID()
    managerAAuthUuid = randomUUID()

    await prisma.$executeRawUnsafe(
      `INSERT INTO auth.users (id, email, aud, role, created_at, updated_at)
       VALUES
         ($1::uuid, $4, 'authenticated', 'authenticated', now(), now()),
         ($2::uuid, $5, 'authenticated', 'authenticated', now(), now()),
         ($3::uuid, $6, 'authenticated', 'authenticated', now(), now())
       ON CONFLICT (id) DO NOTHING`,
      otherEmpAuthUuid,
      cashierAAuthUuid,
      managerAAuthUuid,
      `other.${suffix}@pos.test`,
      `ca.${suffix}@pos.test`,
      `mgr.${suffix}@pos.test`
    )

    const oEmp = await prisma.employee.create({
      data: {
        employeeNumber: `EMP-OT-${suffix}`,
        firstName: 'Other',
        lastName: 'Tenant',
        email: `other.${suffix}@pos.test`,
        authUserId: otherEmpAuthUuid,
        primaryBranchId: otherBranchId,
        status: 'ACTIVE',
      },
    })
    otherEmpId = oEmp.id

    // Employees with UUIDs for real Supabase RLS claim evaluation
    const [cA, cB, noRole, expEmp, suspEmp, mgrA] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `EMP-CA-${suffix}`,
          firstName: 'Cashier',
          lastName: 'Alpha',
          email: `ca.${suffix}@pos.test`,
          authUserId: cashierAAuthUuid,
          primaryBranchId: branchAId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `EMP-CB-${suffix}`,
          firstName: 'Cashier',
          lastName: 'Beta',
          email: `cb.${suffix}@pos.test`,
          primaryBranchId: branchBId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `EMP-NR-${suffix}`,
          firstName: 'NoRole',
          lastName: 'User',
          email: `norole.${suffix}@pos.test`,
          primaryBranchId: branchAId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `EMP-EXP-${suffix}`,
          firstName: 'Expired',
          lastName: 'Temp',
          email: `exp.${suffix}@pos.test`,
          primaryBranchId: branchAId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `EMP-SUS-${suffix}`,
          firstName: 'Suspended',
          lastName: 'Worker',
          email: `susp.${suffix}@pos.test`,
          primaryBranchId: branchAId,
          status: 'SUSPENDED',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `EMP-MG-${suffix}`,
          firstName: 'Manager',
          lastName: 'Alpha',
          email: `mgr.${suffix}@pos.test`,
          authUserId: managerAAuthUuid,
          primaryBranchId: branchAId,
          status: 'ACTIVE',
        },
      }),
    ])
    cashierAEmpId = cA.id
    cashierBEmpId = cB.id
    noRoleEmpId = noRole.id
    expiredEmpId = expEmp.id
    suspendedEmpId = suspEmp.id
    managerAEmpId = mgrA.id

    // Bind scoped RBAC roles (notice noRole has NONE)
    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: cashierAEmpId,
        roleId: cashierRole.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: { create: { scopeType: 'BRANCH', branchId: branchAId } },
      },
    })
    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: cashierBEmpId,
        roleId: cashierRole.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: { create: { scopeType: 'BRANCH', branchId: branchBId } },
      },
    })
    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: expiredEmpId,
        roleId: cashierRole.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: { create: { scopeType: 'BRANCH', branchId: branchAId } },
      },
    })
    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: suspendedEmpId,
        roleId: cashierRole.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: { create: { scopeType: 'BRANCH', branchId: branchAId } },
      },
    })
    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: managerAEmpId,
        roleId: managerRole.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: { create: { scopeType: 'BRANCH', branchId: branchAId } },
      },
    })

    // Terminals across Store A, Store B, Other Company
    const [tA1, tA2, tB1, tSusp, tNoRet, tOther] = await Promise.all([
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: bootstrapActor.id,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `TSA1-${suffix}`,
          name: `Security A1 ${suffix}`,
          storeId: storeAId,
          defaultWarehouseId: whAId.toString(),
          warehouseSelectionPolicy: 'DEFAULT_ONLY',
          allowReturns: true,
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: bootstrapActor.id,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `TSA2-${suffix}`,
          name: `Security A2 ${suffix}`,
          storeId: storeAId,
          defaultWarehouseId: whAId.toString(),
          warehouseSelectionPolicy: 'ALLOW_ALLOWED_LIST',
          allowReturns: true,
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: bootstrapActor.id,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `TSB1-${suffix}`,
          name: `Security B1 ${suffix}`,
          storeId: storeBId,
          defaultWarehouseId: whBId.toString(),
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: bootstrapActor.id,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `TSSU-${suffix}`,
          name: `Security Suspended ${suffix}`,
          storeId: storeAId,
          defaultWarehouseId: whAId.toString(),
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: bootstrapActor.id,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `TSNR-${suffix}`,
          name: `Security NoReturn ${suffix}`,
          storeId: storeAId,
          defaultWarehouseId: whAId.toString(),
          allowReturns: false,
        },
      }),
      posTerminalService.createTerminalV2({
        companyId: otherCompanyId,
        actorEmployeeId: otherEmpId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `TSOT-${suffix}`,
          name: `Other Tenant Terminal ${suffix}`,
          storeId: otherStoreId,
          defaultWarehouseId: otherWhId.toString(),
        },
      }),
    ])
    termA1Id = tA1.id
    termA2Id = tA2.id
    termB1Id = tB1.id
    termSuspId = tSusp.id
    termNoReturnId = tNoRet.id
    otherTerminalId = tOther.id

    // Configure PosTerminalWarehouse allowlist on termA1Id (primary default + mapped secondary)
    await posTerminalService.setTerminalWarehouses({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: {
        terminalId: termA1Id,
        warehouses: [
          { warehouseId: whAId.toString(), isDefault: true, canSell: true, canReturn: true, priority: 1, isActive: true },
          { warehouseId: whSecAId.toString(), isDefault: false, canSell: true, canReturn: true, priority: 2, isActive: true },
        ],
      },
    })

    // Assign cashierA to termA1Id & termNoReturnId ONLY (NOT termA2Id!)
    await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: { terminalId: termA1Id, employeeId: cashierAEmpId.toString(), isPrimary: true },
    })
    await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: { terminalId: termNoReturnId, employeeId: cashierAEmpId.toString(), isPrimary: false },
    })

    // Direct expired assignment record for expiredEmpId on termA1Id
    const now = Date.now()
    await prisma.posTerminalEmployee.create({
      data: {
        companyId,
        posTerminalId: termA1Id,
        employeeId: expiredEmpId,
        isPrimary: false,
        validFrom: new Date(now - 3 * 3600_000),
        validUntil: new Date(now - 3600_000),
        isActive: true,
        assignedByEmployeeId: managerAEmpId,
      },
    })

    // Suspend termSuspId
    await posTerminalService.transitionTerminalStatus({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: {
        terminalId: termSuspId,
        targetStatus: 'SUSPENDED',
        reason: 'Security suspension test',
      },
    })

    // Register devices: 1 active on termA1, 1 revoked, 1 on otherCompany
    const d1 = await posDeviceService.registerDevice({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: {
        storeId: storeAId,
        posTerminalId: termA1Id,
        deviceCode: `DEV-A1-${suffix}`,
        deviceName: `Assigned Device A1`,
        deviceType: 'COUNTER_TERMINAL',
        hardwareFingerprint: `FP-SA1-${suffix}`,
      },
    })
    await posDeviceService.updateDeviceStatus({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: { deviceId: d1.id, status: 'ACTIVE' },
    })
    deviceA1Id = d1.id

    const dRev = await posDeviceService.registerDevice({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: {
        storeId: storeAId,
        posTerminalId: termA1Id,
        deviceCode: `DEV-REV-${suffix}`,
        deviceName: `Revoked Hardware`,
        deviceType: 'COUNTER_TERMINAL',
        hardwareFingerprint: `FP-REV-${suffix}`,
      },
    })
    await posDeviceService.updateDeviceStatus({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: {
        deviceId: dRev.id,
        status: 'REVOKED',
        revocationReason: 'Compromised unit',
      },
    })
    deviceRevokedId = dRev.id

    await posDeviceService.registerDevice({
      companyId: otherCompanyId,
      actorEmployeeId: otherEmpId,
      data: {
        storeId: otherStoreId,
        posTerminalId: otherTerminalId,
        deviceCode: `DEV-OT-${suffix}`,
        deviceName: 'Other Tenant Device',
        deviceType: 'COUNTER_TERMINAL',
        hardwareFingerprint: `FP-OT-${suffix}`,
      },
    })

    // Create scoped settings across companies for RLS isolation assertion
    await posSettingsService.upsertSetting({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: {
        scopeType: 'TERMINAL',
        posTerminalId: termA1Id,
        settingGroup: 'GENERAL',
        settingKey: 'max_cashier_refund_amount',
        settingValue: 25,
      },
    })
    await posSettingsService.upsertSetting({
      companyId: otherCompanyId,
      actorEmployeeId: otherEmpId,
      data: {
        scopeType: 'TERMINAL',
        posTerminalId: otherTerminalId,
        settingGroup: 'GENERAL',
        settingKey: 'max_cashier_refund_amount',
        settingValue: 999,
      },
    })

    // Cash register, paired to termA1, open register session + operating sessions
    const reg = await posRegisterService.createCashRegister({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: {
        storeId: storeAId,
        registerCode: `REG-SA-${suffix}`,
        name: `Security Drawer ${suffix}`,
        currencyId,
      },
    })
    regA1Id = reg.id
    await posRegisterService.pairTerminalRegister({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: { posTerminalId: termA1Id, cashRegisterId: regA1Id, isDefault: true, isActive: true },
    })
    const regSess = await posRegisterService.openRegisterSession({
      companyId,
      actorEmployeeId: cashierAEmpId,
      data: { cashRegisterId: regA1Id, posTerminalId: termA1Id, openingBalance: '200.00' },
    })
    regSessA1Id = regSess.id

    const cm = await posRegisterService.recordRegisterCashMovement({
      companyId,
      actorEmployeeId: cashierAEmpId,
      data: {
        registerSessionId: regSessA1Id,
        movementType: 'CASH_IN',
        amount: '50.00',
        reason: 'Safe drop security seed',
      },
    })
    cashMovementId = BigInt(cm.movement.id)

    const [s1, s2, sNoRet] = await Promise.all([
      prisma.posSession.create({
        data: {
          companyId,
          terminalId: termA1Id,
          cashierEmployeeId: cashierAEmpId,
          registerSessionId: BigInt(regSessA1Id),
          openingFloat: 200,
          expectedCash: 250,
          status: 'OPEN',
        },
      }),
      prisma.posSession.create({
        data: {
          companyId,
          terminalId: termA2Id,
          cashierEmployeeId: managerAEmpId,
          openingFloat: 100,
          expectedCash: 100,
          status: 'OPEN',
        },
      }),
      prisma.posSession.create({
        data: {
          companyId,
          terminalId: termNoReturnId,
          cashierEmployeeId: cashierAEmpId,
          openingFloat: 50,
          expectedCash: 50,
          status: 'OPEN',
        },
      }),
    ])
    posSessA1Id = s1.id.toString()
    posSessA2Id = s2.id.toString()
    posSessNoReturnId = sNoRet.id.toString()

    // Stocked product for checkout / return attack checks
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-SEC-${suffix}`,
        name: `Security Item ${suffix}`,
        categoryId: category.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUomId,
        primarySku: `SKU-SEC-${suffix}`,
      },
    })
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-SEC-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-SEC-${suffix}`,
        baseUomId: pieceUomId,
        isActive: true,
      },
    })
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-SEC-${suffix}`,
        stockUomId: pieceUomId,
        status: 'ACTIVE',
      },
    })
    itemAId = invItem.id

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: whAId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'INITIAL_SEED',
        referenceId: `SEED-SEC-${suffix}`,
        idempotencyKey: `SEED-SEC-KEY-${suffix}`,
        lines: [
          {
            inventoryItemId: itemAId.toString(),
            warehouseId: whAId.toString(),
            quantity: '30.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '20.0000',
          },
        ],
      },
      managerAEmpId.toString()
    )

    // Execute one baseline sale so return/refund negative tests have a real posted invoice
    const baselineSale = await posSalesService.executeCheckout(
      {
        posTerminalId: termA1Id,
        posSessionId: posSessA1Id,
        registerSessionId: regSessA1Id,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `SEC-BASE-SALE-${suffix}`,
        items: [
          {
            inventoryItemId: itemAId.toString(),
            quantity: '2.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '100.0000' }],
      },
      cashierAEmpId.toString(),
      { enforceRbac: true, authUserId: cashierAAuthUuid }
    )
    postedInvoiceId = baselineSale.invoiceId

    const invLine = await prisma.salesInvoiceLine.findFirstOrThrow({
      where: { salesInvoiceId: BigInt(postedInvoiceId) },
    })
    postedInvoiceLineId = invLine.id.toString()
  }, 45_000)

  afterAll(async () => {
    vi.restoreAllMocks()
    try {
      await prisma.posTerminalEmployee.deleteMany({
        where: { posTerminalId: { in: [termA1Id, termA2Id, termB1Id, termSuspId, termNoReturnId, otherTerminalId] } },
      })
      await prisma.employeePosCredential.deleteMany({
        where: {
          employeeId: {
            in: [cashierAEmpId, cashierBEmpId, noRoleEmpId, expiredEmpId, suspendedEmpId, managerAEmpId, otherEmpId],
          },
        },
      })
      await prisma.employeeRoleAssignment.deleteMany({
        where: { employeeId: { in: [cashierAEmpId, cashierBEmpId, expiredEmpId, suspendedEmpId, managerAEmpId] } },
      })
      await prisma.posSetting.deleteMany({
        where: { companyId: { in: [companyId, otherCompanyId] }, posTerminalId: { in: [termA1Id, otherTerminalId] } },
      })
      await prisma.employee.updateMany({
        where: { id: { in: [cashierAEmpId, managerAEmpId, otherEmpId] } },
        data: { authUserId: null },
      })
      await prisma.$executeRawUnsafe(
        `DELETE FROM auth.users WHERE id = ANY($1::uuid[])`,
        [otherEmpAuthUuid, cashierAAuthUuid, managerAAuthUuid]
      )
    } catch {
      // Preserve audit-immutable records without failing cleanup
    }
  })

  it('Vector 1: Rejects unauthorized employee (no POS role) & cross-company tenant access', async () => {
    await expect(
      posAuthorizationService.assertAccess({
        companyId,
        employeeId: noRoleEmpId,
        requiredPermission: 'pos.sale.create',
        terminalId: termA1Id,
      })
    ).rejects.toThrow(PosAuthorizationError)

    await expect(
      posSalesService.executeCheckout(
        {
          posTerminalId: termA1Id,
          posSessionId: posSessA1Id,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          idempotencyKey: `V1-NOROLE-${suffix}`,
          items: [
            {
              inventoryItemId: itemAId.toString(),
              quantity: '1.0000',
              unitOfMeasureId: pieceUomId.toString(),
              unitPrice: '50.0000',
              discountAmount: '0.0000',
              taxRatePercent: '0.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '50.0000' }],
        },
        noRoleEmpId.toString(),
        { enforceRbac: true }
      )
    ).rejects.toThrow(PosAuthorizationError)

    // Cross-company tenant probe
    await expect(
      posAuthorizationService.assertAccess({
        companyId: otherCompanyId,
        employeeId: otherEmpId,
        requiredPermission: 'pos.sale.create',
        terminalId: termA1Id,
      })
    ).rejects.toThrow(/not found/i)
  })

  it('Vector 2: Rejects cashier operating an unassigned terminal in same branch', async () => {
    await expect(
      posAuthorizationService.assertAccess({
        companyId,
        employeeId: cashierAEmpId,
        requiredPermission: 'pos.sale.create',
        terminalId: termA2Id,
        requireActiveTerminal: true,
        requireAssignedToTerminal: true,
      })
    ).rejects.toThrow(/active assignment/i)

    await expect(
      posSalesService.executeCheckout(
        {
          posTerminalId: termA2Id,
          posSessionId: posSessA2Id,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          idempotencyKey: `V2-UNASSIGNED-${suffix}`,
          items: [
            {
              inventoryItemId: itemAId.toString(),
              quantity: '1.0000',
              unitOfMeasureId: pieceUomId.toString(),
              unitPrice: '50.0000',
              discountAmount: '0.0000',
              taxRatePercent: '0.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '50.0000' }],
        },
        cashierAEmpId.toString(),
        { enforceRbac: true }
      )
    ).rejects.toThrow(PosAuthorizationError)
  })

  it('Vector 3: Enforces strict cross-branch isolation on terminal ops, assignments & reports', async () => {
    // Branch B cashier cannot access Branch A terminal
    await expect(
      posAuthorizationService.assertAccess({
        companyId,
        employeeId: cashierBEmpId,
        requiredPermission: 'pos.sale.create',
        terminalId: termA1Id,
      })
    ).rejects.toThrow(PosAuthorizationError)

    // Branch B cashier cannot be assigned to Branch A terminal
    await expect(
      posEmployeeService.assignEmployee({
        companyId,
        actorEmployeeId: managerAEmpId,
        data: {
          terminalId: termA1Id,
          employeeId: cashierBEmpId.toString(),
          isPrimary: false,
        },
      })
    ).rejects.toThrow(PosAuthorizationError)

    // Branch B cashier cannot query Branch A reports (even though managerAEmp can)
    await expect(
      posReportsService.getDashboardKpis({
        companyId,
        actorEmployeeId: cashierBEmpId,
        branchId: branchAId.toString(),
        enforceRbac: true,
      })
    ).rejects.toThrow(PosAuthorizationError)

    await expect(
      posReportsService.getTerminalSalesReport({
        companyId,
        actorEmployeeId: cashierBEmpId,
        branchId: branchAId.toString(),
        enforceRbac: true,
      })
    ).rejects.toThrow(PosAuthorizationError)
  })

  it('Vector 4: Blocks unauthorized warehouses at ABAC service & Postgres trigger trg_validate_pos_terminal_warehouse', async () => {
    // 1. Completely unmapped warehouse rejected by ABAC evaluator
    await expect(
      posAuthorizationService.assertAccess({
        companyId,
        employeeId: cashierAEmpId,
        requiredPermission: 'pos.sale.create',
        terminalId: termA1Id,
        warehouseId: whUnmappedId,
      })
    ).rejects.toThrow(/not authorized for this POS terminal/i)

    // 2. Service rejects putting an unmapped warehouse onto terminal allowlist
    await expect(
      posTerminalService.setTerminalWarehouses({
        companyId,
        actorEmployeeId: managerAEmpId,
        data: {
          terminalId: termA1Id,
          warehouses: [
            { warehouseId: whAId.toString(), isDefault: true, canSell: true, canReturn: true, priority: 1, isActive: true },
            { warehouseId: whUnmappedId.toString(), isDefault: false, canSell: true, canReturn: true, priority: 2, isActive: true },
          ],
        },
      })
    ).rejects.toThrow()

    // 3. Direct SQL bypass into pos_terminal_warehouses blocked by DB trigger trg_validate_pos_terminal_warehouse
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `INSERT INTO public.pos_terminal_warehouses
             (id, company_id, pos_terminal_id, warehouse_id, is_default, can_sell, can_return, priority, is_active)
           VALUES (gen_random_uuid(), $1, $2, $3, false, true, true, 5, true)`,
          companyId,
          termA1Id,
          whUnmappedId
        )
      })
    ).rejects.toThrow(/StoreWarehouse|store_warehouses|warehouse/i)

    // 4. Secondary mapped warehouse blocked on DEFAULT_ONLY terminal for non-manager
    await expect(
      posAuthorizationService.assertAccess({
        companyId,
        employeeId: cashierAEmpId,
        requiredPermission: 'pos.sale.create',
        terminalId: termA1Id,
        warehouseId: whSecAId,
      })
    ).rejects.toThrow(/default warehouse/i)
  })

  it('Vector 5: Blocks cashier from manager-only operations and enforces Separation of Duties (SoD)', async () => {
    const approvalReq = await posApprovalService.requestApproval({
      companyId,
      requestedByEmployeeId: cashierAEmpId,
      enforceRbac: true,
      data: {
        terminalId: termA1Id,
        posSessionId: posSessA1Id,
        operationType: 'MANUAL_DISCOUNT',
        referenceEntityType: 'POS_CART',
        referenceEntityId: `CART-V5-${suffix}`,
        reason: 'Customer loyalty adjustment',
        requestedDiscountPercent: 25,
      },
    })

    // Cashier lacks pos.approval.approve and cannot self-approve
    await expect(
      posApprovalService.decideApproval({
        companyId,
        approverEmployeeId: cashierAEmpId,
        enforceRbac: true,
        data: {
          approvalId: approvalReq.id,
          decision: 'APPROVED',
          decisionNotes: 'Self approval attempt',
        },
      })
    ).rejects.toThrow(PosAuthorizationError)

    // Even direct SoD helper blocks requester === approver
    expect(() =>
      posAuthorizationService.assertSeparationOfDuties(
        managerAEmpId,
        managerAEmpId,
        'discount override'
      )
    ).toThrow(PosAuthorizationError)

    // Cashier blocked from force-closing registers / sessions & resolving offline conflicts
    await expect(
      posAuthorizationService.assertAccess({
        companyId,
        employeeId: cashierAEmpId,
        requiredPermission: 'pos.register_session.force_close',
        terminalId: termA1Id,
      })
    ).rejects.toThrow(PosAuthorizationError)

    await expect(
      posAuthorizationService.assertAccess({
        companyId,
        employeeId: cashierAEmpId,
        requiredPermission: 'pos.session.force_close',
        terminalId: termA1Id,
      })
    ).rejects.toThrow(PosAuthorizationError)

    const conflictOp = await prisma.posOfflineOperation.create({
      data: {
        companyId,
        branchId: branchAId,
        storeId: storeAId,
        posTerminalId: termA1Id,
        cashierEmployeeId: cashierAEmpId,
        localOperationId: `LOC-V5-${suffix}`,
        idempotencyKey: `IDEMP-V5-${suffix}`,
        operationType: 'OFFLINE_SALE',
        offlineCreatedAt: new Date(),
        payload: {},
        status: 'CONFLICT',
      },
    })

    await expect(
      posOfflineSyncService.resolveOfflineConflict({
        companyId,
        resolverEmployeeId: cashierAEmpId,
        enforceRbac: true,
        data: {
          offlineOperationId: conflictOp.id,
          resolution: 'DISCARD',
          resolutionNotes: 'Unauthorized cashier resolve',
        },
      })
    ).rejects.toThrow(PosAuthorizationError)
  })

  it('Vector 6: Blocks unauthorized refunds, over-cap refunds without approval, and return-disabled terminals', async () => {
    // 1. Return-disabled terminal rejected
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: termNoReturnId,
          posSessionId: posSessNoReturnId,
          originalSalesInvoiceId: postedInvoiceId,
          lines: [
            {
              salesInvoiceLineId: postedInvoiceLineId,
              quantityReturned: '1.0000',
              condition: 'GOOD',
              disposition: 'RESTOCK_SELLABLE',
            },
          ],
          refundMethod: 'CASH',
          idempotencyKey: `V6-NORET-${suffix}`,
          returnReason: 'Disabled terminal test',
        },
        cashierAEmpId,
        { enforceRbac: true }
      )
    ).rejects.toThrow(/Returns are disabled/i)

    // 2. Return exceeding max_cashier_refund_amount ($25) without supervisor approval rejected
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: termA1Id,
          posSessionId: posSessA1Id,
          registerSessionId: regSessA1Id,
          originalSalesInvoiceId: postedInvoiceId,
          lines: [
            {
              salesInvoiceLineId: postedInvoiceLineId,
              quantityReturned: '1.0000', // $50 > $25 cap
              condition: 'GOOD',
              disposition: 'RESTOCK_SELLABLE',
            },
          ],
          refundMethod: 'CASH',
          idempotencyKey: `V6-OVERCAP-${suffix}`,
          returnReason: 'Over threshold without approval',
        },
        cashierAEmpId,
        { enforceRbac: true }
      )
    ).rejects.toThrow(PosAuthorizationError)

    // 3. Cashier lacks pos.return.approve to approve & post staged returns
    await expect(
      posAuthorizationService.assertAccess({
        companyId,
        employeeId: cashierAEmpId,
        requiredPermission: 'pos.return.approve',
        terminalId: termA1Id,
      })
    ).rejects.toThrow(PosAuthorizationError)
  })

  it('Vector 7: Rejects expired terminal assignment even for ACTIVE employee with cashier role', async () => {
    const evalRes = await posAuthorizationService.evaluate({
      companyId,
      employeeId: expiredEmpId,
      requiredPermission: 'pos.sale.create',
      terminalId: termA1Id,
      requireActiveTerminal: true,
      requireAssignedToTerminal: true,
    })

    expect(evalRes.allowed).toBe(false)
    expect(evalRes.reason).toMatch(/active assignment/i)

    await expect(
      posSalesService.executeCheckout(
        {
          posTerminalId: termA1Id,
          posSessionId: posSessA1Id,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          idempotencyKey: `V7-EXPIRED-${suffix}`,
          items: [
            {
              inventoryItemId: itemAId.toString(),
              quantity: '1.0000',
              unitOfMeasureId: pieceUomId.toString(),
              unitPrice: '50.0000',
              discountAmount: '0.0000',
              taxRatePercent: '0.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '50.0000' }],
        },
        expiredEmpId.toString(),
        { enforceRbac: true }
      )
    ).rejects.toThrow(PosAuthorizationError)
  })

  it('Vector 8: Rejects inactive / suspended employee at assignment and ABAC authorization', async () => {
    await expect(
      posAuthorizationService.assertAccess({
        companyId,
        employeeId: suspendedEmpId,
        requiredPermission: 'pos.sale.create',
        terminalId: termA1Id,
      })
    ).rejects.toThrow(/ACTIVE status/i)

    await expect(
      posEmployeeService.assignEmployee({
        companyId,
        actorEmployeeId: managerAEmpId,
        data: {
          terminalId: termA1Id,
          employeeId: suspendedEmpId.toString(),
          isPrimary: false,
        },
      })
    ).rejects.toThrow(PosAuthorizationError)
  })

  it('Vector 9: Rejects operations on SUSPENDED terminals and REVOKED hardware devices', async () => {
    await expect(
      posAuthorizationService.assertAccess({
        companyId,
        employeeId: managerAEmpId,
        requiredPermission: 'pos.sale.create',
        terminalId: termSuspId,
        requireActiveTerminal: true,
      })
    ).rejects.toThrow(/SUSPENDED; must be ACTIVE/i)

    await expect(
      posSessionService.openOperatingSession({
        companyId,
        actorEmployeeId: managerAEmpId,
        data: { terminalId: termSuspId, openingFloat: '50.00' },
      })
    ).rejects.toThrow(/ACTIVE/i)

    await expect(
      posDeviceService.recordHeartbeat({ companyId, deviceId: deviceRevokedId })
    ).rejects.toThrow(/revoked/i)

    await expect(
      posSessionService.openOperatingSession({
        companyId,
        actorEmployeeId: cashierAEmpId,
        data: { terminalId: termA1Id, deviceId: deviceRevokedId, openingFloat: '50.00' },
      })
    ).rejects.toThrow(/revoked or inactive/i)
  })

  it('Vector 10: Blocks direct HTTP API bypass (unauthenticated/unauthorized) & malformed/spoofed checkout payloads', async () => {
    const checkoutPost = (CheckoutRoute as unknown as {
      options: { server: { handlers: { POST: (arg: { request: Request }) => Promise<Response> } } }
    }).options.server.handlers.POST
    const settingsPost = (SettingsRoute as unknown as {
      options: { server: { handlers: { POST: (arg: { request: Request }) => Promise<Response> } } }
    }).options.server.handlers.POST
    const terminalsPost = (TerminalsRoute as unknown as {
      options: { server: { handlers: { POST: (arg: { request: Request }) => Promise<Response> } } }
    }).options.server.handlers.POST
    const reportsGet = (ReportsRoute as unknown as {
      options: { server: { handlers: { GET: (arg: { request: Request }) => Promise<Response> } } }
    }).options.server.handlers.GET

    // 1. Unauthenticated caller (employeeId = null) rejected with HTTP 403
    const spy = vi.spyOn(tenantContextModule, 'getTenantContext')
    try {
      spy.mockResolvedValue({ companyId, employeeId: null, userId: null })

      const resCheckout = await checkoutPost({
        request: new Request('http://localhost/api/pos/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            posTerminalId: termA1Id,
            posSessionId: posSessA1Id,
            idempotencyKey: `V10-NOAUTH-${suffix}`,
            items: [
              {
                inventoryItemId: itemAId.toString(),
                quantity: '1.0000',
                unitOfMeasureId: pieceUomId.toString(),
                unitPrice: '50.0000',
              },
            ],
            payments: [{ paymentMethod: 'CASH', amount: '50.0000' }],
          }),
        }),
      })
      expect(resCheckout.status).toBe(403)
      const bodyCheckout = (await resCheckout.json()) as { code?: string }
      expect(bodyCheckout.code).toBe('RBAC_DENIED')

      // 2. Cashier trying to mutate global POS settings or create terminal via direct REST call
      spy.mockResolvedValue({
        companyId,
        employeeId: cashierAEmpId,
        userId: cashierAAuthUuid,
      })

      const resSettings = await settingsPost({
        request: new Request('http://localhost/api/pos/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scopeType: 'COMPANY',
            settingGroup: 'GENERAL',
            settingKey: 'pin_max_attempts',
            settingValue: 99,
          }),
        }),
      })
      expect(resSettings.status).toBe(403)

      const resTerminal = await terminalsPost({
        request: new Request('http://localhost/api/pos/terminals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            terminalCode: `HACK-${suffix}`,
            name: 'Rogue Terminal',
            storeId: storeAId,
            defaultWarehouseId: whAId.toString(),
          }),
        }),
      })
      expect(resTerminal.status).toBe(403)

      const resAuditReport = await reportsGet({
        request: new Request('http://localhost/api/pos/reports?type=audit', { method: 'GET' }),
      })
      expect(resAuditReport.status).toBe(403)

      // 3. Spoofed negative quantity rejected with HTTP 400 by Zod schema
      const resNegQty = await checkoutPost({
        request: new Request('http://localhost/api/pos/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            posTerminalId: termA1Id,
            posSessionId: posSessA1Id,
            idempotencyKey: `V10-NEG-${suffix}`,
            items: [
              {
                inventoryItemId: itemAId.toString(),
                quantity: '-5.0000',
                unitOfMeasureId: pieceUomId.toString(),
                unitPrice: '50.0000',
              },
            ],
            payments: [{ paymentMethod: 'CASH', amount: '50.0000' }],
          }),
        }),
      })
      expect(resNegQty.status).toBe(400)
    } finally {
      spy.mockRestore()
    }
  })

  it('Vector 11: Verifies Supabase RLS on all 15 POS tables, PIN hash non-exposure, anon denial & DB immutability triggers', async () => {
    const rlsTables = [
      'pos_terminal_warehouses',
      'pos_terminal_employees',
      'employee_pos_credentials',
      'pos_devices',
      'pos_terminal_printers',
      'pos_cash_registers',
      'pos_terminal_registers',
      'pos_register_sessions',
      'pos_employee_shifts',
      'pos_terminal_payment_methods',
      'pos_settings',
      'pos_suspended_carts',
      'pos_suspended_cart_lines',
      'pos_action_approvals',
      'pos_offline_operations',
    ]

    const tableRows = await prisma.$queryRawUnsafe<
      Array<{ tablename: string; rowsecurity: boolean }>
    >(
      `SELECT tablename, rowsecurity
       FROM pg_tables
       WHERE schemaname = 'public'
         AND tablename = ANY($1::text[])
       ORDER BY tablename`,
      rlsTables
    )
    expect(tableRows.length).toBe(15)
    for (const row of tableRows) {
      expect(row.rowsecurity).toBe(true)
    }

    // Ensure cashierA has a credential row before verifying authenticated client cannot read it
    await posPinService.setEmployeePin(companyId, cashierAEmpId, '482910', managerAEmpId)

    // Execute queries as Supabase 'authenticated' JWT user (cashierAEmpId)
    const rlsReadResult = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL ROLE authenticated`)
      await tx.$executeRawUnsafe(`SELECT set_config('request.jwt.claim.sub', $1, true)`, cashierAAuthUuid)

      const creds = await tx.$queryRawUnsafe<Array<{ cnt: number }>>(
        `SELECT count(*)::int AS cnt FROM public.employee_pos_credentials`
      )
      const visibleOwnDev = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id::text FROM public.pos_devices WHERE id = $1::uuid`,
        deviceA1Id
      )
      const otherCoSettings = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id::text FROM public.pos_settings WHERE company_id = $1`,
        otherCompanyId
      )
      const ownSettings = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id::text FROM public.pos_settings WHERE pos_terminal_id = $1`,
        termA1Id
      )
      const accessChecks = await tx.$queryRawUnsafe<
        Array<{ own_ok: boolean; unassigned_ok: boolean; other_co_ok: boolean }>
      >(
        `SELECT
           public.has_pos_terminal_access($1) AS own_ok,
           public.has_pos_terminal_access($2) AS unassigned_ok,
           public.has_pos_terminal_access($3) AS other_co_ok`,
        termA1Id,
        termA2Id,
        otherTerminalId
      )
      return {
        credCount: creds[0]?.cnt ?? -1,
        visibleOwnDevCount: visibleOwnDev.length,
        otherCoSettingsCount: otherCoSettings.length,
        ownSettingsCount: ownSettings.length,
        access: accessChecks[0],
      }
    })

    expect(rlsReadResult.credCount).toBe(0) // Zero-client PIN hash policy
    expect(rlsReadResult.visibleOwnDevCount).toBe(1)
    expect(rlsReadResult.otherCoSettingsCount).toBe(0)
    expect(rlsReadResult.ownSettingsCount).toBeGreaterThanOrEqual(1)
    expect(rlsReadResult.access.own_ok).toBe(true)
    expect(rlsReadResult.access.unassigned_ok).toBe(false)
    expect(rlsReadResult.access.other_co_ok).toBe(false)

    // Direct INSERT into employee_pos_credentials as authenticated user must fail RLS
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL ROLE authenticated`)
        await tx.$executeRawUnsafe(`SELECT set_config('request.jwt.claim.sub', $1, true)`, cashierAAuthUuid)
        await tx.$executeRawUnsafe(
          `INSERT INTO public.employee_pos_credentials
             (id, company_id, employee_id, pin_hash, pin_length)
           VALUES (gen_random_uuid(), $1, $2, 'tampered-hash', 6)`,
          companyId,
          noRoleEmpId
        )
      })
    ).rejects.toThrow(/row-level security policy/i)

    // Anonymous role sees zero POS operational records
    const anonResult = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL ROLE anon`)
      const devs = await tx.$queryRawUnsafe<Array<{ cnt: number }>>(
        `SELECT count(*)::int AS cnt FROM public.pos_devices`
      )
      const sets = await tx.$queryRawUnsafe<Array<{ cnt: number }>>(
        `SELECT count(*)::int AS cnt FROM public.pos_settings`
      )
      return { devs: devs[0]?.cnt ?? -1, sets: sets[0]?.cnt ?? -1 }
    })
    expect(anonResult.devs).toBe(0)
    expect(anonResult.sets).toBe(0)

    // Immutable cash movement trigger prevents UPDATE & DELETE
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `UPDATE public.pos_session_cash_movements SET amount = 999999 WHERE id = $1`,
          cashMovementId
        )
      })
    ).rejects.toThrow(/append-only|immutable/i)

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `DELETE FROM public.pos_session_cash_movements WHERE id = $1`,
          cashMovementId
        )
      })
    ).rejects.toThrow(/append-only|immutable/i)
  })

  it('Vector 12: Enforces PIN brute-force lockout after max failed attempts and logs audit trail', async () => {
    await posSettingsService.upsertSetting({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: {
        scopeType: 'TERMINAL',
        posTerminalId: termA1Id,
        settingGroup: 'GENERAL',
        settingKey: 'pin_max_attempts',
        settingValue: 3,
      },
    })
    await posSettingsService.upsertSetting({
      companyId,
      actorEmployeeId: managerAEmpId,
      data: {
        scopeType: 'TERMINAL',
        posTerminalId: termA1Id,
        settingGroup: 'GENERAL',
        settingKey: 'pin_lockout_minutes',
        settingValue: 15,
      },
    })

    // Fresh PIN reset (resets failedAttempts to 0)
    await posPinService.setEmployeePin(companyId, cashierAEmpId, '583920', managerAEmpId)

    // Attempt 1 & 2 wrong PIN -> INVALID_PIN
    for (let attempt = 1; attempt <= 2; attempt++) {
      let caught: unknown
      try {
        await posPinService.verifyEmployeePin(
          companyId,
          termA1Id,
          cashierAEmpId,
          '999999',
          'SENSITIVE_REAUTH'
        )
      } catch (err) {
        caught = err
      }
      expect(caught).toBeInstanceOf(PosPinError)
      expect((caught as PosPinError).code).toBe('INVALID_PIN')
    }

    // Attempt 3 wrong PIN -> locks account (PIN_LOCKED)
    let lockErr: unknown
    try {
      await posPinService.verifyEmployeePin(
        companyId,
        termA1Id,
        cashierAEmpId,
        '999999',
        'SENSITIVE_REAUTH'
      )
    } catch (err) {
      lockErr = err
    }
    expect(lockErr).toBeInstanceOf(PosPinError)
    expect((lockErr as PosPinError).code).toBe('PIN_LOCKED')

    // Attempt 4 even WITH CORRECT PIN stays locked
    let lockedRetryErr: unknown
    try {
      await posPinService.verifyEmployeePin(
        companyId,
        termA1Id,
        cashierAEmpId,
        '583920',
        'SENSITIVE_REAUTH'
      )
    } catch (err) {
      lockedRetryErr = err
    }
    expect(lockedRetryErr).toBeInstanceOf(PosPinError)
    expect((lockedRetryErr as PosPinError).code).toBe('PIN_LOCKED')

    // Verify immutable security audit logs captured both lockout and locked retry attempt
    const lockLogs = await prisma.securityAuditLog.findMany({
      where: {
        targetEntityType: 'POS_PIN',
        targetEntityId: cashierAEmpId.toString(),
        targetEmployeeId: cashierAEmpId,
        eventType: { in: ['POS_PIN_LOCKED', 'POS_PIN_LOCKED_ATTEMPT'] },
      },
    })
    const eventTypes = new Set(lockLogs.map((l) => l.eventType))
    expect(eventTypes.has('POS_PIN_LOCKED')).toBe(true)
    expect(eventTypes.has('POS_PIN_LOCKED_ATTEMPT')).toBe(true)
  })
})
