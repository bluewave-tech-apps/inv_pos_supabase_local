/**
 * Sales Channel Fulfillment Locations Service (T034 / US3)
 * Validates Branch/Warehouse ownership, Central Warehouses & Approved WarehouseServiceBranches
 * Feature: 015-sales-channels-management
 */

import { prisma } from '@/lib/db/prisma'
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from '@/modules/warehouse/utils/warehouse-filters'
import {
  AssignFulfillmentLocationContractSchema,
  UpdateFulfillmentLocationContractSchema,
} from '../schemas/sales-channels-fulfillment.schema'
import type { SalesChannelFulfillmentLocationDto } from '../types/sales-channels.types'
import { salesChannelAuditService } from './sales-channel-audit.service'
import { salesChannelAuthService } from './sales-channel-auth.service'

export class SalesChannelFulfillmentError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message)
    this.name = 'SalesChannelFulfillmentError'
  }
}

export interface EligibleWarehouseOptionDto {
  warehouseId: string
  warehouseCode: string
  warehouseName: string
  ownerBranchId: string
  ownerBranchName: string
  isCentral: boolean
  approvedServiceBranchIds: string[]
}

const LOCATION_INCLUDE = {
  branch: { select: { id: true, branchCode: true, name: true } },
  warehouse: { select: { id: true, warehouseCode: true, name: true, isCentral: true } },
}

export class SalesChannelFulfillmentService {
  /**
   * Lists fulfillment locations assigned to a channel ordered by priority ASC, default DESC.
   */
  async listLocations(
    companyId: string | bigint,
    channelId: string
  ): Promise<SalesChannelFulfillmentLocationDto[]> {
    const cid = BigInt(String(companyId))
    const rows = await prisma.salesChannelFulfillmentLocation.findMany({
      where: { companyId: cid, salesChannelId: channelId },
      include: LOCATION_INCLUDE,
      orderBy: [{ isActive: 'desc' }, { isDefault: 'desc' }, { priority: 'asc' }],
    })
    return rows.map((r) => this.mapDto(r))
  }

  /**
   * Lists company branches and warehouses (with approved service-branch links) for UI selectors.
   */
  async listLookups(companyId: string | bigint): Promise<{
    branches: Array<{ id: string; code: string; name: string }>
    warehouses: EligibleWarehouseOptionDto[]
  }> {
    const cid = BigInt(String(companyId))
    const [branches, warehouses] = await Promise.all([
      prisma.branch.findMany({
        where: { companyId: cid, isActive: true },
        select: { id: true, branchCode: true, name: true },
        orderBy: [{ name: 'asc' }],
      }),
      prisma.warehouse.findMany({
        where: { branch: { companyId: cid }, ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE },
        include: {
          branch: { select: { id: true, name: true } },
          serviceBranches: {
            where: { approvalStatus: 'APPROVED', isActive: true },
            select: { branchId: true },
          },
        },
        orderBy: [{ warehouseCode: 'asc' }],
      }),
    ])

    return {
      branches: branches.map((b) => ({
        id: b.id.toString(),
        code: b.branchCode,
        name: b.name,
      })),
      warehouses: warehouses.map((w) => ({
        warehouseId: w.id.toString(),
        warehouseCode: w.warehouseCode,
        warehouseName: w.name,
        ownerBranchId: w.branchId.toString(),
        ownerBranchName: w.branch.name,
        isCentral: w.isCentral,
        approvedServiceBranchIds: w.serviceBranches.map((sb) => sb.branchId.toString()),
      })),
    }
  }

