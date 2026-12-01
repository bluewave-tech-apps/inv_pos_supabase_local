/**
 * Security Administration Dashboard Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/api/dashboard.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { getSecurityAuditLogs } from '../services/audit.server'
import type { SecurityAuditLogEntity } from '../types/rbac.types'

export interface SecurityDashboardMetrics {
  totalEmployees: number
  activeEmployees: number
  linkedAuthEmployees: number
  totalRoles: number
  businessRoles: number
  systemRoles: number
  totalPermissions: number
  activeAssignments: number
  companyScopedAssignments: number
  branchScopedAssignments: number
  warehouseScopedAssignments: number
  activeOverrides: number
  grantOverrides: number
  denyOverrides: number
  activeApprovalPolicies: number
  auditEventsLast24Hours: number
  totalAuditEvents: number
  recentLogs: SecurityAuditLogEntity[]
}

/**
 * Server function: Get high-level security metrics and KPIs
 */
export const getSecurityDashboardMetricsServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<SecurityDashboardMetrics> => {
    await requireAuthenticatedContext({
      requiredPermission: ['security.dashboard', 'security.overview.view'],
    })
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)

    const [
      totalEmployees,
      activeEmployees,
      linkedAuthEmployees,
      totalRoles,
      businessRoles,
      systemRoles,
      totalPermissions,
      activeAssignments,
      companyScopedAssignments,
      branchScopedAssignments,
      warehouseScopedAssignments,
      activeOverrides,
      grantOverrides,
      denyOverrides,
      activeApprovalPolicies,
      auditEventsLast24Hours,
      totalAuditEvents,
      recentLogsData,
    ] = await Promise.all([
      prisma.employee.count(),
      prisma.employee.count({ where: { status: 'ACTIVE' } }),
      prisma.employee.count({ where: { authUserId: { not: null } } }),
      prisma.role.count({ where: { isActive: true } }),
      prisma.role.count({ where: { isActive: true, roleType: 'BUSINESS' } }),
      prisma.role.count({ where: { isActive: true, roleType: 'SYSTEM' } }),
      prisma.permission.count({ where: { isActive: true } }),
      prisma.employeeRoleAssignment.count({ where: { status: 'ACTIVE' } }),
      prisma.employeeRoleAssignment.count({ where: { status: 'ACTIVE', scopeType: 'COMPANY' } }),
      prisma.employeeRoleAssignment.count({ where: { status: 'ACTIVE', scopeType: 'BRANCH' } }),
      prisma.employeeRoleAssignment.count({ where: { status: 'ACTIVE', scopeType: 'WAREHOUSE' } }),
      prisma.userPermissionOverride.count({ where: { status: 'ACTIVE' } }),
      prisma.userPermissionOverride.count({ where: { status: 'ACTIVE', effect: 'GRANT' } }),
      prisma.userPermissionOverride.count({ where: { status: 'ACTIVE', effect: 'DENY' } }),
      prisma.approvalPolicy.count({ where: { isActive: true } }),
      prisma.securityAuditLog.count({ where: { createdAt: { gte: twentyFourHoursAgo } } }),
      prisma.securityAuditLog.count(),
      getSecurityAuditLogs({ limit: 10 }),
    ])

    return {
      totalEmployees,
      activeEmployees,
      linkedAuthEmployees,
      totalRoles,
      businessRoles,
      systemRoles,
      totalPermissions,
      activeAssignments,
      companyScopedAssignments,
      branchScopedAssignments,
      warehouseScopedAssignments,
      activeOverrides,
      grantOverrides,
      denyOverrides,
      activeApprovalPolicies,
      auditEventsLast24Hours,
      totalAuditEvents,
      recentLogs: recentLogsData.logs,
    }
  })

/**
 * Server function: Get security audit logs with filtering and pagination
 */
export const getSecurityAuditLogsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        actorEmployeeId: z.string().optional(),
        targetEmployeeId: z.string().optional(),
        eventType: z.string().optional(),
        targetEntityType: z.string().optional(),
        fromDate: z.string().optional(),
        toDate: z.string().optional(),
        limit: z.number().optional().default(50),
        offset: z.number().optional().default(0),
      })
      .parse(data || {})
  )
  .handler(async ({ data }): Promise<{ logs: SecurityAuditLogEntity[]; total: number }> => {
    await requireAuthenticatedContext({
      requiredPermission: ['security.audit_logs.view', 'security.audit_logs'],
    })
    return getSecurityAuditLogs({
      actorEmployeeId: data.actorEmployeeId,
      targetEmployeeId: data.targetEmployeeId,
      eventType: data.eventType,
      targetEntityType: data.targetEntityType,
      fromDate: data.fromDate,
      toDate: data.toDate,
      limit: data.limit,
      offset: data.offset,
    })
  })

