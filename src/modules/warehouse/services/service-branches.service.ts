/**
 * Central Warehouse Service Branches Service
 * Feature: 005-store-warehouse-assignment
 */

import { prisma } from '@/lib/db/prisma'
import { Prisma } from '@/generated/prisma/client'
import type {
  RequestWarehouseServiceInput,
  ReviewWarehouseServiceInput,
  WarehouseServiceBranchDTO,
} from '../types/service-branches.types'

export class WarehouseServiceBranchesService {
  /**
   * Request warehouse service authorization for a branch
   */
  static async requestService(
    input: RequestWarehouseServiceInput,
    actorEmployeeId?: bigint
  ): Promise<WarehouseServiceBranchDTO> {
    const warehouseIdBigInt = BigInt(input.warehouseId)
    const branchIdBigInt = BigInt(input.branchId)

    // 1. Verify Central Warehouse exists and is active
    const warehouse = await prisma.warehouse.findUnique({
      where: { id: warehouseIdBigInt },
      include: { branch: true, warehouseStatus: true },
    })
    if (!warehouse) {
      throw new Error(`Warehouse with ID ${input.warehouseId} not found`)
    }
    if (!warehouse.isCentral) {
      throw new Error(`Only Central Warehouses can establish cross-branch service relationships`)
    }
    if (!warehouse.warehouseStatus.isActive) {
      throw new Error(`Warehouse "${warehouse.name}" is inactive`)
    }

    // 2. Verify target branch exists and is active
    const branch = await prisma.branch.findUnique({
      where: { id: branchIdBigInt },
    })
    if (!branch || !branch.isActive) {
      throw new Error(`Branch with ID ${input.branchId} not found or is inactive`)
    }

    // 3. Check for existing authorization record
    const existing = await prisma.warehouseServiceBranch.findUnique({
      where: {
        warehouseId_branchId: {
          warehouseId: warehouseIdBigInt,
          branchId: branchIdBigInt,
        },
      },
    })

    if (existing) {
      if (existing.isActive && existing.approvalStatus === 'APPROVED') {
        throw new Error(
          `Central warehouse "${warehouse.name}" is already authorized to serve branch "${branch.name}"`
        )
      }
      if (existing.isActive && existing.approvalStatus === 'PENDING') {
        throw new Error(
          `A pending service authorization request already exists for warehouse "${warehouse.name}" and branch "${branch.name}"`
        )
      }

      // Re-open previous rejected or inactive record
      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.warehouseServiceBranch.update({
          where: { id: existing.id },
          data: {
            approvalStatus: 'PENDING',
            approvedById: null,
            approvedAt: null,
            rejectionReason: null,
            isActive: true,
            createdById: actorEmployeeId,
            updatedById: actorEmployeeId,
          },
          include: {
            warehouse: { include: { branch: true } },
            branch: true,
            approvedBy: true,
          },
        })

        await tx.securityAuditLog.create({
          data: {
            eventType: 'WAREHOUSE_SERVICE_RE_REQUESTED',
            targetEntityType: 'WAREHOUSE_SERVICE_BRANCH',
            targetEntityId: res.id,
            actorEmployeeId: actorEmployeeId ?? null,
            newValues: {
              warehouseId: res.warehouseId.toString(),
              branchId: res.branchId.toString(),
            },
            reason: 'Warehouse service authorization re-requested',
          },
        })

        return res
      })

