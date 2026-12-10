/**
 * Employee Management Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/employees/api/employees.server
 */

import crypto from 'node:crypto'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { logSecurityEvent } from '@/modules/rbac/services/audit.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import { invalidateTenantContextByUser } from '@/modules/tenant-context/services/tenant-context-cache.server'
import {
  createEmployeeSchema,
  createEmployeeDirectSchema,
  inviteEmployeeSchema,
  updateEmployeeSchema,
  acceptInvitationFormSchema,
} from '../schemas/employee.schema'
import type { EmployeeListItem, EmployeeDetail } from '../types/employee.types'

async function syncEmployeeToTenantUsers(params: {
  authUserId: string | null | undefined
  parentTenantId: string | null | undefined
  externalEmployeeId: bigint
  email: string
  status: string
  roleIds?: string[]
}): Promise<void> {
  if (!params.authUserId || !params.parentTenantId) return

  let isAdmin = false
  if (params.roleIds && params.roleIds.length > 0) {
    const adminRoles = await prisma.role.count({
      where: {
        id: { in: params.roleIds },
        key: { in: ['super_admin', 'company_admin'] },
        isActive: true,
      },
    })
    isAdmin = adminRoles > 0
  } else {
    const existingAdmin = await prisma.employeeRoleAssignment.count({
      where: {
        employeeId: params.externalEmployeeId,
        status: 'ACTIVE',
        role: { key: { in: ['super_admin', 'company_admin'] }, isActive: true },
      },
    })
    isAdmin = existingAdmin > 0
  }

  const normalizedStatus =
    params.status === 'ACTIVE'
      ? 'active'
      : params.status === 'INVITED'
        ? 'invited'
        : params.status === 'SUSPENDED'
          ? 'suspended'
          : params.status === 'BLOCKED'
            ? 'blocked'
            : 'deactivated'

  await queryBluewaveCore(
    `INSERT INTO bluewave_core.tenant_users (
       auth_user_id, parent_tenant_id, user_type, external_employee_id, email, status
     )
     VALUES (
       $1::uuid,
       $2::uuid,
       CASE WHEN EXISTS (
         SELECT 1 FROM bluewave_core.tenants t
         WHERE t.id = $2::uuid AND t.owner_auth_user_id = $1::uuid
       ) THEN 'tenant_owner' WHEN $6::boolean THEN 'tenant_admin' ELSE 'tenant_user' END,
       $3,
       $4,
       $5
     )
     ON CONFLICT (auth_user_id) DO UPDATE
       SET external_employee_id = EXCLUDED.external_employee_id,
           user_type = CASE
             WHEN bluewave_core.tenant_users.user_type = 'tenant_owner' THEN 'tenant_owner'
             ELSE EXCLUDED.user_type
           END,
           email = EXCLUDED.email,
           status = EXCLUDED.status,
           updated_at = now()`,
    [
      params.authUserId,
      params.parentTenantId,
      params.externalEmployeeId.toString(),
      params.email.toLowerCase(),
      normalizedStatus,
      isAdmin,
    ],
  ).catch((err) => {
    console.warn('[employees.server] Failed to sync tenant_users:', err)
  })

  invalidateTenantContextByUser(params.authUserId)
}