  /**
   * Links an authorized Branch & Warehouse pair to a channel while enforcing relationship,
   * central-warehouse explicit RBAC scope, uniqueness, and single active default constraints.
   */
  async assignLocation(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelFulfillmentLocationDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = AssignFulfillmentLocationContractSchema.parse(params.data)
    const branchId = BigInt(validated.branchId)
    const warehouseId = BigInt(validated.warehouseId)

    const [channel, branch, warehouse] = await Promise.all([
      prisma.salesChannel.findFirst({
        where: { id: validated.channelId, companyId },
        select: { id: true, code: true },
      }),
      prisma.branch.findFirst({
        where: { id: branchId, companyId, isActive: true },
        select: { id: true, branchCode: true, name: true },
      }),
      prisma.warehouse.findFirst({
        where: { id: warehouseId, branch: { companyId }, ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE },
        include: {
          branch: { select: { id: true, companyId: true } },
          serviceBranches: {
            where: { branchId, approvalStatus: 'APPROVED', isActive: true },
            select: { id: true },
          },
        },
      }),
    ])

    if (!channel) {
      throw new SalesChannelFulfillmentError(
        `Sales channel ${validated.channelId} not found.`,
        'NOT_FOUND'
      )
    }
    if (!branch) {
      throw new SalesChannelFulfillmentError(
        `Branch ${validated.branchId} not found or inactive.`,
        'NOT_FOUND'
      )
    }
    if (!warehouse) {
      throw new SalesChannelFulfillmentError(
        `Warehouse ${validated.warehouseId} not found in company.`,
        'NOT_FOUND'
      )
    }

    // Validate Warehouse -> Branch eligibility (owner branch, central warehouse, or APPROVED service branch)
    const isOwnedByBranch = warehouse.branchId === branch.id
    const hasApprovedServiceLink = warehouse.serviceBranches.length > 0

    if (!isOwnedByBranch && !warehouse.isCentral && !hasApprovedServiceLink) {
      throw new SalesChannelFulfillmentError(
        `INVALID_FULFILLMENT_RELATIONSHIP: Warehouse '${warehouse.warehouseCode}' does not belong to branch '${branch.branchCode}', is not central, and has no APPROVED WarehouseServiceBranch link.`,
        'INVALID_FULFILLMENT_RELATIONSHIP'
      )
    }

    if (params.enforceRbac !== false) {
      // 1. Validate caller holds branch-level (or company-wide) authority
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.fulfillment.assign_warehouse',
        salesChannelId: channel.id,
        branchId: branch.id,
      })

