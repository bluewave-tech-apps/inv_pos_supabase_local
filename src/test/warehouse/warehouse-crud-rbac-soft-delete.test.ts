import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { WarehouseService } from '@/modules/warehouse/services/warehouse.service'
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from '@/modules/warehouse/utils/warehouse-filters'
import {
  authorizeOperation,
  resolveAuthorizedWarehouseScope,
} from '@/modules/rbac/services/operation-authorizer.server'
import { logSecurityEvent } from '@/modules/rbac/services/audit.server'

describe('Warehouse CRUD, Guarded Soft-Delete & End-to-End RBAC', () => {
  let companyId: bigint
  let branchAId: bigint
  let branchBId: bigint
  let warehouseTypeId: number
  let activeStatusId: number
  let inactiveStatusId: number
  let deletedStatusId: number
  let zoneTypeId: number

  let actorEmployeeId: bigint
  let noAccessEmployeeId: bigint
  let branchScopedEmployeeId: bigint
  let warehouseScopedEmployeeId: bigint
  let superAdminEmployeeId: bigint

  let testRoleViewId: string
  let testRoleSuperId: string

  const createdWarehouseIds: bigint[] = []
  const createdBranchIds: bigint[] = []
  const createdEmployeeIds: bigint[] = []
  const createdRoleIds: string[] = []

  beforeAll(async () => {
    const branchA = await prisma.branch.findFirstOrThrow({ where: { branchCode: 'HQ-CAIRO' } })
    companyId = branchA.companyId
    branchAId = branchA.id

    const branchType = await prisma.branchType.findFirstOrThrow()
    const existingBranchB = await prisma.branch.findFirst({
      where: { companyId, branchCode: 'BR-WH-RBAC-B' },
    })
    const branchB =
      existingBranchB ??
      (await prisma.branch.create({
        data: {
          companyId,
          branchCode: 'BR-WH-RBAC-B',
          name: 'Warehouse Test Branch B',
          branchTypeId: branchType.id,
          isActive: true,
        },
      }))
    branchBId = branchB.id
    if (!existingBranchB) createdBranchIds.push(branchB.id)

    const wt = await prisma.warehouseType.findFirstOrThrow({ where: { isActive: true } })
    const wsActive = await prisma.warehouseStatus.findUniqueOrThrow({ where: { code: 'ACTIVE' } })
    const wsInactive = await prisma.warehouseStatus.findUniqueOrThrow({ where: { code: 'INACTIVE' } })
    const wsDeleted = await prisma.warehouseStatus.findUniqueOrThrow({ where: { code: 'DELETED' } })
    const zt = await prisma.warehouseZoneType.findFirstOrThrow({ where: { isActive: true } })

    warehouseTypeId = wt.id
    activeStatusId = wsActive.id
    inactiveStatusId = wsInactive.id
    deletedStatusId = wsDeleted.id
    zoneTypeId = zt.id

    // Clean up any leftover test warehouses from interrupted runs
    const staleWhs = await prisma.warehouse.findMany({
      where: {
        warehouseCode: { in: ['WH-CRUD-01', 'WH-CRUD-02', 'WH-USED-01', 'WH-REUSE-01'] },
      },
      select: { id: true },
    })
    if (staleWhs.length > 0) {
      const staleIds = staleWhs.map((w) => w.id)
      await prisma.warehouseZone.deleteMany({ where: { warehouseId: { in: staleIds } } })
      await prisma.assignmentScope.deleteMany({ where: { warehouseId: { in: staleIds } } })
      await prisma.warehouse.deleteMany({ where: { id: { in: staleIds } } })
    }

    const createTestEmployee = async (num: string, email: string, primaryBranchId: bigint) => {
      const existing = await prisma.employee.findUnique({ where: { employeeNumber: num } })
      if (existing) return existing
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: num,
          firstName: 'Test',
          lastName: num,
          email,
          primaryBranchId,
        },
      })
      createdEmployeeIds.push(emp.id)
      return emp
    }

    const actor = await createTestEmployee('EMP-WH-ACTOR', 'wh.actor@test.local', branchAId)
    const noAccess = await createTestEmployee('EMP-WH-NONE', 'wh.none@test.local', branchAId)
    const brScoped = await createTestEmployee('EMP-WH-BR', 'wh.branch@test.local', branchAId)
    const whScoped = await createTestEmployee('EMP-WH-WH', 'wh.wh@test.local', branchAId)
    const sa = await createTestEmployee('EMP-WH-SA', 'wh.sa@test.local', branchAId)

    actorEmployeeId = actor.id
    noAccessEmployeeId = noAccess.id
    branchScopedEmployeeId = brScoped.id
    warehouseScopedEmployeeId = whScoped.id
    superAdminEmployeeId = sa.id

    // Ensure permissions exist in DB
    const viewPerm = await prisma.permission.findUniqueOrThrow({
      where: { key: 'warehouses.warehouse.view' },
    })

    // Role with only warehouses.warehouse.view
    const roleViewKey = 'test_wh_viewer_only'
    const existingViewRole = await prisma.role.findUnique({ where: { key: roleViewKey } })
    const roleView =
      existingViewRole ??
      (await prisma.role.create({
        data: {
          key: roleViewKey,
          name: 'Test Warehouse Viewer',
          roleType: 'BUSINESS',
        },
      }))
    if (!existingViewRole) createdRoleIds.push(roleView.id)
    testRoleViewId = roleView.id

    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: roleView.id, permissionId: viewPerm.id } },
      update: {},
      create: { roleId: roleView.id, permissionId: viewPerm.id },
    })

    // Super admin role lookup or create
    const existingSaRole = await prisma.role.findUnique({ where: { key: 'super_admin' } })
    if (existingSaRole) {
      testRoleSuperId = existingSaRole.id
    } else {
      const saRole = await prisma.role.create({
        data: { key: 'super_admin', name: 'Super Admin', roleType: 'SYSTEM' },
      })
      createdRoleIds.push(saRole.id)
      testRoleSuperId = saRole.id
    }

    // Assign Super Admin to sa employee
    await prisma.employeeRoleAssignment.deleteMany({
      where: {
        employeeId: { in: [branchScopedEmployeeId, warehouseScopedEmployeeId, superAdminEmployeeId] },
      },
    })

    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: superAdminEmployeeId,
        roleId: testRoleSuperId,
        scopeType: 'COMPANY',
        status: 'ACTIVE',
      },
    })

    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: branchScopedEmployeeId,
        roleId: testRoleViewId,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: {
          create: [{ scopeType: 'BRANCH', branchId: branchBId }],
        },
      },
    })
  })

  afterAll(async () => {
    await prisma.employeeRoleAssignment.deleteMany({
      where: {
        employeeId: { in: [branchScopedEmployeeId, warehouseScopedEmployeeId, superAdminEmployeeId] },
      },
    })
    if (createdWarehouseIds.length > 0) {
      await prisma.warehouseZone.deleteMany({ where: { warehouseId: { in: createdWarehouseIds } } })
      await prisma.assignmentScope.deleteMany({ where: { warehouseId: { in: createdWarehouseIds } } })
      await prisma.warehouse.deleteMany({ where: { id: { in: createdWarehouseIds } } })
    }
    if (createdEmployeeIds.length > 0) {
      await prisma.securityAuditLog.deleteMany({
        where: { actorEmployeeId: { in: createdEmployeeIds } },
      })
      await prisma.employee.deleteMany({ where: { id: { in: createdEmployeeIds } } })
    }
    if (createdRoleIds.length > 0) {
      await prisma.rolePermission.deleteMany({ where: { roleId: { in: createdRoleIds } } })
      await prisma.role.deleteMany({ where: { id: { in: createdRoleIds } } })
    }
    if (createdBranchIds.length > 0) {
      await prisma.branch.deleteMany({ where: { id: { in: createdBranchIds } } })
    }
  })

  it('creates warehouse with isCentral and rejects DELETED status on create', async () => {
    await expect(
      WarehouseService.createWarehouse({
        branchId: branchAId,
        warehouseCode: 'WH-CRUD-01',
        name: 'Should Fail Deleted',
        warehouseTypeId,
        warehouseStatusId: deletedStatusId,
      })
    ).rejects.toThrow(/DELETED/)

    const created = await WarehouseService.createWarehouse({
      branchId: branchAId,
      warehouseCode: 'WH-CRUD-01',
      name: 'CRUD Warehouse One',
      warehouseTypeId,
      warehouseStatusId: activeStatusId,
      description: 'Initial facility',
      allowNegativeStock: true,
      isCentral: true,
    })
    createdWarehouseIds.push(created.id)

    expect(created.isCentral).toBe(true)
    expect(created.allowNegativeStock).toBe(true)
    expect(created.deletedAt).toBeNull()

    const detail = await WarehouseService.getWarehouseById(created.id)
    expect(detail.warehouseCode).toBe('WH-CRUD-01')
    expect(detail.isCentral).toBe(true)
    expect(detail.usage.isUsed).toBe(false)
    expect(detail.usage.totalReferences).toBe(0)
  })

  it('allows full edit including branch change when warehouse is unused, and rejects DELETED status', async () => {
    const wh = await WarehouseService.createWarehouse({
      branchId: branchAId,
      warehouseCode: 'WH-CRUD-02',
      name: 'Unused Editable Warehouse',
      warehouseTypeId,
      warehouseStatusId: activeStatusId,
      isCentral: false,
    })
    createdWarehouseIds.push(wh.id)

    await expect(
      WarehouseService.updateWarehouse({
        warehouseId: wh.id,
        branchId: branchAId,
        warehouseCode: 'WH-CRUD-02',
        name: 'Bad Status',
        warehouseTypeId,
        warehouseStatusId: deletedStatusId,
        allowNegativeStock: false,
        isCentral: false,
      })
    ).rejects.toThrow(/DELETED/)

    const { after } = await WarehouseService.updateWarehouse({
      warehouseId: wh.id,
      branchId: branchBId,
      warehouseCode: 'WH-CRUD-02',
      name: 'Updated Branch B Warehouse',
      warehouseTypeId,
      warehouseStatusId: inactiveStatusId,
      description: 'Moved to Branch B while unused',
      allowNegativeStock: true,
      isCentral: true,
    })

    expect(after.branchId).toBe(branchBId)
    expect(after.name).toBe('Updated Branch B Warehouse')
    expect(after.isCentral).toBe(true)
    expect(after.allowNegativeStock).toBe(true)
  })

  it('blocks branch reassignment and soft-delete when warehouse is used, showing categorized breakdown', async () => {
    const usedWh = await WarehouseService.createWarehouse({
      branchId: branchAId,
      warehouseCode: 'WH-USED-01',
      name: 'Used Warehouse',
      warehouseTypeId,
      warehouseStatusId: activeStatusId,
    })
    createdWarehouseIds.push(usedWh.id)

    const zone = await WarehouseService.createWarehouseZone({
      warehouseId: usedWh.id,
      zoneTypeId,
      code: 'Z-USED-01',
      name: 'Used Zone 1',
    })

    const usage = await WarehouseService.getWarehouseUsage(usedWh.id)
    expect(usage.isUsed).toBe(true)
    expect(usage.totalReferences).toBe(1)
    const topoCat = usage.categories.find((c) => c.key === 'topology_config')
    expect(topoCat?.count).toBe(1)
    expect(topoCat?.items).toEqual([{ key: 'zones', count: 1 }])

    // Changing branch must fail when used
    await expect(
      WarehouseService.updateWarehouse({
        warehouseId: usedWh.id,
        branchId: branchBId,
        warehouseCode: 'WH-USED-01',
        name: 'Used Warehouse',
        warehouseTypeId,
        warehouseStatusId: activeStatusId,
        allowNegativeStock: false,
        isCentral: false,
      })
    ).rejects.toThrow(/WAREHOUSE_BRANCH_LOCKED/)

    // Changing name/description on the same branch succeeds
    const { after } = await WarehouseService.updateWarehouse({
      warehouseId: usedWh.id,
      branchId: branchAId,
      warehouseCode: 'WH-USED-01',
      name: 'Used Warehouse Renamed',
      warehouseTypeId,
      warehouseStatusId: activeStatusId,
      allowNegativeStock: false,
      isCentral: false,
    })
    expect(after.name).toBe('Used Warehouse Renamed')

    // Soft-delete must fail while zone exists
    await expect(
      WarehouseService.softDeleteWarehouse(usedWh.id, actorEmployeeId)
    ).rejects.toThrow(/WAREHOUSE_IN_USE/)

    // Remove zone so warehouse becomes unused
    await prisma.warehouseZone.delete({ where: { id: zone.id } })
  })

  it('soft-deletes unused warehouse (status=DELETED, hidden from active loaders, code reusable, readable by ID)', async () => {
    const wh = await WarehouseService.createWarehouse({
      branchId: branchAId,
      warehouseCode: 'WH-REUSE-01',
      name: 'Original Reusable Warehouse',
      warehouseTypeId,
      warehouseStatusId: activeStatusId,
    })
    createdWarehouseIds.push(wh.id)

    const result = await WarehouseService.softDeleteWarehouse(wh.id, actorEmployeeId)
    expect(result.after.warehouseStatusId).toBe(deletedStatusId)
    expect(result.after.deletedAt).not.toBeNull()
    expect(result.after.deletedByEmployeeId).toBe(actorEmployeeId)

    // Excluded from listWarehouses and operational ACTIVE_NON_DELETED_WAREHOUSE_WHERE queries
    const listed = await WarehouseService.listWarehouses()
    expect(listed.some((w) => w.id === wh.id.toString())).toBe(false)

    const opMatch = await prisma.warehouse.findFirst({
      where: { id: wh.id, ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE },
    })
    expect(opMatch).toBeNull()

    // Still saved in DB and readable via getWarehouseById
    const detail = await WarehouseService.getWarehouseById(wh.id)
    expect(detail.deletedAt).not.toBeNull()
    expect(detail.warehouseStatusCode).toBe('DELETED')

    // Warehouse status dropdown excludes DELETED by default, includes it when requested
    const normalStatuses = await WarehouseService.listWarehouseStatuses(false)
    expect(normalStatuses.some((s) => s.code === 'DELETED')).toBe(false)
    const adminStatuses = await WarehouseService.listWarehouseStatuses(true)
    expect(adminStatuses.some((s) => s.code === 'DELETED')).toBe(true)

    // Code WH-REUSE-01 is now reusable on the same branch!
    const recreated = await WarehouseService.createWarehouse({
      branchId: branchAId,
      warehouseCode: 'WH-REUSE-01',
      name: 'Recreated Warehouse',
      warehouseTypeId,
      warehouseStatusId: activeStatusId,
    })
    createdWarehouseIds.push(recreated.id)
    expect(recreated.id).not.toBe(wh.id)
  })

  it('enforces RBAC permissions, branch/warehouse scoping, Super Admin access, and audit logging', async () => {
    const whInA = createdWarehouseIds[0]
    const whInB = createdWarehouseIds[1]

    // Assign warehouse-scoped viewer role to warehouseScopedEmployeeId for whInA only
    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: warehouseScopedEmployeeId,
        roleId: testRoleViewId,
        scopeType: 'WAREHOUSE',
        status: 'ACTIVE',
        scopes: {
          create: [{ scopeType: 'WAREHOUSE', warehouseId: whInA }],
        },
      },
    })

    // 1. User with no roles/permissions is denied
    await expect(
      authorizeOperation({
        requiredPermission: 'warehouses.warehouse.view',
        employeeId: noAccessEmployeeId.toString(),
        throwOnDenied: true,
      })
    ).rejects.toThrow(/FORBIDDEN/)

    await expect(
      resolveAuthorizedWarehouseScope({
        requiredPermission: 'warehouses.warehouse.view',
        employeeId: noAccessEmployeeId.toString(),
        throwOnDenied: true,
      })
    ).rejects.toThrow(/FORBIDDEN/)

    // 2. Branch-scoped viewer (Branch B) sees Branch B warehouses, denied on Branch A & mutations
    const branchScope = await resolveAuthorizedWarehouseScope({
      requiredPermission: 'warehouses.warehouse.view',
      employeeId: branchScopedEmployeeId.toString(),
      throwOnDenied: true,
    })
    const branchVisible = await WarehouseService.listWarehouses({ scope: branchScope })
    expect(branchVisible.every((w) => w.branchId === branchBId.toString())).toBe(true)
    expect(branchVisible.some((w) => w.id === whInB.toString())).toBe(true)
    expect(branchVisible.some((w) => w.id === whInA.toString())).toBe(false)

    await expect(
      authorizeOperation({
        requiredPermission: 'warehouses.warehouse.delete',
        branchId: branchBId.toString(),
        warehouseId: whInB.toString(),
        employeeId: branchScopedEmployeeId.toString(),
        throwOnDenied: true,
      })
    ).rejects.toThrow(/FORBIDDEN/)

    // 3. Warehouse-scoped viewer sees only whInA
    const whScope = await resolveAuthorizedWarehouseScope({
      requiredPermission: 'warehouses.warehouse.view',
      employeeId: warehouseScopedEmployeeId.toString(),
      throwOnDenied: true,
    })
    const whVisible = await WarehouseService.listWarehouses({ scope: whScope })
    expect(whVisible.map((w) => w.id)).toEqual([whInA.toString()])

    // 4. Super Admin gets unrestricted access
    const saScope = await resolveAuthorizedWarehouseScope({
      requiredPermission: 'warehouses.warehouse.delete',
      employeeId: superAdminEmployeeId.toString(),
      throwOnDenied: true,
    })
    expect(saScope.isUnrestricted).toBe(true)

    // 5. Security audit log accepts WAREHOUSE events
    const auditRes = await logSecurityEvent({
      actorEmployeeId: actorEmployeeId,
      eventType: 'WAREHOUSE_SOFT_DELETED',
      targetEntityType: 'WAREHOUSE',
      targetEntityId: whInA.toString(),
      reason: 'Automated test verification',
    })
    expect(auditRes.success).toBe(true)
  })
})