async function assertEmployeeTenantBranchAndRoles(params: {
  companyId: bigint
  actorEmployeeId: bigint
  primaryBranchId: bigint
  initialRoles?: Array<{
    roleId: string
    scopeType: 'COMPANY' | 'BRANCH' | 'WAREHOUSE'
    targetBranchIds?: string[]
    targetWarehouseIds?: string[]
  }>
}): Promise<void> {
  const branch = await prisma.branch.findFirst({
    where: { id: params.primaryBranchId, companyId: params.companyId },
    select: { id: true },
  })
  if (!branch) {
    throw new Error('FORBIDDEN: Primary branch does not belong to your company')
  }

  if (!params.initialRoles || params.initialRoles.length === 0) {
    return
  }

  const roleIds = params.initialRoles.map((r) => r.roleId)
  const roles = await prisma.role.findMany({
    where: { id: { in: roleIds }, isActive: true },
    select: { id: true, key: true },
  })
  if (roles.some((r) => r.key === 'super_admin')) {
    const superAdminAuth = await authorizeOperation({
      requiredPermission: 'system.super_admin',
      employeeId: params.actorEmployeeId.toString(),
      throwOnDenied: false,
    })
    const hasSuperRole = superAdminAuth.allowed
      ? true
      : Boolean(
          await prisma.employeeRoleAssignment.findFirst({
            where: {
              employeeId: params.actorEmployeeId,
              status: 'ACTIVE',
              role: { key: 'super_admin', isActive: true },
            },
            select: { id: true },
          })
        )
    if (!hasSuperRole) {
      throw new Error('FORBIDDEN: Only super administrators can assign the super_admin role')
    }
  }

  const branchIdsToCheck = new Set<bigint>()
  const warehouseIdsToCheck = new Set<bigint>()
  for (const ir of params.initialRoles) {
    if (ir.scopeType === 'BRANCH' && ir.targetBranchIds) {
      for (const bid of ir.targetBranchIds) branchIdsToCheck.add(BigInt(bid))
    }
    if (ir.scopeType === 'WAREHOUSE' && ir.targetWarehouseIds) {
      for (const wid of ir.targetWarehouseIds) warehouseIdsToCheck.add(BigInt(wid))
    }
  }

  if (branchIdsToCheck.size > 0) {
    const validBranches = await prisma.branch.count({
      where: { id: { in: Array.from(branchIdsToCheck) }, companyId: params.companyId },
    })
    if (validBranches !== branchIdsToCheck.size) {
      throw new Error('FORBIDDEN: One or more target branches do not belong to your company')
    }
  }

  if (warehouseIdsToCheck.size > 0) {
    const validWarehouses = await prisma.warehouse.count({
      where: {
        id: { in: Array.from(warehouseIdsToCheck) },
        branch: { companyId: params.companyId },
      },
    })
    if (validWarehouses !== warehouseIdsToCheck.size) {
      throw new Error('FORBIDDEN: One or more target warehouses do not belong to your company')
    }
  }
}

/**
 * Server function: Get list of employees with department, primary branch, and active roles
 */
export const getEmployeesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        search: z.string().optional(),
        status: z.string().optional(),
        branchId: z.string().optional(),
        departmentId: z.string().optional(),
        limit: z.number().optional().default(50),
        offset: z.number().optional().default(0),
      })
      .parse(data || {})
  )
  .handler(async ({ data }): Promise<{ employees: EmployeeListItem[]; total: number }> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['employees.staff.view', 'employees.profiles.view'],
    })
    const safeLimit = Math.min(Math.max(Math.trunc(data.limit ?? 50), 1), 200)
    const safeOffset = Math.max(Math.trunc(data.offset ?? 0), 0)

    const where: any = {
      primaryBranch: { companyId: ctx.companyId },
    }

    if (data.status) {
      where.status = data.status
    }
    if (data.branchId) {
      where.primaryBranchId = BigInt(data.branchId)
    }
    if (data.departmentId) {
      where.departmentId = BigInt(data.departmentId)
    }
    if (data.search) {
      where.OR = [
        { firstName: { contains: data.search, mode: 'insensitive' } },
        { lastName: { contains: data.search, mode: 'insensitive' } },
        { email: { contains: data.search, mode: 'insensitive' } },
        { employeeNumber: { contains: data.search, mode: 'insensitive' } },
      ]
    }

    const [total, rows] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({
        where,
        take: safeLimit,
        skip: safeOffset,
        orderBy: { createdAt: 'desc' },
        include: {
          department: { select: { id: true, name: true } },
          primaryBranch: { select: { id: true, name: true } },
          roleAssignments: {
            where: { status: 'ACTIVE' },
            include: {
              role: { select: { name: true } },
            },
          },
        },
      }),
    ])

    const employees: EmployeeListItem[] = rows.map((emp) => ({
      id: emp.id.toString(),
      authUserId: emp.authUserId,
      employeeNumber: emp.employeeNumber,
      firstName: emp.firstName,
      lastName: emp.lastName,
      fullName: `${emp.firstName} ${emp.lastName}`,
      email: emp.email,
      phone: emp.phone,
      jobTitle: emp.jobTitle,
      departmentId: emp.departmentId ? emp.departmentId.toString() : null,
      departmentName: emp.department?.name || null,
      primaryBranchId: emp.primaryBranchId.toString(),
      primaryBranchName: emp.primaryBranch?.name || null,
      status: emp.status as any,
      isAuthLinked: !!emp.authUserId,
      isPasswordChanged: emp.isPasswordChanged ?? false,
      activeRoleNames: emp.roleAssignments.map((ra) => ra.role.name),
      invitedAt: emp.invitedAt ? emp.invitedAt.toISOString() : null,
      joinedAt: emp.joinedAt ? emp.joinedAt.toISOString() : null,
      createdAt: emp.createdAt.toISOString(),
      updatedAt: emp.updatedAt.toISOString(),
    }))

    return { employees, total }
  })

