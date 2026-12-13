/**
 * Security Audit Logging Service (Server-side ONLY)
 *
 * Implements append-only recording of security events and access modifications.
 * Guarantees immutability: NO update or delete operations are exposed or executed.
 *
 * @module modules/rbac/services/audit.server
 */

import { getDefaultPrismaClient, prisma } from '@/lib/db/prisma'
import { getActiveTenantRequestStore } from '@/lib/db/tenant-request-store.server'
import type { SecurityAuditLogEntity } from '../types/rbac.types'

// ---------------------------------------------------------------------------
// Event Payload Types
// ---------------------------------------------------------------------------

export type SecurityEventType =
  | 'ROLE_CREATED'
  | 'ROLE_UPDATED'
  | 'ROLE_DEACTIVATED'
  | 'ROLE_DUPLICATED'
  | 'ROLE_PERMISSIONS_UPDATED'
  | 'ROLE_ASSIGNED'
  | 'ROLE_ASSIGNMENT_REVOKED'
  | 'OVERRIDE_GRANTED'
  | 'OVERRIDE_DENIED'
  | 'OVERRIDE_REVOKED'
  | 'EMPLOYEE_CREATED'
  | 'EMPLOYEE_INVITED'
  | 'EMPLOYEE_INVITATION_ACCEPTED'
  | 'EMPLOYEE_STATUS_CHANGED'
  | 'EMPLOYEE_DEACTIVATED'
  | 'POLICY_CREATED'
  | 'POLICY_UPDATED'
  | 'POLICY_DEACTIVATED'
  | 'DOCUMENT_APPROVED'
  | 'DOCUMENT_REJECTED'
  | 'DOCUMENT_CANCELLED'
  | 'AUTH_LOGIN_SUCCESS'
  | 'AUTH_LOGIN_FAILED'
  | 'AUTH_LOGOUT'
  | 'AUTH_SESSION_REJECTED'
  | 'AUTH_REGISTRATION_QUARANTINED'
  | 'AUTH_PASSWORD_RESET_REQUESTED'
  | 'AUTH_PASSWORD_RESET_COMPLETED'
  | 'PASSWORD_INITIAL_CHANGE_COMPLETED'
  | 'BRANCH_MANAGER_ASSIGNED'
  | 'BRANCH_MANAGER_REASSIGNED'
  | 'WAREHOUSE_CREATED'
  | 'WAREHOUSE_UPDATED'
  | 'WAREHOUSE_STATUS_UPDATED'
  | 'WAREHOUSE_SOFT_DELETED'
  | 'COMPANY_PROFILE_CREATED'
  | 'COMPANY_PROFILE_UPDATED'
  | 'UNIT_OF_MEASURE_UPDATED'
  | 'RATE_LIMIT_EXCEEDED'

export interface RecordSecurityEventInput {
  actorAuthId?: string | null
  actorEmployeeId?: bigint | string | null
  eventType: SecurityEventType | string
  targetEntityType:
    | 'ROLE'
    | 'ASSIGNMENT'
    | 'OVERRIDE'
    | 'EMPLOYEE'
    | 'POLICY'
    | 'DOCUMENT'
    | 'AUTH'
    | 'BRANCH'
    | 'WAREHOUSE'
    | 'COMPANY'
    | 'UNIT_OF_MEASURE'
    | 'NOTIFICATION'
    | 'DASHBOARD_EXPORT'
    | 'DASHBOARD'
    | 'RATE_LIMIT'
  targetEntityId: string
  targetEmployeeId?: bigint | string | null
  oldValues?: Record<string, any> | null
  newValues?: Record<string, any> | null
  reason?: string | null
  ipAddress?: string | null
  userAgent?: string | null
}

export interface GetAuditLogsFilter {
  actorEmployeeId?: string
  targetEmployeeId?: string
  eventType?: string
  targetEntityType?: string
  fromDate?: Date | string
  toDate?: Date | string
  limit?: number
  offset?: number
}

// ---------------------------------------------------------------------------
// Service Functions
// ---------------------------------------------------------------------------

