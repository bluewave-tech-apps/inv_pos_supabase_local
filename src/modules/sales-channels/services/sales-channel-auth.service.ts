/**
 * Sales Channel Fail-Closed RBAC + ABAC Authorization Service (T017)
 * Feature: 015-sales-channels-management
 */

import { prisma } from '@/lib/db/prisma'
import { evaluateEffectivePermission } from '@/modules/rbac/schemas/override.schema'
import { salesChannelAuditService } from './sales-channel-audit.service'

export type SalesChannelAuthErrorCode =
  | 'UNAUTHORIZED'
  | 'EMPLOYEE_INACTIVE'
  | 'COMPANY_MISMATCH'
  | 'RBAC_DENIED'
  | 'SCOPE_DENIED'
  | 'SELF_APPROVAL_FORBIDDEN'
  | 'APPROVAL_REQUIRED'

export class SalesChannelAuthError extends Error {
  constructor(
    message: string,
    public readonly code: SalesChannelAuthErrorCode = 'RBAC_DENIED'
  ) {
    super(message)
    this.name = 'SalesChannelAuthError'
  }
}

export interface SalesChannelAuthContext {
  companyId: string | bigint
  employeeId?: string | bigint | null
  authUserId?: string | null
  requiredPermission: string
  salesChannelId?: string | null
  branchId?: string | bigint | null
  warehouseId?: string | bigint | null
  ipAddress?: string | null
  userAgent?: string | null
}

export interface SalesChannelAccessEvaluation {
  allowed: boolean
  code?: SalesChannelAuthErrorCode
  reason: string
  isCompanyWide: boolean
  allowedBranchIds: bigint[]
  allowedWarehouseIds: bigint[]
}

export interface AuthorizedEmployeeScope {
  isCompanyWide: boolean
  allowedBranchIds: bigint[]
  allowedWarehouseIds: bigint[]
}

export class SalesChannelAuthService {
  /**
   * Evaluates employee status, company membership, active date-windowed role assignments,
   * branch/warehouse scopes, and strict DENY-precedence overrides.
   */
  async evaluate(
    context: SalesChannelAuthContext
  ): Promise<SalesChannelAccessEvaluation> {
    const cid = BigInt(String(context.companyId))

    if (
      context.employeeId === undefined ||
      context.employeeId === null ||
      String(context.employeeId).trim() === ''
    ) {
      return {
        allowed: false,
        code: 'UNAUTHORIZED',
        reason: 'Authentication required: active employee context is missing.',
        isCompanyWide: false,
        allowedBranchIds: [],
        allowedWarehouseIds: [],
      }
    }

    const empId = BigInt(String(context.employeeId))
    const employee = await prisma.employee.findUnique({
      where: { id: empId },
      select: {
        id: true,
        status: true,
        primaryBranch: { select: { companyId: true } },
      },
    })

    if (!employee || employee.status !== 'ACTIVE') {
      return {
        allowed: false,
        code: 'EMPLOYEE_INACTIVE',
        reason: 'Employee is missing or not in ACTIVE status.',
        isCompanyWide: false,
        allowedBranchIds: [],
        allowedWarehouseIds: [],
      }
    }

    if (employee.primaryBranch.companyId !== cid) {
      return {
        allowed: false,
        code: 'COMPANY_MISMATCH',
        reason: 'Employee does not belong to the active company scope.',
        isCompanyWide: false,
        allowedBranchIds: [],
        allowedWarehouseIds: [],
      }
    }

    const now = new Date()
    const [assignments, overrides] = await Promise.all([
      prisma.employeeRoleAssignment.findMany({
        where: {
          employeeId: empId,
          status: 'ACTIVE',
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
          role: { isActive: true },
        },
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
          scopes: true,
        },
      }),
      prisma.userPermissionOverride.findMany({
        where: {
          employeeId: empId,
          status: 'ACTIVE',
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        },
        include: { permission: true },
      }),
    ])

    const requestedBranchId =
      context.branchId !== undefined && context.branchId !== null
        ? BigInt(String(context.branchId))
        : null
    const requestedWarehouseId =
      context.warehouseId !== undefined && context.warehouseId !== null
        ? BigInt(String(context.warehouseId))
        : null

    let isCompanyWide = false
    const allowedBranchIdsSet = new Set<bigint>()
    const allowedWarehouseIdsSet = new Set<bigint>()
    const matchingRolePermissions: string[] = []

    const isSuperAdmin = assignments.some(
      (a) =>
        a.role.key === 'super_admin' ||
        a.role.rolePermissions.some(
          (rp) =>
            rp.permission.key === '*' ||
            rp.permission.key === 'system.super_admin'
        )
    )

    if (isSuperAdmin) {
      isCompanyWide = true
    }

    for (const a of assignments) {
      if (a.scopeType === 'COMPANY') {
        isCompanyWide = true
        for (const rp of a.role.rolePermissions) {
          if (rp.permission.isActive) {
            matchingRolePermissions.push(rp.permission.key)
          }
        }
        continue
      }

      if (a.scopeType === 'BRANCH') {
        for (const s of a.scopes) {
          if (s.branchId) allowedBranchIdsSet.add(s.branchId)
        }
        const scopeMatches = requestedBranchId
          ? a.scopes.some((s) => s.branchId === requestedBranchId)
          : !requestedWarehouseId
        if (scopeMatches) {
          for (const rp of a.role.rolePermissions) {
            if (rp.permission.isActive) {
              matchingRolePermissions.push(rp.permission.key)
            }
          }
        }
        continue
      }

      if (a.scopeType === 'WAREHOUSE') {
        for (const s of a.scopes) {
          if (s.warehouseId) allowedWarehouseIdsSet.add(s.warehouseId)
        }
        const scopeMatches = requestedWarehouseId
          ? a.scopes.some((s) => s.warehouseId === requestedWarehouseId)
          : !requestedBranchId
        if (scopeMatches) {
          for (const rp of a.role.rolePermissions) {
            if (rp.permission.isActive) {
              matchingRolePermissions.push(rp.permission.key)
            }
          }
        }
      }
    }

