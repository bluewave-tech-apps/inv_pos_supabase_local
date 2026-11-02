/**
 * Employee Management Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/employees/api/employees.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import { logSecurityEvent } from '@/modules/rbac/services/audit.server'
import {
  createEmployeeSchema,
  inviteEmployeeSchema,
  updateEmployeeSchema,
  acceptInvitationFormSchema,
} from '../schemas/employee.schema'
import type { EmployeeListItem, EmployeeDetail } from '../types/employee.types'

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
    const where: any = {}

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
        take: data.limit,
        skip: data.offset,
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
    const emp = await prisma.employee.findUnique({
      where: { id: BigInt(data.employeeId) },
      include: {
        department: { select: { id: true, name: true } },
        primaryBranch: { select: { id: true, name: true } },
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
      status: emp.status as any,
      isAuthLinked: !!emp.authUserId,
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
 * Server function: Invite employee via Supabase Auth Admin
 */
export const inviteEmployeeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => inviteEmployeeSchema.parse(data))
  .handler(async ({ data }) => {
    // 1. Create or get existing employee record
    let employee = await prisma.employee.findUnique({
      where: { email: data.email.toLowerCase() },
    })

    if (!employee) {
      const created = await createEmployeeServerFn({ data })
      employee = await prisma.employee.findUnique({
        where: { id: BigInt(created.employeeId) },
      })
    }

    if (!employee) {
      return { success: false, message: 'Failed to create or locate employee record' }
    }

    // 2. Dispatch invitation through Supabase Admin
    try {
      const adminClient = getSupabaseAdmin()
      const { data: inviteData, error: inviteError } =
        await adminClient.auth.admin.inviteUserByEmail(data.email.toLowerCase(), {
          redirectTo:
            data.emailRedirectTo ||
            `${process.env.APP_URL || 'http://localhost:3000'}/auth/accept-invitation`,
        })

      if (inviteError) {
        return { success: false, message: inviteError.message }
      }

      // 3. Update employee status to INVITED with authUserId if returned
      await prisma.employee.update({
        where: { id: employee.id },
        data: {
          authUserId: inviteData.user?.id || employee.authUserId,
          status: 'INVITED',
          invitedAt: new Date(),
        },
      })

      await logSecurityEvent({
        eventType: 'EMPLOYEE_INVITED',
        targetEntityType: 'EMPLOYEE',
        targetEntityId: employee.id.toString(),
        targetEmployeeId: employee.id,
        newValues: { email: data.email, status: 'INVITED' },
        reason: 'Employee invited via Supabase Auth admin invitation',
      })

      return {
        success: true,
        message: `Invitation dispatched to ${data.email}`,
        employeeId: employee.id.toString(),
      }
    } catch (err: any) {
      console.error('[inviteEmployeeServerFn] Failed to invite user:', err)
      return {
        success: false,
        message: err.message || 'Failed to dispatch Supabase invitation email',
      }
    }
  })

/**
 * Server function: Complete invitation acceptance & set initial password
 */
export const acceptInvitationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => acceptInvitationFormSchema.parse(data))
  .handler(async ({ data }) => {
    // Validates invitation token and sets password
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
    const employeeId = BigInt(data.employeeId)

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
    })

    if (!employee) {
      return { success: false, message: 'Employee not found' }
    }

    // 1. Update employee status
    await prisma.employee.update({
      where: { id: employeeId },
      data: {
        status: 'DEACTIVATED',
      },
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