/**
 * Server function: Get full employee details including assigned roles and overrides
 */
export const getEmployeeDetailServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z.object({ employeeId: z.string().min(1) }).parse(data)
  )
  .handler(async ({ data }): Promise<EmployeeDetail | null> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['employees.staff.view', 'employees.profiles.view'],
    })
    const emp = await prisma.employee.findFirst({
      where: {
        id: BigInt(data.employeeId),
        primaryBranch: { companyId: ctx.companyId },
      },
      include: {
        department: { select: { id: true, name: true } },
        primaryBranch: { select: { id: true, name: true } },
        managedBranches: {
          where: { isActive: true },
          select: { id: true, branchCode: true, name: true, isActive: true },
        },
        roleAssignments: {
          include: {
            role: true,
            scopes: {
              include: {
                branch: { select: { id: true, name: true } },
                warehouse: { select: { id: true, name: true } },
              },
            },
          },
        },
        permissionOverrides: {
          include: {
            permission: true,
          },
        },
      },
    })

    if (!emp) return null

    return {
      id: emp.id.toString(),
      authUserId: emp.authUserId,
      employeeNumber: emp.employeeNumber,
      firstName: emp.firstName,
      lastName: emp.lastName,
      fullName: `${emp.firstName} ${emp.lastName}`,
      email: emp.email,
      phone: emp.phone,
      jobTitle: emp.jobTitle,
      departmentId: emp.departmentId ? emp.departmentId.toString() : null,
      departmentName: emp.department?.name || null,
      primaryBranchId: emp.primaryBranchId.toString(),
      primaryBranchName: emp.primaryBranch?.name || null,
      managedBranch: emp.managedBranches?.[0]
        ? {
            id: emp.managedBranches[0].id.toString(),
            branchCode: emp.managedBranches[0].branchCode,
            name: emp.managedBranches[0].name,
            isActive: emp.managedBranches[0].isActive,
          }
        : null,
      status: emp.status as any,
      isAuthLinked: !!emp.authUserId,
      isPasswordChanged: emp.isPasswordChanged ?? false,
      activeRoleNames: emp.roleAssignments
        .filter((ra) => ra.status === 'ACTIVE')
        .map((ra) => ra.role.name),
      invitedAt: emp.invitedAt ? emp.invitedAt.toISOString() : null,
      joinedAt: emp.joinedAt ? emp.joinedAt.toISOString() : null,
      createdAt: emp.createdAt.toISOString(),
      updatedAt: emp.updatedAt.toISOString(),
      roles: emp.roleAssignments.map((ra) => ({
        assignmentId: ra.id,
        roleId: ra.role.id,
        roleKey: ra.role.key,
        roleName: ra.role.name,
        roleType: ra.role.roleType as any,
        scopeType: ra.scopeType as any,
        status: ra.status,
        effectiveFrom: ra.effectiveFrom.toISOString(),
        effectiveTo: ra.effectiveTo ? ra.effectiveTo.toISOString() : null,
        scopes: ra.scopes.map((s) => ({
          scopeType: s.scopeType as any,
          targetId: s.branchId?.toString() || s.warehouseId?.toString() || '',
          targetName: s.branch?.name || s.warehouse?.name || '',
        })),
      })),
      overrides: emp.permissionOverrides.map((po) => ({
        id: po.id,
        permissionKey: po.permission.key,
        permissionDisplayName: po.permission.displayName,
        effect: po.effect as any,
        scopeType: po.scopeType as any,
        status: po.status,
        reason: po.reason,
        effectiveFrom: po.effectiveFrom.toISOString(),
        effectiveTo: po.effectiveTo ? po.effectiveTo.toISOString() : null,
      })),
    }
  })