      // 2. Central warehouse / cross-branch warehouse requires explicit COMPANY or WAREHOUSE scope
      if (warehouse.isCentral || !isOwnedByBranch) {
        await salesChannelAuthService.assertAccess({
          companyId,
          employeeId: actorEmployeeId,
          authUserId: params.authUserId,
          requiredPermission: 'sales_channels.fulfillment.assign_warehouse',
          salesChannelId: channel.id,
          warehouseId: warehouse.id,
        })
      }
    }

    const existing = await prisma.salesChannelFulfillmentLocation.findUnique({
      where: {
        salesChannelId_branchId_warehouseId: {
          salesChannelId: channel.id,
          branchId: branch.id,
          warehouseId: warehouse.id,
        },
      },
      select: { id: true },
    })
    if (existing) {
      throw new SalesChannelFulfillmentError(
        `DUPLICATE_FULFILLMENT_LOCATION: Branch ${branch.branchCode} + Warehouse ${warehouse.warehouseCode} is already assigned to channel ${channel.code}.`,
        'DUPLICATE_FULFILLMENT_LOCATION'
      )
    }

    const effectiveDefault = validated.isActive ? validated.isDefault : false

    const created = await prisma.$transaction(async (tx) => {
      if (effectiveDefault) {
        await tx.salesChannelFulfillmentLocation.updateMany({
          where: {
            companyId,
            salesChannelId: channel.id,
            isDefault: true,
            isActive: true,
          },
          data: { isDefault: false },
        })
      }

      const row = await tx.salesChannelFulfillmentLocation.create({
        data: {
          companyId,
          salesChannelId: channel.id,
          branchId: branch.id,
          warehouseId: warehouse.id,
          priority: validated.priority,
          isDefault: effectiveDefault,
          isActive: validated.isActive,
        },
        include: LOCATION_INCLUDE,
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: channel.id,
        branchId: branch.id,
        warehouseId: warehouse.id,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_FULFILLMENT',
        entityId: row.id,
        action: 'ASSIGNED',
        newValues: {
          branchId: branch.id.toString(),
          warehouseId: warehouse.id.toString(),
          priority: row.priority,
          isDefault: row.isDefault,
          isActive: row.isActive,
        },
      })

      return row
    })

    return this.mapDto(created)
  }

  /**
   * Updates fulfillment location priority, active flag, or single active default assignment.
   */
  async updateLocation(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelFulfillmentLocationDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = UpdateFulfillmentLocationContractSchema.parse(params.data)

    const existing = await prisma.salesChannelFulfillmentLocation.findFirst({
      where: {
        id: validated.locationId,
        companyId,
        salesChannelId: validated.channelId,
      },
      include: LOCATION_INCLUDE,
    })
    if (!existing) {
      throw new SalesChannelFulfillmentError(
        `Fulfillment location ${validated.locationId} not found.`,
        'NOT_FOUND'
      )
    }

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.fulfillment.manage',
        salesChannelId: validated.channelId,
        branchId: existing.branchId,
      })
    }

    const nextActive = validated.isActive ?? existing.isActive
    const nextDefault = nextActive ? (validated.isDefault ?? existing.isDefault) : false

    const updated = await prisma.$transaction(async (tx) => {
      if (nextDefault && nextActive) {
        await tx.salesChannelFulfillmentLocation.updateMany({
          where: {
            companyId,
            salesChannelId: validated.channelId,
            isDefault: true,
            isActive: true,
            id: { not: existing.id },
          },
          data: { isDefault: false },
        })
      }

      const row = await tx.salesChannelFulfillmentLocation.update({
        where: { id: existing.id },
        data: {
          ...(validated.priority !== undefined ? { priority: validated.priority } : {}),
          isDefault: nextDefault,
          isActive: nextActive,
        },
        include: LOCATION_INCLUDE,
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: validated.channelId,
        branchId: existing.branchId,
        warehouseId: existing.warehouseId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_FULFILLMENT',
        entityId: row.id,
        action: 'UPDATED',
        previousValues: {
          priority: existing.priority,
          isDefault: existing.isDefault,
          isActive: existing.isActive,
        },
        newValues: {
          priority: row.priority,
          isDefault: row.isDefault,
          isActive: row.isActive,
        },
      })

      return row
    })

    return this.mapDto(updated)
  }

  /**
   * Removes an unused fulfillment location link from a channel.
   */
  async removeLocation(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    channelId: string
    locationId: string
  }): Promise<{ removed: true; locationId: string }> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))

    const existing = await prisma.salesChannelFulfillmentLocation.findFirst({
      where: {
        id: params.locationId,
        companyId,
        salesChannelId: params.channelId,
      },
    })
    if (!existing) {
      throw new SalesChannelFulfillmentError(
        `Fulfillment location ${params.locationId} not found.`,
        'NOT_FOUND'
      )
    }

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.fulfillment.manage',
        salesChannelId: params.channelId,
        branchId: existing.branchId,
      })
    }

    await prisma.$transaction(async (tx) => {
      await tx.salesChannelFulfillmentLocation.delete({ where: { id: existing.id } })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: params.channelId,
        branchId: existing.branchId,
        warehouseId: existing.warehouseId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_FULFILLMENT',
        entityId: existing.id,
        action: 'REMOVED',
        previousValues: {
          branchId: existing.branchId.toString(),
          warehouseId: existing.warehouseId.toString(),
        },
      })
    })

    return { removed: true, locationId: params.locationId }
  }

  private mapDto(row: {
    id: string
    companyId: bigint
    salesChannelId: string
    branchId: bigint
    warehouseId: bigint
    priority: number
    isDefault: boolean
    isActive: boolean
    createdAt: Date
    updatedAt: Date
    branch: { id: bigint; branchCode: string; name: string }
    warehouse: { id: bigint; warehouseCode: string; name: string; isCentral: boolean }
  }): SalesChannelFulfillmentLocationDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      salesChannelId: row.salesChannelId,
      branchId: row.branchId.toString(),
      branchCode: row.branch.branchCode,
      branchName: row.branch.name,
      warehouseId: row.warehouseId.toString(),
      warehouseCode: row.warehouse.warehouseCode,
      warehouseName: row.warehouse.name,
      warehouseIsCentral: row.warehouse.isCentral,
      priority: row.priority,
      isDefault: row.isDefault,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const salesChannelFulfillmentService = new SalesChannelFulfillmentService()
