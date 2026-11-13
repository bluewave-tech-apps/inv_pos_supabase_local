/**
 * Unit, Integration & Concurrency Tests: Cash Registers, Register Sessions, POS Sessions & Shifts
 * Feature: 014-pos-management-module (US3: T029)
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { PosAuthorizationError } from '@/modules/pos/services/pos-authorization.service'
import { posEmployeeService } from '@/modules/pos/services/pos-employee.service'
import { posRegisterService } from '@/modules/pos/services/pos-register.service'
import { posSessionService } from '@/modules/pos/services/pos-session.service'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'

describe('US3: Cash Registers, Concurrency Locks, Shifts & Cash Variance', () => {
  const suffix = Date.now().toString().slice(-6)

  let companyId: bigint
  let actorEmployeeId: bigint
  let branchId: bigint
  let currencyId: number
  let store1Id: string
  let store2Id: string
  let wh1Id: bigint
  let wh2Id: bigint
  let term1Id: string
  let term2Id: string
  let termStore2Id: string

  let cashier1Id: bigint
  let cashier2Id: bigint
  let managerId: bigint

  const createdTerminalIds: string[] = []
  const createdRegisterIds: string[] = []
  const createdEmployeeIds: bigint[] = []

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

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id
    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow()
    const currency = await prisma.currency.findFirstOrThrow()
    currencyId = currency.id

    const actor = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })
    actorEmployeeId = actor.id

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-REG-${suffix}`,
        name: `Register Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchId = branch.id

    const [s1, s2, w1, w2] = await Promise.all([
      prisma.store.create({
        data: {
          branchId,
          storeCode: `STR-REG1-${suffix}`,
          name: `Register Store 1 ${suffix}`,
          storeType: 'RETAIL',
          currencyId,
          isActive: true,
        },
      }),
      prisma.store.create({
        data: {
          branchId,
          storeCode: `STR-REG2-${suffix}`,
          name: `Register Store 2 ${suffix}`,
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
          warehouseCode: `WH-REG1-${suffix}`,
          name: `Register WH 1 ${suffix}`,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-REG2-${suffix}`,
          name: `Register WH 2 ${suffix}`,
        },
      }),
    ])
    store1Id = s1.id
    store2Id = s2.id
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

    const [t1, t2, tS2] = await Promise.all([
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `T-REG1-${suffix}`,
          name: 'Reg Counter 1',
          storeId: store1Id,
          defaultWarehouseId: wh1Id.toString(),
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `T-REG2-${suffix}`,
          name: 'Reg Counter 2',
          storeId: store1Id,
          defaultWarehouseId: wh1Id.toString(),
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `T-REGS2-${suffix}`,
          name: 'Other Store Counter',
          storeId: store2Id,
          defaultWarehouseId: wh2Id.toString(),
        },
      }),
    ])
    term1Id = t1.id
    term2Id = t2.id
    termStore2Id = tS2.id
    createdTerminalIds.push(term1Id, term2Id, termStore2Id)

    const cashierRole = await ensureRoleAndPerms('cashier', 'Cashier', [
      { key: 'pos.pin.verify', resource: 'pos_pin', action: 'verify' },
      { key: 'pos.shift.handover', resource: 'pos_shift', action: 'handover' },
      { key: 'pos.session.open', resource: 'pos_session', action: 'open' },
    ])

    const [c1, c2, mgr] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `REG-C1-${suffix}`,
          firstName: 'Ali',
          lastName: 'Cashier1',
          email: `ali.reg.${suffix}@pos.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `REG-C2-${suffix}`,
          firstName: 'Nora',
          lastName: 'Cashier2',
          email: `nora.reg.${suffix}@pos.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `REG-MGR-${suffix}`,
          firstName: 'Kareem',
          lastName: 'Manager',
          email: `kareem.mgr.${suffix}@pos.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
    ])
    cashier1Id = c1.id
    cashier2Id = c2.id
    managerId = mgr.id
    createdEmployeeIds.push(cashier1Id, cashier2Id, managerId)

    for (const empId of [cashier1Id, cashier2Id]) {
      await prisma.employeeRoleAssignment.create({
        data: {
          employeeId: empId,
          roleId: cashierRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: { scopeType: 'BRANCH', branchId } },
        },
      })
      await posEmployeeService.assignEmployee({
        companyId,
        actorEmployeeId,
        data: {
          terminalId: term1Id,
          employeeId: empId.toString(),
          isPrimary: empId === cashier1Id,
        },
      })
    }

    await posEmployeeService.setEmployeePin({
      companyId,
      actorEmployeeId,
      data: { employeeId: cashier2Id.toString(), pin: '5839' },
    })
  })

  afterAll(async () => {
    try {
      await prisma.posEmployeeShift.deleteMany({
        where: { posTerminalId: { in: createdTerminalIds } },
      })
      await prisma.posSessionCashMovement.deleteMany({
        where: { registerSession: { cashRegisterId: { in: createdRegisterIds } } },
      })
    } catch {
      // pos_session_cash_movements is append-only immutable
    }
    try {
      await prisma.posActionApproval.deleteMany({
        where: { posTerminalId: { in: createdTerminalIds } },
      })
      await prisma.posSession.deleteMany({
        where: { terminalId: { in: createdTerminalIds } },
      })
      await prisma.posRegisterSession.deleteMany({
        where: { cashRegisterId: { in: createdRegisterIds } },
      })
      await prisma.posTerminalRegister.deleteMany({
        where: { cashRegisterId: { in: createdRegisterIds } },
      })
      await prisma.posCashRegister.deleteMany({
        where: { id: { in: createdRegisterIds } },
      })
      await prisma.posTerminalEmployee.deleteMany({
        where: { posTerminalId: { in: createdTerminalIds } },
      })
      await prisma.posTerminalWarehouse.deleteMany({
        where: { posTerminalId: { in: createdTerminalIds } },
      })
      await prisma.posTerminal.deleteMany({
        where: { id: { in: createdTerminalIds } },
      })
    } catch {
      // Ignore cleanup constraints on audit-referenced test rows
    }
  })

  it('pairs a store register flexibly to multiple same-store terminals and blocks cross-store pairing', async () => {
    const reg = await posRegisterService.createCashRegister({
      companyId,
      actorEmployeeId,
      data: {
        storeId: store1Id,
        registerCode: `DRW-${suffix}`,
        name: 'Shared Front Drawer',
        currencyId,
      },
    })
    createdRegisterIds.push(reg.id)

    const link1 = await posRegisterService.pairTerminalRegister({
      companyId,
      actorEmployeeId,
      data: { posTerminalId: term1Id, cashRegisterId: reg.id, isDefault: true, isActive: true },
    })
    const link2 = await posRegisterService.pairTerminalRegister({
      companyId,
      actorEmployeeId,
      data: { posTerminalId: term2Id, cashRegisterId: reg.id, isDefault: false, isActive: true },
    })
    expect(link1.isDefault).toBe(true)
    expect(link2.isDefault).toBe(false)

    // Cross-store pairing MUST fail
    await expect(
      posRegisterService.pairTerminalRegister({
        companyId,
        actorEmployeeId,
        data: {
          posTerminalId: termStore2Id,
          cashRegisterId: reg.id,
          isDefault: false,
          isActive: true,
        },
      })
    ).rejects.toThrow(/different store/i)
  })

  it('prevents concurrent duplicate register open and duplicate close races with row locks', async () => {
    const reg = await posRegisterService.createCashRegister({
      companyId,
      actorEmployeeId,
      data: {
        storeId: store1Id,
        registerCode: `RACE-${suffix}`,
        name: 'Concurrency Race Drawer',
        currencyId,
      },
    })
    createdRegisterIds.push(reg.id)

    await posRegisterService.pairTerminalRegister({
      companyId,
      actorEmployeeId,
      data: { posTerminalId: term1Id, cashRegisterId: reg.id, isDefault: true, isActive: true },
    })

    // Simultaneous open race: strictly 1 wins
    const openResults = await Promise.allSettled([
      posRegisterService.openRegisterSession({
        companyId,
        actorEmployeeId: cashier1Id,
        data: {
          cashRegisterId: reg.id,
          posTerminalId: term1Id,
          openingBalance: '200.00',
          notes: 'Race open 1',
        },
      }),
      posRegisterService.openRegisterSession({
        companyId,
        actorEmployeeId: cashier2Id,
        data: {
          cashRegisterId: reg.id,
          posTerminalId: term1Id,
          openingBalance: '150.00',
          notes: 'Race open 2',
        },
      }),
    ])

    const openSuccesses = openResults.filter((r) => r.status === 'fulfilled')
    const openFailures = openResults.filter((r) => r.status === 'rejected')
    expect(openSuccesses.length).toBe(1)
    expect(openFailures.length).toBe(1)

    const openSession = (openSuccesses[0] as PromiseFulfilledResult<any>).value

    // Simultaneous close race: strictly 1 wins
    const closeResults = await Promise.allSettled([
      posRegisterService.closeRegisterSession({
        companyId,
        actorEmployeeId: cashier1Id,
        data: { registerSessionId: openSession.id, actualCash: '200.00' },
      }),
      posRegisterService.closeRegisterSession({
        companyId,
        actorEmployeeId: cashier2Id,
        data: { registerSessionId: openSession.id, actualCash: '200.00' },
      }),
    ])
    const closeSuccesses = closeResults.filter((r) => r.status === 'fulfilled')
    const closeFailures = closeResults.filter((r) => r.status === 'rejected')
    expect(closeSuccesses.length).toBe(1)
    expect(closeFailures.length).toBe(1)
  })

  it('tracks immutable cash movements, independent shift handover, exact variance math, and SoD reconciliation', async () => {
    const reg = await posRegisterService.createCashRegister({
      companyId,
      actorEmployeeId,
      data: {
        storeId: store1Id,
        registerCode: `MAIN-${suffix}`,
        name: 'Main Shift Drawer',
        currencyId,
      },
    })
    createdRegisterIds.push(reg.id)

    await posRegisterService.pairTerminalRegister({
      companyId,
      actorEmployeeId,
      data: { posTerminalId: term1Id, cashRegisterId: reg.id, isDefault: true, isActive: true },
    })

    const regSess = await posRegisterService.openRegisterSession({
      companyId,
      actorEmployeeId: cashier1Id,
      data: {
        cashRegisterId: reg.id,
        posTerminalId: term1Id,
        openingBalance: '100.00',
      },
    })
    expect(regSess.expectedCash).toBe(100)

    // Open POS Operating Session + auto-start Cashier 1 Shift linked to regSess
    const { session: posSess, shift: shift1 } = await posSessionService.openOperatingSession({
      companyId,
      actorEmployeeId: cashier1Id,
      data: {
        terminalId: term1Id,
        registerSessionId: regSess.id,
        openingFloat: '100.00',
      },
    })
    expect(posSess.status).toBe('OPEN')
    expect(shift1.status).toBe('ACTIVE')
    expect(shift1.registerSessionId).toBe(regSess.id)

    // Handover Shift to Cashier 2 via PIN while Cash Register Session stays OPEN
    const handover = await posSessionService.handoverEmployeeShift({
      companyId,
      actorEmployeeId: cashier1Id,
      data: {
        shiftId: shift1.id,
        targetEmployeeId: cashier2Id.toString(),
        targetEmployeePin: '5839',
        notes: 'Afternoon shift relief',
      },
    })
    expect(handover.closedShift.status).toBe('HANDED_OVER')
    expect(handover.nextShift.status).toBe('ACTIVE')
    expect(handover.nextShift.employeeId).toBe(cashier2Id.toString())
    expect(handover.nextShift.registerSessionId).toBe(regSess.id)

    // Cash In +50 => expected 150
    const mvIn = await posRegisterService.recordRegisterCashMovement({
      companyId,
      actorEmployeeId: cashier2Id,
      data: {
        registerSessionId: regSess.id,
        posSessionId: posSess.id,
        movementType: 'CASH_IN',
        amount: '50.00',
        reason: 'Till replenishment',
      },
    })
    expect(mvIn.registerSession?.expectedCash).toBe(150)

    // Excess Cash Out > 150 fails
    await expect(
      posRegisterService.recordRegisterCashMovement({
        companyId,
        actorEmployeeId: cashier2Id,
        data: {
          registerSessionId: regSess.id,
          movementType: 'CASH_OUT',
          amount: '500.00',
          reason: 'Invalid excessive withdrawal',
        },
      })
    ).rejects.toThrow(/insufficient drawer cash/i)

    // Valid Cash Out -20 => expected 130
    const mvOut = await posRegisterService.recordRegisterCashMovement({
      companyId,
      actorEmployeeId: cashier2Id,
      data: {
        registerSessionId: regSess.id,
        posSessionId: posSess.id,
        movementType: 'CASH_OUT',
        amount: '20.00',
        reason: 'Safe drop',
      },
    })
    expect(mvOut.registerSession?.expectedCash).toBe(130)

    // Append-only trigger blocks UPDATE on pos_session_cash_movements
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE public.pos_session_cash_movements SET amount = 999 WHERE id = ${mvOut.movement.id}`
      )
    ).rejects.toThrow()

    // Close operating session without closing register session first
    const closedOpSess = await posSessionService.closeOperatingSession({
      companyId,
      actorEmployeeId: cashier2Id,
      data: { posSessionId: posSess.id, closingNotes: 'End of terminal op session' },
    })
    expect(closedOpSess.status).toBe('CLOSED')

    // Close register session with short cash (125 vs expected 130 => variance = -5.00)
    const closedReg = await posRegisterService.closeRegisterSession({
      companyId,
      actorEmployeeId: cashier2Id,
      data: {
        registerSessionId: regSess.id,
        actualCash: '125.00',
        closingNotes: '$5 shortage observed',
      },
    })
    expect(closedReg.expectedCash).toBe(130)
    expect(closedReg.actualCash).toBe(125)
    expect(closedReg.cashVariance).toBe(-5)
    expect(closedReg.status).toBe('PENDING_VARIANCE_APPROVAL')
    expect(closedReg.varianceApproved).toBe(false)

    // Cashier 2 CANNOT self-reconcile own variance (Separation of Duties)
    await expect(
      posRegisterService.reconcileRegisterSession({
        companyId,
        actorEmployeeId: cashier2Id,
        data: { registerSessionId: regSess.id, decisionNotes: 'Self approving' },
      })
    ).rejects.toThrow(PosAuthorizationError)

    // Manager reconciles cleanly
    const reconciled = await posRegisterService.reconcileRegisterSession({
      companyId,
      actorEmployeeId: managerId,
      data: { registerSessionId: regSess.id, decisionNotes: 'Manager verified shortage' },
    })
    expect(reconciled.status).toBe('RECONCILED')
    expect(reconciled.varianceApproved).toBe(true)
    expect(reconciled.reconciledByEmployeeId).toBe(managerId.toString())
  })
})