/**
 * Server function: Create new employee record
 */
export const createEmployeeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createEmployeeSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['employees.staff.create', 'employees.profiles.create'],
    })

    await assertEmployeeTenantBranchAndRoles({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      primaryBranchId: BigInt(data.primaryBranchId),
      initialRoles: data.initialRoles,
    })

    const employeeNumber =
      data.employeeNumber || `EMP-${Date.now().toString().slice(-6)}`

    const employee = await prisma.employee.create({
      data: {
        employeeNumber,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email.toLowerCase(),
        phone: data.phone || null,
        jobTitle: data.jobTitle || null,
        departmentId: data.departmentId ? BigInt(data.departmentId) : null,
        primaryBranchId: BigInt(data.primaryBranchId),
        parentTenantId: ctx.tenantId,
        status: data.status || 'DRAFT',
      },
    })

    // Assign initial roles if specified
    if (data.initialRoles && data.initialRoles.length > 0) {
      for (const ir of data.initialRoles) {
        const assignment = await prisma.employeeRoleAssignment.create({
          data: {
            employeeId: employee.id,
            roleId: ir.roleId,
            scopeType: ir.scopeType,
            status: 'ACTIVE',
            assignedById: ctx.employeeId,
          },
        })

        if (ir.scopeType === 'BRANCH' && ir.targetBranchIds) {
          for (const bid of ir.targetBranchIds) {
            await prisma.assignmentScope.create({
              data: {
                assignmentId: assignment.id,
                scopeType: 'BRANCH',
                branchId: BigInt(bid),
              },
            })
          }
        } else if (ir.scopeType === 'WAREHOUSE' && ir.targetWarehouseIds) {
          for (const wid of ir.targetWarehouseIds) {
            await prisma.assignmentScope.create({
              data: {
                assignmentId: assignment.id,
                scopeType: 'WAREHOUSE',
                warehouseId: BigInt(wid),
              },
            })
          }
        }
      }
    }

    await logSecurityEvent({
      actorAuthId: ctx.authUserId,
      actorEmployeeId: ctx.employeeId,
      eventType: 'EMPLOYEE_CREATED',
      targetEntityType: 'EMPLOYEE',
      targetEntityId: employee.id.toString(),
      targetEmployeeId: employee.id,
      newValues: {
        employeeNumber,
        email: data.email,
        name: `${data.firstName} ${data.lastName}`,
        status: data.status || 'DRAFT',
      },
      reason: 'Employee created via management console',
    })

    return {
      success: true,
      message: 'Employee record created successfully',
      employeeId: employee.id.toString(),
    }
  })

/**
 * Server function: Create employee & auth user directly with temporary password
 */