    // Track GRANT overrides expanding allowed branch/warehouse scopes
    for (const o of overrides) {
      if (o.effect === 'GRANT' && o.permission.key === context.requiredPermission) {
        if (!o.scopeType || o.scopeType === 'COMPANY') isCompanyWide = true
        else if (o.scopeType === 'BRANCH' && o.branchId) {
          allowedBranchIdsSet.add(o.branchId)
        } else if (o.scopeType === 'WAREHOUSE' && o.warehouseId) {
          allowedWarehouseIdsSet.add(o.warehouseId)
        }
      }
    }

    const overrideEntities = overrides.map((o) => ({
      permissionKey: o.permission.key,
      effect: o.effect as 'GRANT' | 'DENY',
      status: o.status as 'ACTIVE' | 'REVOKED',
      scopeType: (o.scopeType as 'COMPANY' | 'BRANCH' | 'WAREHOUSE' | null) ?? null,
      branchId: o.branchId ? o.branchId.toString() : null,
      warehouseId: o.warehouseId ? o.warehouseId.toString() : null,
      effectiveFrom: o.effectiveFrom,
      effectiveTo: o.effectiveTo,
    }))

    const evaluation = evaluateEffectivePermission({
      targetPermission: context.requiredPermission,
      roleGrantedPermissions: matchingRolePermissions,
      overrides: overrideEntities,
      isSuperAdmin,
      context: {
        branchId: requestedBranchId ? requestedBranchId.toString() : null,
        warehouseId: requestedWarehouseId ? requestedWarehouseId.toString() : null,
        now,
      },
    })

    if (!evaluation.allowed) {
      return {
        allowed: false,
        code:
          requestedBranchId || requestedWarehouseId ? 'SCOPE_DENIED' : 'RBAC_DENIED',
        reason: evaluation.decisionTrace,
        isCompanyWide,
        allowedBranchIds: Array.from(allowedBranchIdsSet),
        allowedWarehouseIds: Array.from(allowedWarehouseIdsSet),
      }
    }

    return {
      allowed: true,
      reason: evaluation.decisionTrace,
      isCompanyWide,
      allowedBranchIds: Array.from(allowedBranchIdsSet),
      allowedWarehouseIds: Array.from(allowedWarehouseIdsSet),
    }
  }

  /**
   * Fails closed by throwing `SalesChannelAuthError` and recording dual denial logs
   * in `sales_channel_audit_logs` and `SecurityAuditLog`.
   */
  async assertAccess(
    context: SalesChannelAuthContext
  ): Promise<AuthorizedEmployeeScope> {
    const result = await this.evaluate(context)
    if (!result.allowed) {
      const code = result.code ?? 'RBAC_DENIED'
      const validActorId =
        code === 'EMPLOYEE_INACTIVE' || code === 'UNAUTHORIZED'
          ? null
          : context.employeeId ?? null

      await salesChannelAuditService.recordOutsideTxBestEffort({
        companyId: context.companyId,
        salesChannelId: context.salesChannelId ?? null,
        branchId: context.branchId ?? null,
        warehouseId: context.warehouseId ?? null,
        actorEmployeeId: validActorId,
        actorAuthId: context.authUserId ?? null,
        entityType: 'SALES_CHANNEL_RBAC',
        entityId: context.salesChannelId ?? context.requiredPermission,
        action: 'ACCESS_DENIED',
        newValues: {
          requiredPermission: context.requiredPermission,
          code,
          reason: result.reason,
          attemptedEmployeeId: context.employeeId
            ? String(context.employeeId)
            : null,
        },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        securityEventType: 'SALES_CHANNEL_ACCESS_DENIED',
        securityReason: result.reason,
      })

      throw new SalesChannelAuthError(result.reason, code)
    }

    return {
      isCompanyWide: result.isCompanyWide,
      allowedBranchIds: result.allowedBranchIds,
      allowedWarehouseIds: result.allowedWarehouseIds,
    }
  }

  /**
   * Enforces strict Separation of Duties (`allow_self_approval = FALSE`).
   */
  assertSeparationOfDuties(
    requesterEmployeeId: string | bigint,
    approverEmployeeId: string | bigint,
    contextLabel = 'sales channel approval'
  ): void {
    if (String(requesterEmployeeId) === String(approverEmployeeId)) {
      throw new SalesChannelAuthError(
        `Separation of duties violation: requester cannot self-approve ${contextLabel}.`,
        'SELF_APPROVAL_FORBIDDEN'
      )
    }
  }

  /**
   * Returns branch/warehouse scope summary for filtering cross-channel reports and logs.
   */
  async getAuthorizedScope(
    companyId: string | bigint,
    employeeId: string | bigint
  ): Promise<AuthorizedEmployeeScope> {
    const evalResult = await this.evaluate({
      companyId,
      employeeId,
      requiredPermission: 'sales_channels.view',
    })
    return {
      isCompanyWide: evalResult.isCompanyWide,
      allowedBranchIds: evalResult.allowedBranchIds,
      allowedWarehouseIds: evalResult.allowedWarehouseIds,
    }
  }
}

export const salesChannelAuthService = new SalesChannelAuthService()

