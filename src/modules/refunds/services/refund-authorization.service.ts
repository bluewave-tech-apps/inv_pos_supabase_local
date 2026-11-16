/**
 * Server-side authorization, scope enforcement, and Segregation of Duties (SoD)
 * for Refund Management operations.
 */

import { prisma } from '@/lib/db/prisma'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'

export class RefundForbiddenError extends Error {
  readonly code = 'REFUND_FORBIDDEN'
  readonly status = 403
  readonly permission?: string

  constructor(message: string, permission?: string) {
    super(message)
    this.name = 'RefundForbiddenError'
    this.permission = permission
  }
}

export class RefundSelfApprovalError extends Error {
  readonly code = 'SELF_APPROVAL_FORBIDDEN'
  readonly status = 403

  constructor(message = 'Requester cannot approve their own refund request (Segregation of Duties)') {
    super(message)
    this.name = 'RefundSelfApprovalError'
  }
}

/**
 * Maps spec shorthand permission keys onto the canonical module.resource.action catalog keys.
 */
export const REFUND_PERMISSION_ALIASES: Record<string, string> = {
  'refunds.view': 'refunds.request.view',
  'refunds.view_all': 'refunds.request.view_all',
  'refunds.view_branch': 'refunds.request.view_branch',
  'refunds.view_own': 'refunds.request.view_own',
  'refunds.view_details': 'refunds.request.view_details',
  'refunds.view_history': 'refunds.request.view_history',
  'refunds.view_audit': 'refunds.request.view_audit',
  'refunds.create': 'refunds.request.create',
  'refunds.create_pos': 'refunds.request.create_pos',
  'refunds.create_management': 'refunds.request.create_management',
  'refunds.edit_draft': 'refunds.request.edit_draft',
  'refunds.submit': 'refunds.request.submit',
  'refunds.cancel': 'refunds.request.cancel',
  'refunds.approve': 'refunds.approval.approve',
  'refunds.reject': 'refunds.approval.reject',
  'refunds.approve_high_value': 'refunds.approval.approve_high_value',
  'refunds.override_policy': 'refunds.approval.override_policy',
  'refunds.approve_without_receipt': 'refunds.approval.approve_without_receipt',
  'refunds.approve_without_return': 'refunds.approval.approve_without_return',
  'refunds.receive_items': 'refunds.inspection.receive_items',
  'refunds.inspect_items': 'refunds.inspection.inspect_items',
  'refunds.record_disposition': 'refunds.inspection.record_disposition',
  'refunds.process_inventory': 'refunds.inventory.process',
  'refunds.process_damaged_inventory': 'refunds.inventory.process_damaged',
  'refunds.process_supplier_return': 'refunds.inventory.process_supplier_return',
  'refunds.process_payment': 'refunds.payment.process',
  'refunds.process_cash_refund': 'refunds.payment.process_cash',
  'refunds.process_card_refund': 'refunds.payment.process_card',
  'refunds.process_wallet_refund': 'refunds.payment.process_wallet',
  'refunds.process_store_credit': 'refunds.payment.process_store_credit',
  'refunds.retry_payment': 'refunds.payment.retry',
  'refunds.reconcile_payment': 'refunds.payment.reconcile',
  'refunds.refund_without_invoice': 'refunds.exception.without_invoice',
  'refunds.refund_without_return': 'refunds.exception.without_return',
  'refunds.override_return_period': 'refunds.exception.override_return_period',
  'refunds.override_refund_limit': 'refunds.exception.override_limit',
  'refunds.perform_reversal': 'refunds.exception.perform_reversal',
  'refunds.view_reports': 'refunds.reports.view',
  'refunds.export_reports': 'refunds.reports.export',
  'refunds.manage_reasons': 'refunds.config.manage_reasons',
  'refunds.manage_policies': 'refunds.config.manage_policies',
  'refunds.manage_approval_rules': 'refunds.config.manage_approval_rules',
  'refunds.manage_settings': 'refunds.config.manage_settings',
}

export function normalizeRefundPermissionKey(key: string): string {
  return REFUND_PERMISSION_ALIASES[key] ?? key
}

export interface RefundActorContext {
  companyId: bigint
  employeeId: bigint
  authUserId?: string | null
  branchId?: bigint | null
  warehouseId?: bigint | null
  terminalId?: string | null
  roleKeys?: string[]
  grantedPermissions?: string[]
}

export interface ResolvedRefundScope {
  companyId: bigint
  employeeId: bigint
  viewLevel: 'ALL' | 'BRANCH' | 'OWN'
  allowedBranchIds: bigint[]
  allowedWarehouseIds: bigint[]
  maxRefundAmountLimit: number | null
  permissions: Set<string>
}

export class RefundAuthorizationService {
  /**
   * Enforces a specific RBAC permission (supporting user overrides & branch/warehouse scopes).
   */
  async assertPermission(
    actor: RefundActorContext,
    permissionKey: string,
    scope?: { branchId?: bigint | null; warehouseId?: bigint | null },
  ): Promise<void> {
    const canonical = normalizeRefundPermissionKey(permissionKey)
    const branchId = scope?.branchId ?? actor.branchId ?? undefined
    const warehouseId = scope?.warehouseId ?? actor.warehouseId ?? undefined

    const result = await authorizeOperation({
      requiredPermission: canonical,
      branchId: branchId !== null && branchId !== undefined ? branchId.toString() : undefined,
      warehouseId:
        warehouseId !== null && warehouseId !== undefined
          ? warehouseId.toString()
          : undefined,
      employeeId: actor.employeeId.toString(),
      authUserId: actor.authUserId ?? undefined,
      throwOnDenied: false,
    })

    if (!result.allowed) {
      throw new RefundForbiddenError(
        result.reason ?? `Forbidden: missing permission ${canonical}`,
        canonical,
      )
    }
  }