      return this.mapToDTO(updated)
    }

    // 4. Create new service authorization request
    const created = await prisma.$transaction(async (tx) => {
      const res = await tx.warehouseServiceBranch.create({
        data: {
          warehouseId: warehouseIdBigInt,
          branchId: branchIdBigInt,
          approvalStatus: 'PENDING',
          isActive: true,
          createdById: actorEmployeeId,
          updatedById: actorEmployeeId,
        },
        include: {
          warehouse: { include: { branch: true } },
          branch: true,
          approvedBy: true,
        },
      })

      await tx.securityAuditLog.create({
        data: {
          eventType: 'WAREHOUSE_SERVICE_REQUESTED',
          targetEntityType: 'WAREHOUSE_SERVICE_BRANCH',
          targetEntityId: res.id,
          actorEmployeeId: actorEmployeeId ?? null,
          newValues: {
            warehouseId: res.warehouseId.toString(),
            branchId: res.branchId.toString(),
          },
          reason: 'Warehouse service authorization requested',
        },
      })

      return res
    })

    return this.mapToDTO(created)
  }

  /**
   * Review warehouse service authorization request (User Story 4)
   * Enforces Anti-Self-Approval policy
   */
  static async reviewService(
    input: ReviewWarehouseServiceInput,
    reviewerEmployeeId: bigint
  ): Promise<WarehouseServiceBranchDTO> {
    const service = await prisma.warehouseServiceBranch.findUnique({
      where: { id: input.serviceId },
      include: {
        warehouse: { include: { branch: true } },
        branch: true,
      },
    })
    if (!service) {
      throw new Error(`Service authorization with ID ${input.serviceId} not found`)
    }

    // Anti-self-approval enforcement
    if (
      input.action === 'APPROVE' &&
      service.createdById &&
      service.createdById === reviewerEmployeeId
    ) {
      throw new Error(
        'Anti-Self-Approval Policy: Requester cannot approve their own warehouse service authorization'
      )
    }

    if (input.action === 'REJECT' && !input.rejectionReason?.trim()) {
      throw new Error(
        'A formal rejection reason is required when rejecting warehouse service authorization'
      )
    }

    const reviewed = await prisma.$transaction(async (tx) => {
      const res = await tx.warehouseServiceBranch.update({
        where: { id: input.serviceId },
        data: {
          approvalStatus: input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          approvedById: reviewerEmployeeId,
          approvedAt: new Date(),
          rejectionReason: input.action === 'REJECT' ? input.rejectionReason : null,
          updatedById: reviewerEmployeeId,
        },
        include: {
          warehouse: { include: { branch: true } },
          branch: true,
          approvedBy: true,
        },
      })

      await tx.securityAuditLog.create({
        data: {
          eventType: `WAREHOUSE_SERVICE_${input.action}D`,
          targetEntityType: 'WAREHOUSE_SERVICE_BRANCH',
          targetEntityId: res.id,
          actorEmployeeId: reviewerEmployeeId,
          newValues: {
            approvalStatus: res.approvalStatus,
            rejectionReason: res.rejectionReason,
          },
          reason: `Warehouse service authorization ${input.action.toLowerCase()}d by manager`,
        },
      })

      return res
    })

    return this.mapToDTO(reviewed)
  }

  /**
   * Deactivate service authorization with pre-flight check for dependent store assignments (VAL-022)
   */
  static async deactivateService(
    serviceId: string,
    actorEmployeeId?: bigint
  ): Promise<WarehouseServiceBranchDTO> {
    const service = await prisma.warehouseServiceBranch.findUnique({
      where: { id: serviceId },
      include: {
        warehouse: { include: { branch: true } },
        branch: true,
      },
    })
    if (!service) {
      throw new Error(`Service authorization with ID ${serviceId} not found`)
    }

    // Pre-flight check: Are any active stores in this branch currently assigned to this warehouse?
    const dependentAssignments = await prisma.storeWarehouse.findMany({
      where: {
        warehouseId: service.warehouseId,
        isActive: true,
        store: {
          branchId: service.branchId,
          deletedAt: null,
          isActive: true,
        },
      },
      include: { store: true },
    })

    if (dependentAssignments.length > 0) {
      const storeNames = dependentAssignments.map((a) => a.store.name).join(', ')
      throw new Error(
        `Cannot deactivate warehouse service authorization: ${dependentAssignments.length} active store(s) (${storeNames}) in branch "${service.branch.name}" currently depend on warehouse "${service.warehouse.name}". Deactivate or reassign store links first.`
      )
    }

    const deactivated = await prisma.$transaction(async (tx) => {
      const res = await tx.warehouseServiceBranch.update({
        where: { id: serviceId },
        data: {
          isActive: false,
          updatedById: actorEmployeeId,
        },
        include: {
          warehouse: { include: { branch: true } },
          branch: true,
          approvedBy: true,
        },
      })

      await tx.securityAuditLog.create({
        data: {
          eventType: 'WAREHOUSE_SERVICE_DEACTIVATED',
          targetEntityType: 'WAREHOUSE_SERVICE_BRANCH',
          targetEntityId: res.id,
          actorEmployeeId: actorEmployeeId ?? null,
          newValues: {
            isActive: false,
          },
          reason: 'Warehouse service authorization revoked',
        },
      })

      return res
    })

    return this.mapToDTO(deactivated)
  }

  /**
   * List warehouse service authorizations
   */
  static async listServices(filter?: {
    warehouseId?: string
    branchId?: string
    approvalStatus?: 'PENDING' | 'APPROVED' | 'REJECTED'
  }): Promise<WarehouseServiceBranchDTO[]> {
    const where: Prisma.WarehouseServiceBranchWhereInput = {
      isActive: true,
    }

    if (filter?.warehouseId) {
      where.warehouseId = BigInt(filter.warehouseId)
    }
    if (filter?.branchId) {
      where.branchId = BigInt(filter.branchId)
    }
    if (filter?.approvalStatus) {
      where.approvalStatus = filter.approvalStatus
    }

    const items = await prisma.warehouseServiceBranch.findMany({
      where,
      include: {
        warehouse: { include: { branch: true } },
        branch: true,
        approvedBy: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    return items.map(this.mapToDTO)
  }

  /**
   * Helper mapper
   */
  private static mapToDTO(entity: any): WarehouseServiceBranchDTO {
    return {
      id: entity.id,
      warehouseId: entity.warehouseId.toString(),
      warehouseCode: entity.warehouse.warehouseCode,
      warehouseName: entity.warehouse.name,
      isCentral: Boolean(entity.warehouse.isCentral),
      warehouseBranchId: entity.warehouse.branchId.toString(),
      warehouseBranchName: entity.warehouse.branch.name,
      branchId: entity.branchId.toString(),
      branchCode: entity.branch.branchCode,
      branchName: entity.branch.name,
      approvalStatus: entity.approvalStatus,
      approvedById: entity.approvedById?.toString() || null,
      approvedByName: entity.approvedBy
        ? `${entity.approvedBy.firstName} ${entity.approvedBy.lastName}`
        : null,
      approvedAt: entity.approvedAt ? entity.approvedAt.toISOString() : null,
      rejectionReason: entity.rejectionReason,
      isActive: entity.isActive,
      createdAt: entity.createdAt.toISOString(),
      updatedAt: entity.updatedAt.toISOString(),
    }
  }
}