/**
 * Record an immutable security event in `security_audit_logs`.
 * This function only performs INSERT — no modifications or deletions are allowed.
 */
export async function logSecurityEvent(
  input: RecordSecurityEventInput
): Promise<{ id: string; success: boolean }> {
  try {
    const actorEmployeeId =
      input.actorEmployeeId !== undefined && input.actorEmployeeId !== null
        ? BigInt(String(input.actorEmployeeId))
        : null

    const targetEmployeeId =
      input.targetEmployeeId !== undefined && input.targetEmployeeId !== null
        ? BigInt(String(input.targetEmployeeId))
        : null

    const store = getActiveTenantRequestStore()
    const auditClient =
      store?.authUserId && !store.schemaName && input.targetEntityType === 'AUTH'
        ? getDefaultPrismaClient()
        : prisma

    const record = await auditClient.securityAuditLog.create({
      data: {
        actorAuthId: input.actorAuthId || null,
        actorEmployeeId,
        eventType: input.eventType,
        targetEntityType: input.targetEntityType,
        targetEntityId: String(input.targetEntityId),
        targetEmployeeId,
        oldValues: input.oldValues ? (input.oldValues as any) : undefined,
        newValues: input.newValues ? (input.newValues as any) : undefined,
        reason: input.reason || null,
        ipAddress: input.ipAddress || null,
        userAgent: input.userAgent || null,
      },
      select: {
        id: true,
      },
    })

    return {
      id: record.id.toString(),
      success: true,
    }
  } catch (error) {
    // Audit logging should not crash the primary operational transaction,
    // but must be logged to stderr
    console.error('[SecurityAuditLog] Failed to record security event:', error)
    return {
      id: '',
      success: false,
    }
  }
}

/**
 * Retrieve security audit logs with pagination and filters.
 */
export async function getSecurityAuditLogs(filter: GetAuditLogsFilter = {}): Promise<{
  logs: SecurityAuditLogEntity[]
  total: number
}> {
  const where: any = {}

  if (filter.actorEmployeeId) {
    where.actorEmployeeId = BigInt(filter.actorEmployeeId)
  }
  if (filter.targetEmployeeId) {
    where.targetEmployeeId = BigInt(filter.targetEmployeeId)
  }
  if (filter.eventType) {
    where.eventType = filter.eventType
  }
  if (filter.targetEntityType) {
    where.targetEntityType = filter.targetEntityType
  }
  if (filter.fromDate || filter.toDate) {
    where.createdAt = {}
    if (filter.fromDate) {
      where.createdAt.gte = new Date(filter.fromDate)
    }
    if (filter.toDate) {
      where.createdAt.lte = new Date(filter.toDate)
    }
  }

  const [total, rows] = await Promise.all([
    prisma.securityAuditLog.count({ where }),
    prisma.securityAuditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: filter.limit ?? 50,
      skip: filter.offset ?? 0,
      include: {
        actorEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        targetEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    }),
  ])

  const logs: SecurityAuditLogEntity[] = rows.map((r) => ({
    id: r.id.toString(),
    actorAuthId: r.actorAuthId,
    actorEmployeeId: r.actorEmployeeId ? r.actorEmployeeId.toString() : null,
    actorName: r.actorEmployee
      ? `${r.actorEmployee.firstName} ${r.actorEmployee.lastName}`
      : null,
    eventType: r.eventType,
    targetEntityType: r.targetEntityType,
    targetEntityId: r.targetEntityId,
    targetEmployeeId: r.targetEmployeeId ? r.targetEmployeeId.toString() : null,
    targetEmployeeName: r.targetEmployee
      ? `${r.targetEmployee.firstName} ${r.targetEmployee.lastName}`
      : null,
    oldValues: (r.oldValues as Record<string, unknown>) || null,
    newValues: (r.newValues as Record<string, unknown>) || null,
    reason: r.reason,
    ipAddress: r.ipAddress,
    userAgent: r.userAgent,
    createdAt: r.createdAt.toISOString(),
  }))

  return { logs, total }
}