  /**
   * Returns boolean instead of throwing for multi-permission checks.
   */
  async hasPermission(
    actor: RefundActorContext,
    permissionKey: string,
    scope?: { branchId?: bigint | null; warehouseId?: bigint | null },
  ): Promise<boolean> {
    const canonical = normalizeRefundPermissionKey(permissionKey)
    const branchId = scope?.branchId ?? actor.branchId ?? null
    const warehouseId = scope?.warehouseId ?? actor.warehouseId ?? null
    const result = await authorizeOperation({
      requiredPermission: canonical,
      branchId: branchId !== null ? branchId.toString() : undefined,
      warehouseId: warehouseId !== null ? warehouseId.toString() : undefined,
      employeeId: actor.employeeId.toString(),
      authUserId: actor.authUserId ?? undefined,
      throwOnDenied: false,
    })
    return result.allowed
  }

  /**
   * Resolves effective view scope and assigned branches/warehouses for scoped queries & reports.
   */
  async resolveScope(actor: RefundActorContext): Promise<ResolvedRefundScope> {
    const [canViewAll, canViewBranch] = await Promise.all([
      this.hasPermission(actor, 'refunds.request.view_all'),
      this.hasPermission(actor, 'refunds.request.view_branch'),
    ])

    const [employee, branchAssignments] = await Promise.all([
      prisma.employee.findFirst({
        where: { id: actor.employeeId, primaryBranch: { companyId: actor.companyId } },
        select: { id: true, primaryBranchId: true },
      }),
      prisma.employeeRoleAssignment.findMany({
        where: {
          employeeId: actor.employeeId,
          status: 'ACTIVE',
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }],
        },
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: { select: { key: true } } },
              },
            },
          },
          scopes: { select: { branchId: true, warehouseId: true } },
        },
      }),
    ])

    const branchSet = new Set<bigint>()
    const warehouseSet = new Set<bigint>()
    const permSet = new Set<string>()
    const roleKeys: string[] = []

    if (employee?.primaryBranchId) {
      branchSet.add(employee.primaryBranchId)
    }
    if (actor.branchId) {
      branchSet.add(actor.branchId)
    }

    for (const assignment of branchAssignments) {
      roleKeys.push(assignment.role.key)
      for (const rp of assignment.role.rolePermissions) {
        permSet.add(rp.permission.key)
      }
      for (const sc of assignment.scopes) {
        if (sc.branchId) branchSet.add(sc.branchId)
        if (sc.warehouseId) warehouseSet.add(sc.warehouseId)
      }
    }

    // Apply user overrides
    const overrides = await prisma.userPermissionOverride.findMany({
      where: {
        employeeId: actor.employeeId,
        status: 'ACTIVE',
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }],
      },
      include: { permission: { select: { key: true } } },
    })

    for (const ov of overrides) {
      if (ov.effect === 'GRANT') {
        permSet.add(ov.permission.key)
      } else if (ov.effect === 'DENY') {
        permSet.delete(ov.permission.key)
      }
    }

    const viewLevel: 'ALL' | 'BRANCH' | 'OWN' = canViewAll
      ? 'ALL'
      : canViewBranch
        ? 'BRANCH'
        : 'OWN'

    const isUnlimited =
      roleKeys.some((k) => ['super_admin', 'system_owner', 'company_admin'].includes(k)) ||
      permSet.has('refunds.exception.override_limit')

    const maxRefundAmountLimit = isUnlimited
      ? null
      : roleKeys.includes('refund_officer')
        ? 50000
        : roleKeys.some((k) => ['branch_manager', 'store_manager', 'pos_manager'].includes(k))
          ? 15000
          : roleKeys.includes('senior_cashier')
            ? 2500
            : 500

    return {
      companyId: actor.companyId,
      employeeId: actor.employeeId,
      viewLevel,
      allowedBranchIds: Array.from(branchSet),
      allowedWarehouseIds: Array.from(warehouseSet),
      maxRefundAmountLimit,
      permissions: permSet,
    }
  }

  /**
   * Builds a Prisma `where` scope constraint for refund_requests queries.
   */
  async buildRequestScopeFilter(actor: RefundActorContext): Promise<Record<string, unknown>> {
    const scope = await this.resolveScope(actor)
    if (scope.viewLevel === 'ALL') {
      return { companyId: actor.companyId }
    }
    if (scope.viewLevel === 'BRANCH') {
      const branches = scope.allowedBranchIds
      if (branches.length === 0) {
        return { companyId: actor.companyId, createdBy: actor.employeeId }
      }
      return {
        companyId: actor.companyId,
        branchId: { in: branches },
      }
    }
    return {
      companyId: actor.companyId,
      createdBy: actor.employeeId,
    }
  }

  /**
   * Strictly enforces Segregation of Duties: creator/requester cannot approve own refund.
   */
  assertNotSelfApproval(requestedBy: bigint, approverEmployeeId: bigint): void {
    if (requestedBy === approverEmployeeId) {
      throw new RefundSelfApprovalError()
    }
  }

  /**
   * Ensures actor branch access matches the target entity branch.
   */
  async assertBranchAccess(actor: RefundActorContext, targetBranchId: bigint): Promise<void> {
    const scope = await this.resolveScope(actor)
    if (scope.viewLevel === 'ALL') return
    if (!scope.allowedBranchIds.includes(targetBranchId)) {
      throw new RefundForbiddenError(
        `Access denied for branch ${targetBranchId.toString()}`,
      )
    }
  }
}

export const refundAuthorizationService = new RefundAuthorizationService()
