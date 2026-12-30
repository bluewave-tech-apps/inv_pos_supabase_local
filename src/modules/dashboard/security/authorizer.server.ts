/**
 * Dashboard Granular RBAC & Scope Authorizer (Server-Only)
 * Feature: 021-company-dashboard-api
 *
 * Reuses `evaluateEffectivePermission` and `resolveAuthorizedWarehouseScope` conventions
 * while strictly enforcing assignment active windows (`effectiveFrom`/`effectiveTo`),
 * `dashboard.filters.use`, strict `COMPANY`/`BRANCH`/`WAREHOUSE` scope intersection,
 * and branch-warehouse relationship validation.
 *
 * @module modules/dashboard/security/authorizer.server
 */

import { prisma } from '@/lib/db/prisma'
import { evaluateEffectivePermission } from '@/modules/rbac/schemas/override.schema'
import { resolveAuthorizedWarehouseScope } from '@/modules/rbac/services/operation-authorizer.server'
import { DASHBOARD_PERMISSION_KEYS } from '../permissions/dashboard-permissions'
import type {
  DashboardAuthContext,
  DashboardAuthorizedScope,
  DashboardPermissionKey,
} from '../types/dashboard.types'
import {
  DashboardForbiddenError,
  DashboardScopeViolationError,
  DashboardValidationError,
} from '../utils/dashboard-errors'

export const VIRTUAL_TRANSIT_WAREHOUSE_CODE = 'WH-TRANSIT-VIRTUAL'

interface LoadedSecurityState {
  isSuperAdmin: boolean
  assignments: Array<{
    scopeType: string
    roleKey: string
    permissionKeys: string[]
    branchIds: bigint[]
    warehouseIds: bigint[]
  }>
  overrides: Array<{
    permissionKey: string
    effect: 'GRANT' | 'DENY'
    status: 'ACTIVE' | 'REVOKED'
    scopeType: 'COMPANY' | 'BRANCH' | 'WAREHOUSE' | null
    branchId: string | null
    warehouseId: string | null
    effectiveFrom: Date
    effectiveTo: Date | null
  }>
}

export class DashboardAuthorizer {
  private async loadEmployeeSecurityState(
    employeeId: bigint,
    now: Date,
  ): Promise<LoadedSecurityState> {
    const [assignments, overrides] = await Promise.all([
      prisma.employeeRoleAssignment.findMany({
        where: {
          employeeId,
          status: 'ACTIVE',
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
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
          employeeId,
          status: 'ACTIVE',
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        },
        include: { permission: true },
      }),
    ])

    const formattedAssignments = assignments
      .filter((a) => a.role.isActive)
      .map((a) => ({
        scopeType: a.scopeType,
        roleKey: a.role.key,
        permissionKeys: a.role.rolePermissions.map((rp) => rp.permission.key),
        branchIds: a.scopes
          .map((s) => s.branchId)
          .filter((id): id is bigint => id !== null),
        warehouseIds: a.scopes
          .map((s) => s.warehouseId)
          .filter((id): id is bigint => id !== null),
      }))

    const isSuperAdmin = formattedAssignments.some(
      (a) =>
        a.roleKey === 'super_admin' ||
        a.permissionKeys.includes('*') ||
        a.permissionKeys.includes('system.super_admin'),
    )

    const formattedOverrides = overrides.map((o) => ({
      permissionKey: o.permission.key,
      effect: o.effect as 'GRANT' | 'DENY',
      status: o.status as 'ACTIVE' | 'REVOKED',
      scopeType: (o.scopeType as 'COMPANY' | 'BRANCH' | 'WAREHOUSE' | null) ?? null,
      branchId: o.branchId ? o.branchId.toString() : null,
      warehouseId: o.warehouseId ? o.warehouseId.toString() : null,
      effectiveFrom: o.effectiveFrom,
      effectiveTo: o.effectiveTo,
    }))

    return {
      isSuperAdmin,
      assignments: formattedAssignments,
      overrides: formattedOverrides,
    }
  }