export const createEmployeeDirectServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createEmployeeDirectSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['employees.staff.create', 'employees.staff.invite'],
    })

    await assertEmployeeTenantBranchAndRoles({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      primaryBranchId: BigInt(data.primaryBranchId),
      initialRoles: data.initialRoles,
    })

    const adminClient = getSupabaseAdmin()
    const emailLower = data.email.toLowerCase()

    const existingEmployeeByEmail = await prisma.employee.findFirst({
      where: { email: { equals: emailLower, mode: 'insensitive' } },
      include: { primaryBranch: { select: { companyId: true } } },
    })
    if (
      existingEmployeeByEmail &&
      existingEmployeeByEmail.primaryBranch?.companyId !== ctx.companyId
    ) {
      return {
        success: false,
        message: 'Email is already registered to another organization.',
      }
    }

    // 1. Create or ensure user in Supabase Auth via Admin API (never overwrite another tenant/unlinked auth account)
    let authUserId: string | null = null

    try {
      const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
        email: emailLower,
        password: data.initialPassword,
        email_confirm: true,
        user_metadata: {
          first_name: data.firstName,
          last_name: data.lastName,
          phone: data.phone,
        },
      })

      if (authError) {
        if (
          authError.message?.toLowerCase().includes('already registered') ||
          authError.message?.toLowerCase().includes('already exists')
        ) {
          const { data: listData } = await adminClient.auth.admin.listUsers()
          const existingUser = listData.users.find(
            (u) => u.email?.toLowerCase() === emailLower
          )
          if (existingUser) {
            const linkedElsewhere = await prisma.employee.findFirst({
              where: {
                OR: [{ authUserId: existingUser.id }, { email: { equals: emailLower, mode: 'insensitive' } }],
              },
              include: { primaryBranch: { select: { companyId: true } } },
            })
            if (!linkedElsewhere || linkedElsewhere.primaryBranch?.companyId !== ctx.companyId) {
              return {
                success: false,
                message: 'Email is already registered to another account.',
              }
            }
            authUserId = existingUser.id
            await adminClient.auth.admin.updateUserById(existingUser.id, {
              password: data.initialPassword,
            })
          } else {
            return { success: false, message: authError.message }
          }
        } else {
          return { success: false, message: authError.message }
        }
      } else if (authData.user) {
        authUserId = authData.user.id
      }
    } catch (err: any) {
      console.error('[createEmployeeDirectServerFn] Failed creating Supabase auth user:', err)
      return {
        success: false,
        message: err.message || 'Failed to create authentication credentials',
      }
    }

    if (!authUserId) {
      return { success: false, message: 'Could not obtain user ID from authentication provider' }
    }

    // 2. Upsert or create employee record in database (scoped to caller's company)
    const employeeNumber =
      data.employeeNumber || `EMP-${Date.now().toString().slice(-6)}`

    let employee = await prisma.employee.findFirst({
      where: {
        OR: [{ email: emailLower }, { authUserId }],
        primaryBranch: { companyId: ctx.companyId },
      },
    })

    if (employee) {
      employee = await prisma.employee.update({
        where: { id: employee.id },
        data: {
          authUserId,
          parentTenantId: ctx.tenantId,
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone,
          jobTitle: data.jobTitle || null,
          departmentId: data.departmentId ? BigInt(data.departmentId) : null,
          primaryBranchId: BigInt(data.primaryBranchId),
          status: 'ACTIVE',
          isPasswordChanged: false,
          joinedAt: employee.joinedAt || new Date(),
        },
      })
    } else {
      employee = await prisma.employee.create({
        data: {
          authUserId,
          parentTenantId: ctx.tenantId,
          employeeNumber,
          firstName: data.firstName,
          lastName: data.lastName,
          email: emailLower,
          phone: data.phone,
          jobTitle: data.jobTitle || null,
          departmentId: data.departmentId ? BigInt(data.departmentId) : null,
          primaryBranchId: BigInt(data.primaryBranchId),
          status: 'ACTIVE',
          isPasswordChanged: false,
          joinedAt: new Date(),
        },
      })
    }

    await syncEmployeeToTenantUsers({
      authUserId,
      parentTenantId: ctx.tenantId,
      externalEmployeeId: employee.id,
      email: emailLower,
      status: 'ACTIVE',
      roleIds: data.initialRoles?.map((r) => r.roleId),
    })

    // 3. Assign initial roles if specified
    if (data.initialRoles && data.initialRoles.length > 0) {
      for (const ir of data.initialRoles) {
        const existingAssignment = await prisma.employeeRoleAssignment.findFirst({
          where: {
            employeeId: employee.id,
            roleId: ir.roleId,
            status: 'ACTIVE',
          },
        })

        const assignment =
          existingAssignment ||
          (await prisma.employeeRoleAssignment.create({
            data: {
              employeeId: employee.id,
              roleId: ir.roleId,
              scopeType: ir.scopeType,
              status: 'ACTIVE',
              assignedById: ctx.employeeId,
            },
          }))

        if (ir.scopeType === 'BRANCH' && ir.targetBranchIds) {
          for (const bid of ir.targetBranchIds) {
            await prisma.assignmentScope.create({
              data: {
                assignmentId: assignment.id,
                scopeType: 'BRANCH',
                branchId: BigInt(bid),
              },
            })
          }
        } else if (ir.scopeType === 'WAREHOUSE' && ir.targetWarehouseIds) {
          for (const wid of ir.targetWarehouseIds) {
            await prisma.assignmentScope.create({
              data: {
                assignmentId: assignment.id,
                scopeType: 'WAREHOUSE',
                warehouseId: BigInt(wid),
              },
            })
          }
        }
      }
    }

    // 4. Log security event
    await logSecurityEvent({
      actorAuthId: ctx.authUserId,
      actorEmployeeId: ctx.employeeId,
      eventType: 'EMPLOYEE_CREATED',
      targetEntityType: 'EMPLOYEE',
      targetEntityId: employee.id.toString(),
      targetEmployeeId: employee.id,
      newValues: {
        employeeNumber: employee.employeeNumber,
        email: employee.email,
        name: `${employee.firstName} ${employee.lastName}`,
        status: employee.status,
        isPasswordChanged: false,
      },
      reason: 'Employee directly created with temporary password by administrator',
    })

    return {
      success: true,
      message: `Employee account created successfully for ${employee.email}`,
      employeeId: employee.id.toString(),
      authUserId,
      email: employee.email,
      phone: employee.phone,
      temporaryPassword: data.initialPassword,
    }
  })

function generateSecureTemporaryPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnpqrstuvwxyz'
  const numbers = '23456789'
  const symbols = '!@#$%&*+'
  const getRandom = (chars: string) => chars[crypto.randomInt(0, chars.length)]
  const chars = [
    getRandom(upper),
    getRandom(upper),
    getRandom(lower),
    getRandom(lower),
    getRandom(numbers),
    getRandom(numbers),
    getRandom(symbols),
    getRandom(symbols),
  ]
  const all = upper + lower + numbers + symbols
  while (chars.length < 12) {
    chars.push(getRandom(all))
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

/**
 * Server function: Create/Invite employee directly via Supabase Auth Admin createUser
 */
export const inviteEmployeeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => inviteEmployeeSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['employees.staff.invite', 'employees.staff.create'],
    })

    await assertEmployeeTenantBranchAndRoles({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      primaryBranchId: BigInt(data.primaryBranchId),
      initialRoles: data.initialRoles,
    })

    const adminClient = getSupabaseAdmin()
    const emailLower = data.email.toLowerCase()
    const initialPassword = data.initialPassword || generateSecureTemporaryPassword()

    const existingEmployeeByEmail = await prisma.employee.findFirst({
      where: { email: { equals: emailLower, mode: 'insensitive' } },
      include: { primaryBranch: { select: { companyId: true } } },
    })
    if (
      existingEmployeeByEmail &&
      existingEmployeeByEmail.primaryBranch?.companyId !== ctx.companyId
    ) {
      return {
        success: false,
        message: 'Email is already registered to another organization.',
      }
    }

    // 1. Create or ensure user in Supabase Auth via Admin API
    let authUserId: string | null = null

    try {
      const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
        email: emailLower,
        password: initialPassword,
        email_confirm: true,
        user_metadata: {
          first_name: data.firstName,
          last_name: data.lastName,
          phone: data.phone || undefined,
        },
      })

      if (authError) {
        if (
          authError.message?.toLowerCase().includes('already registered') ||
          authError.message?.toLowerCase().includes('already exists')
        ) {
          const { data: listData } = await adminClient.auth.admin.listUsers()
          const existingUser = listData.users.find(
            (u) => u.email?.toLowerCase() === emailLower
          )
          if (existingUser) {
            const linkedElsewhere = await prisma.employee.findFirst({
              where: {
                OR: [{ authUserId: existingUser.id }, { email: { equals: emailLower, mode: 'insensitive' } }],
              },
              include: { primaryBranch: { select: { companyId: true } } },
            })
            if (!linkedElsewhere || linkedElsewhere.primaryBranch?.companyId !== ctx.companyId) {
              return {
                success: false,
                message: 'Email is already registered to another account.',
              }
            }
            authUserId = existingUser.id
            await adminClient.auth.admin.updateUserById(existingUser.id, {
              password: initialPassword,
            })
          } else {
            return { success: false, message: authError.message }
          }
        } else {
          return { success: false, message: authError.message }
        }
      } else if (authData.user) {
        authUserId = authData.user.id
      }
    } catch (err: any) {
      console.error('[inviteEmployeeServerFn] Failed creating Supabase auth user:', err)
      return {
        success: false,
        message: err.message || 'Failed to create authentication credentials',
      }
    }

    if (!authUserId) {
      return { success: false, message: 'Could not obtain user ID from authentication provider' }
    }

    // 2. Upsert or create employee record in database (scoped to caller's company)
    const employeeNumber =
      data.employeeNumber || `EMP-${Date.now().toString().slice(-6)}`

    let employee = await prisma.employee.findFirst({
      where: {
        OR: [{ email: emailLower }, { authUserId }],
        primaryBranch: { companyId: ctx.companyId },
      },
    })

    if (employee) {
      employee = await prisma.employee.update({
        where: { id: employee.id },
        data: {
          authUserId,
          parentTenantId: ctx.tenantId,
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone,
          jobTitle: data.jobTitle || null,
          departmentId: data.departmentId ? BigInt(data.departmentId) : null,
          primaryBranchId: BigInt(data.primaryBranchId),
          status: 'ACTIVE',
          isPasswordChanged: false,
          joinedAt: employee.joinedAt || new Date(),
        },
      })
    } else {
      employee = await prisma.employee.create({
        data: {
          authUserId,
          parentTenantId: ctx.tenantId,
          employeeNumber,
          firstName: data.firstName,
          lastName: data.lastName,
          email: emailLower,
          phone: data.phone,
          jobTitle: data.jobTitle || null,
          departmentId: data.departmentId ? BigInt(data.departmentId) : null,
          primaryBranchId: BigInt(data.primaryBranchId),
          status: 'ACTIVE',
          isPasswordChanged: false,
          joinedAt: new Date(),
        },
      })
    }

    await syncEmployeeToTenantUsers({
      authUserId,
      parentTenantId: ctx.tenantId,
      externalEmployeeId: employee.id,
      email: emailLower,
      status: 'ACTIVE',
      roleIds: data.initialRoles?.map((r) => r.roleId),
    })

    // 3. Assign initial roles if specified
    if (data.initialRoles && data.initialRoles.length > 0) {
      for (const ir of data.initialRoles) {
        const existingAssignment = await prisma.employeeRoleAssignment.findFirst({
          where: {
            employeeId: employee.id,
            roleId: ir.roleId,
            status: 'ACTIVE',
          },
        })

        const assignment =
          existingAssignment ||
          (await prisma.employeeRoleAssignment.create({
            data: {
              employeeId: employee.id,
              roleId: ir.roleId,
              scopeType: ir.scopeType,
              status: 'ACTIVE',
              assignedById: ctx.employeeId,
            },
          }))

        if (ir.scopeType === 'BRANCH' && ir.targetBranchIds) {
          for (const bid of ir.targetBranchIds) {
            await prisma.assignmentScope.create({
              data: {
                assignmentId: assignment.id,
                scopeType: 'BRANCH',
                branchId: BigInt(bid),
              },
            })
          }
        } else if (ir.scopeType === 'WAREHOUSE' && ir.targetWarehouseIds) {
          for (const wid of ir.targetWarehouseIds) {
            await prisma.assignmentScope.create({
              data: {
                assignmentId: assignment.id,
                scopeType: 'WAREHOUSE',
                warehouseId: BigInt(wid),
              },
            })
          }
        }
      }
    }

    // 4. Log security event
    await logSecurityEvent({
      actorAuthId: ctx.authUserId,
      actorEmployeeId: ctx.employeeId,
      eventType: 'EMPLOYEE_CREATED',
      targetEntityType: 'EMPLOYEE',
      targetEntityId: employee.id.toString(),
      targetEmployeeId: employee.id,
      newValues: {
        employeeNumber: employee.employeeNumber,
        email: employee.email,
        name: `${employee.firstName} ${employee.lastName}`,
        status: employee.status,
        isPasswordChanged: false,
      },
      reason: 'Employee directly provisioned with temporary password via Supabase Auth Admin createUser',
    })

    return {
      success: true,
      message: `Employee account created successfully for ${employee.email}`,
      employeeId: employee.id.toString(),
      authUserId,
      email: employee.email,
      phone: employee.phone,
      temporaryPassword: initialPassword,
    }
  })

