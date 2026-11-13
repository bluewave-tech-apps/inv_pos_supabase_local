/**
 * Unit & Integration Tests: POS Employee Assignments (N:M), PIN Lifecycle & ABAC/SoD
 * Feature: 014-pos-management-module (US2: T024)
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { PosAuthorizationError, posAuthorizationService } from '@/modules/pos/services/pos-authorization.service'
import { posEmployeeService } from '@/modules/pos/services/pos-employee.service'
import { PosPinError, posPinService } from '@/modules/pos/services/pos-pin.service'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'

describe('US2: POS Employee Assignments, PIN Security & ABAC Matrix', () => {
  const suffix = Date.now().toString().slice(-6)

  let companyId: bigint
  let actorEmployeeId: bigint
  let branchAId: bigint
  let branchBId: bigint
  let storeAId: string
  let whAId: bigint
  let term1Id: string
  let term2Id: string
  let selfServiceTermId: string

  let cashierEmpId: bigint
  let inactiveEmpId: bigint
  let branchBEmpId: bigint
  let managerEmpId: bigint

  const createdEmployeeIds: bigint[] = []
  const createdTerminalIds: string[] = []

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
        data: {
          key: roleKey,
          name: roleName,
          roleType: 'BUSINESS',
          isActive: true,
        },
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

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow()
    const currency = await prisma.currency.findFirstOrThrow()

    const actor = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })
    actorEmployeeId = actor.id

    const branchA = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-EMP-A-${suffix}`,
        name: `POS Emp Branch A ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchAId = branchA.id

    const branchB = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-EMP-B-${suffix}`,
        name: `POS Emp Branch B ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchBId = branchB.id

    const storeA = await prisma.store.create({
      data: {
        branchId: branchAId,
        storeCode: `STR-EMP-${suffix}`,
        name: `POS Emp Store ${suffix}`,
        storeType: 'RETAIL',
        currencyId: currency.id,
        isActive: true,
      },
    })
    storeAId = storeA.id

    const whA = await prisma.warehouse.create({
      data: {
        branchId: branchAId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH-EMP-A-${suffix}`,
        name: `Emp Warehouse A ${suffix}`,
      },
    })
    whAId = whA.id

    await prisma.storeWarehouse.create({
      data: {
        storeId: storeAId,
        warehouseId: whAId,
        isDefaultSalesSource: true,
        approvalStatus: 'APPROVED',
        isActive: true,
      },
    })

    const term1 = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId,
      initialStatus: 'ACTIVE',
      data: {
        terminalCode: `T-EMP1-${suffix}`,
        name: `Counter 1 ${suffix}`,
        storeId: storeAId,
        defaultWarehouseId: whAId.toString(),
        terminalType: 'COUNTER',
      },
    })
    term1Id = term1.id
    createdTerminalIds.push(term1Id)

    const term2 = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId,
      initialStatus: 'ACTIVE',
      data: {
        terminalCode: `T-EMP2-${suffix}`,
        name: `Counter 2 ${suffix}`,
        storeId: storeAId,
        defaultWarehouseId: whAId.toString(),
        terminalType: 'COUNTER',
      },
    })
    term2Id = term2.id
    createdTerminalIds.push(term2Id)

    const kiosk = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId,
      initialStatus: 'ACTIVE',
      data: {
        terminalCode: `T-KIOSK-${suffix}`,
        name: `Self Service Kiosk ${suffix}`,
        storeId: storeAId,
        defaultWarehouseId: whAId.toString(),
        terminalType: 'SELF_SERVICE',
      },
    })
    selfServiceTermId = kiosk.id
    createdTerminalIds.push(selfServiceTermId)

    // Ensure cashier & pos_manager roles and needed permissions exist in DB
    const cashierRole = await ensureRoleAndPerms('cashier', 'Cashier', [
      { key: 'pos.terminal.view', resource: 'pos_terminal', action: 'view' },
      { key: 'pos.sale.create', resource: 'pos_sale', action: 'create' },
      { key: 'pos.pin.verify', resource: 'pos_pin', action: 'verify' },
      { key: 'pos.discount.apply', resource: 'pos_discount', action: 'apply' },
    ])

    const managerRole = await ensureRoleAndPerms('pos_manager', 'POS Manager', [
      { key: 'pos.terminal.view', resource: 'pos_terminal', action: 'view' },
      { key: 'pos.pin.verify', resource: 'pos_pin', action: 'verify' },
      { key: 'pos.approval.pin_override', resource: 'pos_approval', action: 'pin_override' },
    ])

    const cashierEmp = await prisma.employee.create({
      data: {
        employeeNumber: `EMP-CSH-${suffix}`,
        firstName: 'Sara',
        lastName: 'Cashier',
        email: `sara.cashier.${suffix}@pos.test`,
        primaryBranchId: branchAId,
        status: 'ACTIVE',
        jobTitle: 'Cashier',
      },
    })
    cashierEmpId = cashierEmp.id
    createdEmployeeIds.push(cashierEmpId)

    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: cashierEmpId,
        roleId: cashierRole.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: {
          create: {
            scopeType: 'BRANCH',
            branchId: branchAId,
          },
        },
      },
    })

    const inactiveEmp = await prisma.employee.create({
      data: {
        employeeNumber: `EMP-INA-${suffix}`,
        firstName: 'Inactive',
        lastName: 'Staff',
        email: `inactive.${suffix}@pos.test`,
        primaryBranchId: branchAId,
        status: 'SUSPENDED',
        jobTitle: 'Cashier',
      },
    })
    inactiveEmpId = inactiveEmp.id
    createdEmployeeIds.push(inactiveEmpId)

    const branchBEmp = await prisma.employee.create({
      data: {
        employeeNumber: `EMP-BRB-${suffix}`,
        firstName: 'Remote',
        lastName: 'BranchB',
        email: `branchb.${suffix}@pos.test`,
        primaryBranchId: branchBId,
        status: 'ACTIVE',
        jobTitle: 'Cashier',
      },
    })
    branchBEmpId = branchBEmp.id
    createdEmployeeIds.push(branchBEmpId)

    const managerEmp = await prisma.employee.create({
      data: {
        employeeNumber: `EMP-MGR-${suffix}`,
        firstName: 'Omar',
        lastName: 'Supervisor',
        email: `omar.supervisor.${suffix}@pos.test`,
        primaryBranchId: branchAId,
        status: 'ACTIVE',
        jobTitle: 'POS Manager',
      },
    })
    managerEmpId = managerEmp.id
    createdEmployeeIds.push(managerEmpId)

    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: managerEmpId,
        roleId: managerRole.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: {
          create: {
            scopeType: 'BRANCH',
            branchId: branchAId,
          },
        },
      },
    })
  })

  afterAll(async () => {
    try {
      await prisma.posTerminalEmployee.deleteMany({
        where: { posTerminalId: { in: createdTerminalIds } },
      })
      await prisma.employeePosCredential.deleteMany({
        where: { employeeId: { in: createdEmployeeIds } },
      })
      await prisma.employeeRoleAssignment.deleteMany({
        where: { employeeId: { in: createdEmployeeIds } },
      })
      await prisma.posTerminalWarehouse.deleteMany({
        where: { posTerminalId: { in: createdTerminalIds } },
      })
      await prisma.posTerminal.deleteMany({
        where: { id: { in: createdTerminalIds } },
      })
      await prisma.storeWarehouse.deleteMany({ where: { storeId: storeAId } })
      await prisma.store.deleteMany({ where: { id: storeAId } })
      await prisma.warehouse.deleteMany({ where: { id: whAId } })
    } catch {
      // Ignore cleanup errors for immutable audit-linked test fixtures
    }
  })

  it('supports N:M assignments, enforces inactive/cross-branch/overlap guards, and preserves revocation history', async () => {
    // 1. Inactive employee rejected
    await expect(
      posEmployeeService.assignEmployee({
        companyId,
        actorEmployeeId,
        data: {
          terminalId: term1Id,
          employeeId: inactiveEmpId.toString(),
          isPrimary: false,
        },
      })
    ).rejects.toThrow(PosAuthorizationError)

    // 2. Cross-branch employee rejected
    await expect(
      posEmployeeService.assignEmployee({
        companyId,
        actorEmployeeId,
        data: {
          terminalId: term1Id,
          employeeId: branchBEmpId.toString(),
          isPrimary: false,
        },
      })
    ).rejects.toThrow(PosAuthorizationError)

    // 3. Assign active cashier to Terminal 1 AND Terminal 2 (N:M)
    const a1 = await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId,
      data: {
        terminalId: term1Id,
        employeeId: cashierEmpId.toString(),
        isPrimary: true,
        notes: 'Primary counter shift',
      },
    })
    expect(a1.isActive).toBe(true)
    expect(a1.isPrimary).toBe(true)

    const a2 = await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId,
      data: {
        terminalId: term2Id,
        employeeId: cashierEmpId.toString(),
        isPrimary: false,
      },
    })
    expect(a2.posTerminalId).toBe(term2Id)

    const myTerminals = await posEmployeeService.listAssignedActiveTerminals(companyId, cashierEmpId)
    expect(myTerminals.map((t) => t.terminalId)).toEqual(expect.arrayContaining([term1Id, term2Id]))

    // 4. Overlapping assignment on same terminal rejected
    await expect(
      posEmployeeService.assignEmployee({
        companyId,
        actorEmployeeId,
        data: {
          terminalId: term1Id,
          employeeId: cashierEmpId.toString(),
          isPrimary: false,
        },
      })
    ).rejects.toThrow(/overlapping/i)

    // 5. History-preserving revoke allows querying history & re-assigning afterwards
    const revoked = await posEmployeeService.revokeAssignment({
      companyId,
      assignmentId: a2.id,
      actorEmployeeId,
      reason: 'Shift reallocated',
    })
    expect(revoked.isActive).toBe(false)
    expect(revoked.revokedByEmployeeId).toBe(actorEmployeeId.toString())
    expect(revoked.revokedAt).toBeTruthy()

    const activeOnly = await posEmployeeService.listTerminalEmployees(companyId, term2Id, false)
    expect(activeOnly.some((r) => r.id === a2.id)).toBe(false)

    const withHistory = await posEmployeeService.listTerminalEmployees(companyId, term2Id, true)
    expect(withHistory.some((r) => r.id === a2.id && !r.isActive)).toBe(true)
  })

  it('denies expired time-bounded assignments in ABAC and flags self-service override', async () => {
    const pastFrom = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
    const pastUntil = new Date(Date.now() - 60 * 1000).toISOString()

    // Assign cashier to kiosk with expired time window
    await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId,
      data: {
        terminalId: selfServiceTermId,
        employeeId: cashierEmpId.toString(),
        validFrom: pastFrom,
        validUntil: pastUntil,
        isPrimary: false,
      },
    })

    const expiredDecision = await posAuthorizationService.evaluate({
      companyId,
      employeeId: cashierEmpId,
      terminalId: selfServiceTermId,
      requiredPermission: 'pos.sale.create',
      requireActiveTerminal: true,
      requireAssignedToTerminal: true,
    })
    expect(expiredDecision.allowed).toBe(false)
    expect(expiredDecision.reason).toMatch(/active assignment/i)

    // Revoke expired assignment and assign active non-expired assignment on kiosk
    const kioskAssignments = await posEmployeeService.listTerminalEmployees(
      companyId,
      selfServiceTermId,
      false
    )
    if (kioskAssignments[0]) {
      await posEmployeeService.revokeAssignment({
        companyId,
        assignmentId: kioskAssignments[0].id,
        actorEmployeeId,
      })
    }

    await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId,
      data: {
        terminalId: selfServiceTermId,
        employeeId: cashierEmpId.toString(),
        validFrom: pastFrom,
        validUntil: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        isPrimary: false,
      },
    })

    // Self-service terminal requires supervisor override for discount application
    const kioskDiscountDecision = await posAuthorizationService.evaluate({
      companyId,
      employeeId: cashierEmpId,
      terminalId: selfServiceTermId,
      requiredPermission: 'pos.discount.apply',
      requireActiveTerminal: true,
      requireAssignedToTerminal: true,
    })
    expect(kioskDiscountDecision.allowed).toBe(true)
    expect(kioskDiscountDecision.requiresApproval).toBe(true)
    expect(kioskDiscountDecision.approvalOperationType).toBe('MANUAL_DISCOUNT')
  })

  it('enforces PIN complexity, scrypt hashing, 5-attempt lockout, admin unlock, and supervisor override SoD', async () => {
    // 1. Weak PINs rejected
    await expect(
      posEmployeeService.setEmployeePin({
        companyId,
        actorEmployeeId,
        data: { employeeId: cashierEmpId.toString(), pin: '1234' },
      })
    ).rejects.toThrow(PosPinError)

    await expect(
      posEmployeeService.setEmployeePin({
        companyId,
        actorEmployeeId,
        data: { employeeId: cashierEmpId.toString(), pin: '7777' },
      })
    ).rejects.toThrow(PosPinError)

    // 2. Valid PIN configured & stored securely as scrypt hash
    const pinSummary = await posEmployeeService.setEmployeePin({
      companyId,
      actorEmployeeId,
      data: { employeeId: cashierEmpId.toString(), pin: '4927' },
    })
    expect(pinSummary.isConfigured).toBe(true)
    expect(pinSummary.pinLength).toBe(4)

    const credRow = await prisma.employeePosCredential.findUniqueOrThrow({
      where: { employeeId: cashierEmpId },
    })
    expect(credRow.pinHash).not.toContain('4927')
    expect(credRow.pinHash.startsWith('scrypt:')).toBe(true)

    // 3. Valid operator PIN succeeds
    const verified = await posEmployeeService.verifyOperatorPin({
      companyId,
      data: {
        terminalId: term1Id,
        employeeId: cashierEmpId.toString(),
        pin: '4927',
        purpose: 'CASHIER_SWITCH',
      },
    })
    expect(verified.verified).toBe(true)
    expect(verified.employeeId).toBe(cashierEmpId.toString())

    // 4. Cashier attempting SUPERVISOR_OVERRIDE fails RBAC SoD
    await expect(
      posEmployeeService.verifyOperatorPin({
        companyId,
        data: {
          terminalId: term1Id,
          employeeId: cashierEmpId.toString(),
          pin: '4927',
          purpose: 'SUPERVISOR_OVERRIDE',
        },
      })
    ).rejects.toThrow(PosAuthorizationError)

    // 5. Manager (holding branch scope + pos.approval.pin_override) succeeds SUPERVISOR_OVERRIDE
    await posEmployeeService.setEmployeePin({
      companyId,
      actorEmployeeId,
      data: { employeeId: managerEmpId.toString(), pin: '8391' },
    })
    const mgrOverride = await posEmployeeService.verifyOperatorPin({
      companyId,
      data: {
        terminalId: term1Id,
        employeeId: managerEmpId.toString(),
        pin: '8391',
        purpose: 'SUPERVISOR_OVERRIDE',
      },
    })
    expect(mgrOverride.verified).toBe(true)

    // 6. 5 consecutive invalid PINs lock the cashier credential
    for (let attempt = 1; attempt <= 4; attempt++) {
      await expect(
        posEmployeeService.verifyOperatorPin({
          companyId,
          data: {
            terminalId: term1Id,
            employeeId: cashierEmpId.toString(),
            pin: '0009',
            purpose: 'SENSITIVE_REAUTH',
          },
        })
      ).rejects.toMatchObject({ code: 'INVALID_PIN' })
    }

    await expect(
      posEmployeeService.verifyOperatorPin({
        companyId,
        data: {
          terminalId: term1Id,
          employeeId: cashierEmpId.toString(),
          pin: '0009',
          purpose: 'SENSITIVE_REAUTH',
        },
      })
    ).rejects.toMatchObject({ code: 'PIN_LOCKED' })

    // Even valid PIN is blocked while locked
    await expect(
      posPinService.verifyEmployeePin(companyId, term1Id, cashierEmpId, '4927', 'SENSITIVE_REAUTH')
    ).rejects.toMatchObject({ code: 'PIN_LOCKED' })

    // 7. Admin unlock restores PIN verification
    const unlocked = await posEmployeeService.unlockEmployeePin({
      companyId,
      employeeId: cashierEmpId.toString(),
      actorEmployeeId,
    })
    expect(unlocked.failedAttempts).toBe(0)
    expect(unlocked.lockedUntil).toBeNull()

    const reVerified = await posEmployeeService.verifyOperatorPin({
      companyId,
      data: {
        terminalId: term1Id,
        employeeId: cashierEmpId.toString(),
        pin: '4927',
        purpose: 'SENSITIVE_REAUTH',
      },
    })
    expect(reVerified.verified).toBe(true)

    // 8. Roles & matrix summary returns roles and POS permissions
    const matrix = await posEmployeeService.getPosRolesAndMatrix(companyId)
    expect(matrix.roles.some((r) => r.roleKey === 'cashier')).toBe(true)
    expect(matrix.permissions.length).toBeGreaterThan(0)
  })
})
