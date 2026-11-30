/**
 * Shared Vitest Dashboard Test Harness & Multi-Persona Fixtures
 * Feature: 021-company-dashboard-api (T016)
 *
 * Provisions real PostgreSQL records (Company, Branches, Warehouses, Employees,
 * Roles, Role Assignments, Scopes, Overrides) for all 10 required security personas
 * plus domain verification datasets, and tears them down cleanly on completion.
 */

import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db/prisma'

export interface PersonaAccount {
  key: string
  token: string
  authUserId: string
  employeeId: bigint
  email: string
  branchId: bigint
}

export interface DashboardTestUniverse {
  suffix: string
  companyId: bigint
  currencyId: number
  branchAId: bigint
  branchBId: bigint
  warehouseA1Id: bigint
  warehouseB1Id: bigint
  virtualTransitWarehouseId: bigint | null
  personas: Record<string, PersonaAccount>
  tokenToUser: Map<string, { id: string; email: string }>
  cleanup: () => Promise<void>
}

export async function createPersonaEmployee(input: {
  companyId: bigint
  branchId: bigint
  email: string
  employeeNumber: string
  firstName: string
  lastName: string
  roleKey?: string
  scopeType?: 'COMPANY' | 'BRANCH' | 'WAREHOUSE'
  scopeBranchIds?: bigint[]
  scopeWarehouseIds?: bigint[]
  effectiveFrom?: Date
  effectiveTo?: Date | null
  status?: string
}): Promise<PersonaAccount> {
  const authUserId = randomUUID()
  await prisma.$executeRawUnsafe(
    `INSERT INTO auth.users (id, email, aud, role, created_at, updated_at)
     VALUES ($1::uuid, $2, 'authenticated', 'authenticated', NOW(), NOW())
     ON CONFLICT (id) DO NOTHING`,
    authUserId,
    input.email,
  )

  const emp = await prisma.employee.create({
    data: {
      authUserId,
      employeeNumber: input.employeeNumber,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      primaryBranchId: input.branchId,
      status: input.status ?? 'ACTIVE',
    },
  })

  if (input.roleKey) {
    const role = await prisma.role.findUniqueOrThrow({
      where: { key: input.roleKey },
      select: { id: true },
    })

    const assignment = await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: emp.id,
        roleId: role.id,
        scopeType: input.scopeType ?? 'COMPANY',
        status: 'ACTIVE',
        effectiveFrom: input.effectiveFrom ?? new Date(Date.now() - 60_000),
        effectiveTo: input.effectiveTo ?? null,
        assignmentReason: 'Dashboard test persona setup',
      },
    })

    if (input.scopeType === 'BRANCH' && input.scopeBranchIds?.length) {
      for (const bId of input.scopeBranchIds) {
        await prisma.assignmentScope.create({
          data: {
            assignmentId: assignment.id,
            scopeType: 'BRANCH',
            branchId: bId,
          },
        })
      }
    } else if (input.scopeType === 'WAREHOUSE' && input.scopeWarehouseIds?.length) {
      for (const wId of input.scopeWarehouseIds) {
        await prisma.assignmentScope.create({
          data: {
            assignmentId: assignment.id,
            scopeType: 'WAREHOUSE',
            warehouseId: wId,
          },
        })
      }
    }
  }

  return {
    key: input.employeeNumber,
    token: `test-token-${authUserId}`,
    authUserId,
    employeeId: emp.id,
    email: input.email,
    branchId: input.branchId,
  }
}