  evaluatePermission(
    state: LoadedSecurityState,
    permissionKey: string,
    context?: { branchId?: string | null; warehouseId?: string | null; now?: Date },
  ): boolean {
    if (state.isSuperAdmin) return true

    const rolePermissionsForContext = new Set<string>()
    for (const a of state.assignments) {
      let scopeMatches = false
      if (a.scopeType === 'COMPANY') {
        scopeMatches = true
      } else if (a.scopeType === 'BRANCH') {
        if (
          !context?.branchId ||
          a.branchIds.some((id) => id.toString() === context.branchId)
        ) {
          scopeMatches = true
        }
      } else if (a.scopeType === 'WAREHOUSE') {
        if (
          !context?.warehouseId ||
          a.warehouseIds.some((id) => id.toString() === context.warehouseId)
        ) {
          scopeMatches = true
        }
      }

      if (scopeMatches) {
        for (const k of a.permissionKeys) {
          rolePermissionsForContext.add(k)
        }
      }
    }

    const result = evaluateEffectivePermission({
      targetPermission: permissionKey,
      roleGrantedPermissions: Array.from(rolePermissionsForContext),
      overrides: state.overrides,
      isSuperAdmin: state.isSuperAdmin,
      context,
    })

    return result.allowed
  }

  /**
   * Compute effective permission set and COMPANY/BRANCH/WAREHOUSE authorized scope
   * for a dashboard request, validating requested branch_id / warehouse_id filters.
   */
  async authorizeDashboardRequest(input: {
    auth: DashboardAuthContext
    requiredPermissions: DashboardPermissionKey[]
    branchId?: string | null
    warehouseId?: string | null
    allowVirtualTransitWarehouse?: boolean
  }): Promise<{
    effectivePermissions: Set<string>
    scope: DashboardAuthorizedScope
    requestedBranchId: bigint | null
    requestedWarehouseId: bigint | null
  }> {
    const now = new Date()
    const employeeIdBig = BigInt(input.auth.employeeId)
    const companyIdBig = BigInt(input.auth.companyId)

    const state = await this.loadEmployeeSecurityState(employeeIdBig, now)

    const requiredList: string[] = Array.from(
      new Set([
        ...(input.requiredPermissions.length > 0 ? ['dashboard.view'] : []),
        ...input.requiredPermissions,
      ]),
    )

    // Check base required permissions (without branch/warehouse yet so missing perm returns 403 FORBIDDEN cleanly)
    for (const perm of requiredList) {
      if (!this.evaluatePermission(state, perm, { now })) {
        throw new DashboardForbiddenError(
          `Missing required permission '${perm}'`,
        )
      }
    }

    // Check filter permission if branch_id or warehouse_id filter supplied
    const requestedBranchId = input.branchId ? BigInt(input.branchId) : null
    const requestedWarehouseId = input.warehouseId ? BigInt(input.warehouseId) : null

    if (
      (requestedBranchId !== null || requestedWarehouseId !== null) &&
      !this.evaluatePermission(state, 'dashboard.filters.use', { now })
    ) {
      throw new DashboardForbiddenError(
        "Missing required permission 'dashboard.filters.use' to filter by branch or warehouse",
      )
    }

    // Resolve authoritative branch & warehouse scope for the primary required permission (or dashboard.view)
    const scopeAnchorPermission =
      input.requiredPermissions[input.requiredPermissions.length - 1] ?? 'dashboard.view'

    // Also consult shared RBAC helper for consistency checks while keeping time-window enforcement strict
    await resolveAuthorizedWarehouseScope({
      requiredPermission: scopeAnchorPermission,
      employeeId: input.auth.employeeId,
      authUserId: input.auth.authUserId,
      throwOnDenied: false,
    })

    const scope = await this.resolveEffectiveScope(
      state,
      companyIdBig,
      scopeAnchorPermission,
      now,
      Boolean(input.allowVirtualTransitWarehouse),
    )

    if (!scope.isUnrestricted && scope.allowedBranchIds.length === 0 && scope.effectiveWarehouseIds.length === 0) {
      if (input.requiredPermissions.length > 0) {
        throw new DashboardScopeViolationError(
          'No authorized branches or warehouses are assigned for this operation',
        )
      }
    }

    // Validate requested branch_id & warehouse_id belong to company and user's authorized scope
    if (requestedBranchId !== null) {
      const branch = await prisma.branch.findFirst({
        where: { id: requestedBranchId, companyId: companyIdBig, isActive: true },
        select: { id: true },
      })
      if (!branch) {
        throw new DashboardScopeViolationError(
          'Requested branch does not exist in your company or is inaccessible',
        )
      }
      if (
        scope.deniedBranchIds.some((id) => id === requestedBranchId) ||
        (!scope.isUnrestricted &&
          !scope.allowedBranchIds.some((id) => id === requestedBranchId))
      ) {
        throw new DashboardScopeViolationError(
          'Requested branch is outside your authorized scope',
        )
      }
    }

    if (requestedWarehouseId !== null) {
      const warehouse = await prisma.warehouse.findFirst({
        where: {
          id: requestedWarehouseId,
          deletedAt: null,
          branch: { companyId: companyIdBig },
          ...(input.allowVirtualTransitWarehouse
            ? {}
            : { warehouseCode: { not: VIRTUAL_TRANSIT_WAREHOUSE_CODE } }),
        },
        select: {
          id: true,
          branchId: true,
          serviceBranches: {
            where: { approvalStatus: 'APPROVED', isActive: true },
            select: { branchId: true },
          },
        },
      })

      if (!warehouse) {
        throw new DashboardScopeViolationError(
          'Requested warehouse does not exist in your company or is inaccessible',
        )
      }

      if (
        scope.deniedWarehouseIds.some((id) => id === requestedWarehouseId) ||
        (!scope.isUnrestricted &&
          !scope.effectiveWarehouseIds.some((id) => id === requestedWarehouseId))
      ) {
        throw new DashboardScopeViolationError(
          'Requested warehouse is outside your authorized scope',
        )
      }

      // Cross-validate branch_id <-> warehouse_id relationship when both are provided
      if (requestedBranchId !== null) {
        const belongsDirectly = warehouse.branchId === requestedBranchId
        const servicesBranch = warehouse.serviceBranches.some(
          (sb) => sb.branchId === requestedBranchId,
        )
        if (!belongsDirectly && !servicesBranch) {
          throw new DashboardValidationError(
            'Requested warehouse does not belong to or service the specified branch',
          )
        }
      }
    }

    // Build complete effective permission set across all 69 dashboard keys
    const effectivePermissions = new Set<string>()
    for (const key of DASHBOARD_PERMISSION_KEYS) {
      if (
        this.evaluatePermission(state, key, {
          branchId: input.branchId ?? null,
          warehouseId: input.warehouseId ?? null,
          now,
        })
      ) {
        effectivePermissions.add(key)
      }
    }

    // Re-check required permissions with branch/warehouse context (catches scoped DENY overrides)
    for (const perm of requiredList) {
      if (!effectivePermissions.has(perm)) {
        throw new DashboardForbiddenError(
          `Access denied for '${perm}' in the requested scope`,
        )
      }
    }

    return {
      effectivePermissions,
      scope,
      requestedBranchId,
      requestedWarehouseId,
    }
  }

