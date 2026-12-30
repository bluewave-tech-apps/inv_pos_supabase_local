/**
 * Dashboard UI Authorization & Scope Metadata Service (Server-Only)
 * Feature: 021-company-dashboard-api (T027)
 * @module modules/dashboard/permissions/permission-metadata.service
 */

import { prisma } from '@/lib/db/prisma'
import { VIRTUAL_TRANSIT_WAREHOUSE_CODE } from '../repositories/dashboard-sql-helpers'
import { dashboardAuthorizer } from '../security/authorizer.server'
import type {
  DashboardAuthContext,
  DashboardAuthorizationMetadata,
  DashboardPermissionKey,
} from '../types/dashboard.types'
import { DASHBOARD_PERMISSION_KEYS } from './dashboard-permissions'

export class DashboardPermissionMetadataService {
  async getAuthorizationMetadata(
    auth: DashboardAuthContext,
  ): Promise<DashboardAuthorizationMetadata> {
    const companyId = BigInt(auth.companyId)
    const authz = await dashboardAuthorizer.authorizeDashboardRequest({
      auth,
      requiredPermissions: [],
    })

    const permissions = {} as Record<DashboardPermissionKey, boolean>
    for (const key of DASHBOARD_PERMISSION_KEYS) {
      permissions[key] = authz.effectivePermissions.has(key)
    }

    const [branches, warehouses] = await Promise.all([
      prisma.branch.findMany({
        where: {
          companyId,
          isActive: true,
          ...(authz.scope.isUnrestricted
            ? {}
            : { id: { in: authz.scope.allowedBranchIds.length ? authz.scope.allowedBranchIds : [-1n] } }),
        },
        orderBy: { name: 'asc' },
        select: { id: true, branchCode: true, name: true },
      }),
      prisma.warehouse.findMany({
        where: {
          deletedAt: null,
          warehouseCode: { not: VIRTUAL_TRANSIT_WAREHOUSE_CODE },
          branch: { companyId, isActive: true },
          ...(authz.scope.isUnrestricted
            ? {}
            : {
                id: {
                  in: authz.scope.effectiveWarehouseIds.length
                    ? authz.scope.effectiveWarehouseIds
                    : [-1n],
                },
              }),
        },
        orderBy: { name: 'asc' },
        select: { id: true, warehouseCode: true, name: true, branchId: true },
      }),
    ])

    return {
      employee_id: auth.employeeId,
      company_id: auth.companyId,
      permissions,
      scope: {
        is_unrestricted: authz.scope.isUnrestricted,
        allowed_branch_ids: branches.map((b) => b.id.toString()),
        allowed_warehouse_ids: warehouses.map((w) => w.id.toString()),
        allowed_branches: branches.map((b) => ({
          id: b.id.toString(),
          code: b.branchCode,
          name: b.name,
        })),
        allowed_warehouses: warehouses.map((w) => ({
          id: w.id.toString(),
          code: w.warehouseCode,
          name: w.name,
          branch_id: w.branchId.toString(),
        })),
      },
    }
  }
}

export const dashboardPermissionMetadataService =
  new DashboardPermissionMetadataService()