/**
 * Server function: Complete invitation acceptance & set initial password
 */
export const acceptInvitationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => acceptInvitationFormSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext()
    if (!data.token || data.token === 'active-token') {
      return {
        success: false,
        message: 'Invalid or expired invitation token.',
      }
    }

    const admin = getSupabaseAdmin()
    const { error } = await admin.auth.admin.updateUserById(ctx.authUserId, {
      password: data.password,
    })
    if (error) {
      return {
        success: false,
        message: error.message || 'Unable to set password for invitation.',
      }
    }

    await prisma.employee.update({
      where: { id: ctx.employeeId },
      data: {
        isPasswordChanged: true,
        status: 'ACTIVE',
        joinedAt: new Date(),
      },
    })

    await syncEmployeeToTenantUsers({
      authUserId: ctx.authUserId,
      parentTenantId: ctx.tenantId,
      externalEmployeeId: ctx.employeeId,
      email: ctx.email,
      status: 'ACTIVE',
    })

    return {
      success: true,
      message: 'Invitation accepted successfully. You can now sign in.',
    }
  })

/**
 * Server function: Deactivate employee and revoke all active assignments
 */
export const deactivateEmployeeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        employeeId: z.string().min(1),
        reason: z.string().min(1, 'Deactivation reason is mandatory'),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'employees.staff.deactivate',
    })
    const employeeId = BigInt(data.employeeId)

    if (employeeId === ctx.employeeId) {
      return { success: false, message: 'You cannot deactivate your own active account.' }
    }

    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        primaryBranch: { companyId: ctx.companyId },
      },
    })

    if (!employee) {
      return { success: false, message: 'Employee not found' }
    }

    // Check if employee currently manages any active branch
    const managedBranches = await prisma.branch.findMany({
      where: {
        managerEmployeeId: employeeId,
        isActive: true,
      },
      select: {
        id: true,
        branchCode: true,
        name: true,
      },
    })

    if (managedBranches.length > 0) {
      const branchListStr = managedBranches.map((b) => `${b.branchCode} (${b.name})`).join(', ')
      return {
        success: false,
        message: `Cannot deactivate ${employee.firstName} ${employee.lastName} because they currently manage active branch(es): ${branchListStr}. Please assign a replacement branch manager first.`,
      }
    }

    // 1. Update employee status
    await prisma.employee.update({
      where: { id: employeeId },
      data: {
        status: 'DEACTIVATED',
      },
    })

    await syncEmployeeToTenantUsers({
      authUserId: employee.authUserId,
      parentTenantId: ctx.tenantId,
      externalEmployeeId: employee.id,
      email: employee.email,
      status: 'DEACTIVATED',
    })

    // 2. Revoke active role assignments
    await prisma.employeeRoleAssignment.updateMany({
      where: {
        employeeId,
        status: 'ACTIVE',
      },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
        revocationReason: `Employee deactivated: ${data.reason}`,
      },
    })

    // 3. Revoke active overrides
    await prisma.userPermissionOverride.updateMany({
      where: {
        employeeId,
        status: 'ACTIVE',
      },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
        revocationReason: `Employee deactivated: ${data.reason}`,
      },
    })

    // 4. Log security event
    await logSecurityEvent({
      actorAuthId: ctx.authUserId,
      actorEmployeeId: ctx.employeeId,
      eventType: 'EMPLOYEE_DEACTIVATED',
      targetEntityType: 'EMPLOYEE',
      targetEntityId: data.employeeId,
      targetEmployeeId: employeeId,
      reason: data.reason,
    })

    return {
      success: true,
      message: `Employee ${employee.firstName} ${employee.lastName} has been deactivated.`,
    }
  })