  private async resolveEffectiveScope(
    state: LoadedSecurityState,
    companyId: bigint,
    anchorPermission: string,
    now: Date,
    allowVirtualTransitWarehouse: boolean,
  ): Promise<DashboardAuthorizedScope> {
    if (state.isSuperAdmin) {
      const allWarehouses = await prisma.warehouse.findMany({
        where: {
          deletedAt: null,
          branch: { companyId },
          ...(allowVirtualTransitWarehouse
            ? {}
            : { warehouseCode: { not: VIRTUAL_TRANSIT_WAREHOUSE_CODE } }),
        },
        select: { id: true, branchId: true },
      })
      return {
        isUnrestricted: true,
        allowedBranchIds: Array.from(new Set(allWarehouses.map((w) => w.branchId))),
        allowedWarehouseIds: [],
        effectiveWarehouseIds: allWarehouses.map((w) => w.id),
        deniedBranchIds: [],
        deniedWarehouseIds: [],
        isSuperAdmin: true,
      }
    }

    const deniedBranchSet = new Set<string>()
    const deniedWarehouseSet = new Set<string>()
    const allowedBranchSet = new Set<string>()
    const allowedWarehouseSet = new Set<string>()
    let isCompanyGranted = false

    // Overrides
    for (const o of state.overrides) {
      if (o.permissionKey !== anchorPermission && o.permissionKey !== '*') continue
      if (o.status !== 'ACTIVE') continue
      if (now < o.effectiveFrom) continue
      if (o.effectiveTo && now > o.effectiveTo) continue

      if (o.effect === 'DENY') {
        if (!o.scopeType || o.scopeType === 'COMPANY') {
          return {
            isUnrestricted: false,
            allowedBranchIds: [],
            allowedWarehouseIds: [],
            effectiveWarehouseIds: [],
            deniedBranchIds: [],
            deniedWarehouseIds: [],
            isSuperAdmin: false,
          }
        }
        if (o.scopeType === 'BRANCH' && o.branchId) deniedBranchSet.add(o.branchId)
        if (o.scopeType === 'WAREHOUSE' && o.warehouseId) deniedWarehouseSet.add(o.warehouseId)
      } else if (o.effect === 'GRANT') {
        if (!o.scopeType || o.scopeType === 'COMPANY') isCompanyGranted = true
        if (o.scopeType === 'BRANCH' && o.branchId) allowedBranchSet.add(o.branchId)
        if (o.scopeType === 'WAREHOUSE' && o.warehouseId) allowedWarehouseSet.add(o.warehouseId)
      }
    }

    // Active time-windowed role assignments granting anchorPermission
    for (const a of state.assignments) {
      const hasPerm =
        a.permissionKeys.includes(anchorPermission) || a.permissionKeys.includes('*')
      if (!hasPerm) continue

      if (a.scopeType === 'COMPANY') {
        isCompanyGranted = true
      } else if (a.scopeType === 'BRANCH') {
        for (const brId of a.branchIds) allowedBranchSet.add(brId.toString())
      } else if (a.scopeType === 'WAREHOUSE') {
        for (const whId of a.warehouseIds) allowedWarehouseSet.add(whId.toString())
      }
    }

    for (const d of deniedBranchSet) allowedBranchSet.delete(d)
    for (const d of deniedWarehouseSet) allowedWarehouseSet.delete(d)

    // Load physical company warehouses to resolve branch -> warehouse mapping cleanly
    const companyWarehouses = await prisma.warehouse.findMany({
      where: {
        deletedAt: null,
        branch: { companyId, isActive: true },
        ...(allowVirtualTransitWarehouse
          ? {}
          : { warehouseCode: { not: VIRTUAL_TRANSIT_WAREHOUSE_CODE } }),
      },
      select: {
        id: true,
        branchId: true,
        serviceBranches: {
          where: { approvalStatus: 'APPROVED', isActive: true },
          select: { branchId: true },
        },
      },
    })

    const effectiveWarehouseSet = new Set<string>()
    for (const wh of companyWarehouses) {
      const whStr = wh.id.toString()
      if (deniedWarehouseSet.has(whStr)) continue
      const primaryBranchStr = wh.branchId.toString()
      if (deniedBranchSet.has(primaryBranchStr)) continue

      if (isCompanyGranted) {
        effectiveWarehouseSet.add(whStr)
        continue
      }

      if (allowedWarehouseSet.has(whStr)) {
        effectiveWarehouseSet.add(whStr)
        continue
      }

      const inAllowedBranch =
        allowedBranchSet.has(primaryBranchStr) ||
        wh.serviceBranches.some((sb) => allowedBranchSet.has(sb.branchId.toString()))
      if (inAllowedBranch) {
        effectiveWarehouseSet.add(whStr)
      }
    }

    const allowedBranchIds = isCompanyGranted
      ? Array.from(
          new Set(
            companyWarehouses
              .map((w) => w.branchId)
              .filter((id) => !deniedBranchSet.has(id.toString())),
          ),
        )
      : Array.from(allowedBranchSet).map((id) => BigInt(id))

    return {
      isUnrestricted: isCompanyGranted && deniedBranchSet.size === 0 && deniedWarehouseSet.size === 0,
      allowedBranchIds,
      allowedWarehouseIds: Array.from(allowedWarehouseSet).map((id) => BigInt(id)),
      effectiveWarehouseIds: Array.from(effectiveWarehouseSet).map((id) => BigInt(id)),
      deniedBranchIds: Array.from(deniedBranchSet).map((id) => BigInt(id)),
      deniedWarehouseIds: Array.from(deniedWarehouseSet).map((id) => BigInt(id)),
      isSuperAdmin: false,
    }
  }
}

export const dashboardAuthorizer = new DashboardAuthorizer()