export async function setupDashboardTestUniverse(
  tag = 'dash',
): Promise<DashboardTestUniverse> {
  const suffix = `${tag}-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`

  const company =
    (await prisma.company.findFirst({
      where: { code: 'COMPANY-ENTERPRISE', isActive: true },
    })) ??
    (await prisma.company.findFirstOrThrow({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    }))

  const [branchType, warehouseType, warehouseStatus] = await Promise.all([
    prisma.branchType.findFirstOrThrow({ orderBy: { id: 'asc' } }),
    prisma.warehouseType.findFirstOrThrow({ orderBy: { id: 'asc' } }),
    prisma.warehouseStatus.findFirstOrThrow({ orderBy: { id: 'asc' } }),
  ])

  const branchA = await prisma.branch.create({
    data: {
      companyId: company.id,
      branchCode: `BR-A-${suffix}`,
      name: `Dashboard Branch A ${suffix}`,
      branchTypeId: branchType.id,
      isActive: true,
    },
  })

  const branchB = await prisma.branch.create({
    data: {
      companyId: company.id,
      branchCode: `BR-B-${suffix}`,
      name: `Dashboard Branch B ${suffix}`,
      branchTypeId: branchType.id,
      isActive: true,
    },
  })

  const warehouseA1 = await prisma.warehouse.create({
    data: {
      branchId: branchA.id,
      warehouseCode: `WH-A1-${suffix}`,
      name: `Dashboard WH A1 ${suffix}`,
      warehouseTypeId: warehouseType.id,
      warehouseStatusId: warehouseStatus.id,
    },
  })

  const warehouseB1 = await prisma.warehouse.create({
    data: {
      branchId: branchB.id,
      warehouseCode: `WH-B1-${suffix}`,
      name: `Dashboard WH B1 ${suffix}`,
      warehouseTypeId: warehouseType.id,
      warehouseStatusId: warehouseStatus.id,
    },
  })

  const virtualWh = await prisma.warehouse.findFirst({
    where: { warehouseCode: 'WH-TRANSIT-VIRTUAL', branch: { companyId: company.id } },
    select: { id: true },
  })

  const createdEmployeeIds: bigint[] = []
  const tokenToUser = new Map<string, { id: string; email: string }>()

  const registerPersona = (name: string, acc: PersonaAccount) => {
    createdEmployeeIds.push(acc.employeeId)
    tokenToUser.set(acc.token, { id: acc.authUserId, email: acc.email })
    return { [name]: acc }
  }

  // Persona: Company Admin (full access)
  const companyAdmin = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchA.id,
    email: `admin-${suffix}@test.local`,
    employeeNumber: `EMP-ADM-${suffix}`,
    firstName: 'Admin',
    lastName: 'User',
    roleKey: 'company_admin',
    scopeType: 'COMPANY',
  })

  // Persona 2: Authenticated employee without dashboard.view (delivery_driver has 0 dashboard perms)
  const noDashboardView = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchA.id,
    email: `nodash-${suffix}@test.local`,
    employeeNumber: `EMP-NODASH-${suffix}`,
    firstName: 'NoDash',
    lastName: 'Driver',
    roleKey: 'delivery_driver',
    scopeType: 'COMPANY',
  })

  // Persona 3: Overview-only viewer (dashboard.view + dashboard.overview.view + dashboard.kpis.view + dashboard.attention.view + dashboard.activity.view, NO valuation/cash_variance)
  const overviewOnly = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchA.id,
    email: `overview-${suffix}@test.local`,
    employeeNumber: `EMP-OVR-${suffix}`,
    firstName: 'Overview',
    lastName: 'Viewer',
    scopeType: 'COMPANY',
  })
  const overviewPerms = await prisma.permission.findMany({
    where: {
      key: {
        in: [
          'dashboard.view',
          'dashboard.overview.view',
          'dashboard.kpis.view',
          'dashboard.attention.view',
          'dashboard.activity.view',
        ],
      },
    },
  })
  for (const p of overviewPerms) {
    await prisma.userPermissionOverride.create({
      data: {
        employeeId: overviewOnly.employeeId,
        permissionId: p.id,
        effect: 'GRANT',
        scopeType: 'COMPANY',
        status: 'ACTIVE',
        reason: 'Overview-only test persona',
        createdById: companyAdmin.employeeId,
      },
    })
  }

  // Persona 4: Inventory Balances without valuation (warehouse_manager has inventory.balances without inventory.valuation)
  const inventoryNoValuation = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchA.id,
    email: `invnoval-${suffix}@test.local`,
    employeeNumber: `EMP-INVNOVAL-${suffix}`,
    firstName: 'Inventory',
    lastName: 'NoVal',
    roleKey: 'warehouse_manager',
    scopeType: 'COMPANY',
  })

  // Persona 5: POS Sessions without cash_variance or sales
  const posNoCashVariance = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchA.id,
    email: `posnovar-${suffix}@test.local`,
    employeeNumber: `EMP-POSNOVAR-${suffix}`,
    firstName: 'Pos',
    lastName: 'Basic',
    scopeType: 'COMPANY',
  })
  const posBasicPerms = await prisma.permission.findMany({
    where: {
      key: {
        in: ['dashboard.view', 'dashboard.pos.view', 'dashboard.pos.terminals.view', 'dashboard.pos.sessions.view'],
      },
    },
  })
  for (const p of posBasicPerms) {
    await prisma.userPermissionOverride.create({
      data: {
        employeeId: posNoCashVariance.employeeId,
        permissionId: p.id,
        effect: 'GRANT',
        scopeType: 'COMPANY',
        status: 'ACTIVE',
        reason: 'POS without cash variance test persona',
        createdById: companyAdmin.employeeId,
      },
    })
  }

  // Persona 6: Branch A Restricted Manager
  const branchAManager = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchA.id,
    email: `brancha-${suffix}@test.local`,
    employeeNumber: `EMP-BRA-${suffix}`,
    firstName: 'BranchA',
    lastName: 'Manager',
    roleKey: 'branch_manager',
    scopeType: 'BRANCH',
    scopeBranchIds: [branchA.id],
  })

  // Persona 7: Warehouse A1 Restricted Clerk
  const warehouseA1Clerk = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchA.id,
    email: `wha1-${suffix}@test.local`,
    employeeNumber: `EMP-WHA1-${suffix}`,
    firstName: 'WarehouseA1',
    lastName: 'Clerk',
    roleKey: 'warehouse_supervisor',
    scopeType: 'WAREHOUSE',
    scopeWarehouseIds: [warehouseA1.id],
  })

  // Persona 8: Employee B (notification isolation)
  const employeeB = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchB.id,
    email: `empb-${suffix}@test.local`,
    employeeNumber: `EMP-B-${suffix}`,
    firstName: 'Employee',
    lastName: 'B',
    roleKey: 'branch_manager',
    scopeType: 'BRANCH',
    scopeBranchIds: [branchB.id],
  })

  // Persona 9: Export without valuation
  const exportNoValuation = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchA.id,
    email: `expnoval-${suffix}@test.local`,
    employeeNumber: `EMP-EXPNOVAL-${suffix}`,
    firstName: 'Export',
    lastName: 'NoVal',
    scopeType: 'COMPANY',
  })
  const exportPerms = await prisma.permission.findMany({
    where: {
      key: {
        in: [
          'dashboard.view',
          'dashboard.export',
          'dashboard.filters.use',
          'dashboard.inventory.view',
          'dashboard.inventory.balances.view',
        ],
      },
    },
  })
  for (const p of exportPerms) {
    await prisma.userPermissionOverride.create({
      data: {
        employeeId: exportNoValuation.employeeId,
        permissionId: p.id,
        effect: 'GRANT',
        scopeType: 'COMPANY',
        status: 'ACTIVE',
        reason: 'Export without valuation test persona',
        createdById: companyAdmin.employeeId,
      },
    })
  }

  // Persona 10: Analytics without financial view
  const analyticsNoFinancial = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchA.id,
    email: `ananofin-${suffix}@test.local`,
    employeeNumber: `EMP-ANANOFIN-${suffix}`,
    firstName: 'Analyst',
    lastName: 'NonFin',
    roleKey: 'inventory_manager',
    scopeType: 'COMPANY',
  })

  // Extra Persona: Expired role assignment (should be denied!)
  const expiredAssignmentUser = await createPersonaEmployee({
    companyId: company.id,
    branchId: branchA.id,
    email: `expired-${suffix}@test.local`,
    employeeNumber: `EMP-EXP-${suffix}`,
    firstName: 'Expired',
    lastName: 'User',
    roleKey: 'company_admin',
    scopeType: 'COMPANY',
    effectiveFrom: new Date(Date.now() - 86_400_000 * 10),
    effectiveTo: new Date(Date.now() - 86_400_000),
  })

  const personas: Record<string, PersonaAccount> = {
    ...registerPersona('companyAdmin', companyAdmin),
    ...registerPersona('noDashboardView', noDashboardView),
    ...registerPersona('overviewOnly', overviewOnly),
    ...registerPersona('inventoryNoValuation', inventoryNoValuation),
    ...registerPersona('posNoCashVariance', posNoCashVariance),
    ...registerPersona('branchAManager', branchAManager),
    ...registerPersona('warehouseA1Clerk', warehouseA1Clerk),
    ...registerPersona('employeeB', employeeB),
    ...registerPersona('exportNoValuation', exportNoValuation),
    ...registerPersona('analyticsNoFinancial', analyticsNoFinancial),
    ...registerPersona('expiredAssignmentUser', expiredAssignmentUser),
  }

  return {
    suffix,
    companyId: company.id,
    currencyId: company.defaultCurrencyId,
    branchAId: branchA.id,
    branchBId: branchB.id,
    warehouseA1Id: warehouseA1.id,
    warehouseB1Id: warehouseB1.id,
    virtualTransitWarehouseId: virtualWh?.id ?? null,
    personas,
    tokenToUser,
    cleanup: async () => {
      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`)
        if (createdEmployeeIds.length > 0) {
          await tx.userPermissionOverride.deleteMany({
            where: { employeeId: { in: createdEmployeeIds } },
          })
          const assignments = await tx.employeeRoleAssignment.findMany({
            where: { employeeId: { in: createdEmployeeIds } },
            select: { id: true },
          })
          const assignmentIds = assignments.map((a) => a.id)
          if (assignmentIds.length > 0) {
            await tx.assignmentScope.deleteMany({
              where: { assignmentId: { in: assignmentIds } },
            })
            await tx.employeeRoleAssignment.deleteMany({
              where: { id: { in: assignmentIds } },
            })
          }
          await tx.securityAuditLog.deleteMany({
            where: {
              OR: [
                { actorEmployeeId: { in: createdEmployeeIds } },
                { targetEmployeeId: { in: createdEmployeeIds } },
              ],
            },
          })
          await tx.employee.deleteMany({
            where: { id: { in: createdEmployeeIds } },
          })
        }
        const authIds = Array.from(tokenToUser.values()).map((u) => u.id)
        if (authIds.length > 0) {
          await tx.$executeRawUnsafe(
            `DELETE FROM auth.users WHERE id = ANY($1::uuid[])`,
            authIds,
          )
        }
        await tx.warehouse.deleteMany({
          where: { id: { in: [warehouseA1.id, warehouseB1.id] } },
        })
        await tx.branch.deleteMany({
          where: { id: { in: [branchA.id, branchB.id] } },
        })
      })
    },
  }
}

export async function invokeDashboardRoute(
  routeModule: { Route: unknown },
  method: 'GET' | 'POST',
  pathAndQuery: string,
  options?: {
    token?: string | null
    params?: Record<string, string>
    body?: unknown
  },
): Promise<{ status: number; json: any; response: Response }> {
  const routeAny = routeModule.Route as {
    options?: {
      server?: {
        handlers?: Record<
          string,
          (ctx: { request: Request; params: Record<string, string> }) => Promise<Response>
        >
      }
    }
  }

  const handler = routeAny?.options?.server?.handlers?.[method]
  if (!handler) {
    throw new Error(`Route handler for ${method} not found on route`)
  }

  const headers = new Headers()
  if (options?.token) {
    headers.set('Authorization', `Bearer ${options.token}`)
  }
  let bodyStr: string | undefined
  if (options?.body !== undefined) {
    headers.set('Content-Type', 'application/json')
    bodyStr = JSON.stringify(options.body)
  }

  const request = new Request(`http://localhost:3055${pathAndQuery}`, {
    method,
    headers,
    body: method === 'POST' ? bodyStr : undefined,
  })

  const response = await handler({
    request,
    params: options?.params ?? {},
  })

  let json: any = null
  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    json = await response.json()
  }

  return { status: response.status, json, response }
}
