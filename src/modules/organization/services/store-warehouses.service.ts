/**
 * Store-Warehouse Assignment Core Business Service
 * Feature: 005-store-warehouse-assignment
 */

import { prisma } from '@/lib/db/prisma'
import { Prisma } from '@/generated/prisma/client'
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from '@/modules/warehouse/utils/warehouse-filters'
import type {
  AssignWarehouseInput,
  AssignableWarehouseOptionDTO,
  UpdateAssignmentCapabilitiesInput,
  SetDefaultSourcesInput,
  ReviewAssignmentInput,
  StoreWarehouseAssignmentDTO,
} from '../types/store-warehouse.types'

export class StoreWarehousesService {
  /**
   * List active, non-deleted warehouses available for store assignment
   */
  static async listAssignableWarehouses(): Promise<AssignableWarehouseOptionDTO[]> {
    const warehouses = await prisma.warehouse.findMany({
      where: ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
      include: { branch: true },
      orderBy: { name: 'asc' },
    })

    return warehouses.map((w) => ({
      id: w.id.toString(),
      warehouseCode: w.warehouseCode,
      name: w.name,
      isCentral: Boolean(w.isCentral),
      branchId: w.branchId.toString(),
      branchCode: w.branch?.branchCode ?? '',
      branchName: w.branch?.name ?? 'Branch',
    }))
  }

  /**
   * Assign a warehouse to a store with capabilities and routing priority
   */
  static async assignWarehouse(
    input: AssignWarehouseInput,
    actorEmployeeId?: bigint
  ): Promise<StoreWarehouseAssignmentDTO> {
    const warehouseBigInt = BigInt(input.warehouseId)

    // 1. Verify Store exists
    const store = await prisma.store.findUnique({
      where: { id: input.storeId },
      include: { branch: true },
    })
    if (!store || store.deletedAt) {
      throw new Error(`Store with ID ${input.storeId} not found`)
    }

    // 2. Verify Warehouse exists and is active/non-deleted
    const warehouse = await prisma.warehouse.findUnique({
      where: { id: warehouseBigInt },
      include: { branch: true, warehouseStatus: true },
    })
    if (!warehouse || warehouse.deletedAt) {
      throw new Error(`Warehouse with ID ${input.warehouseId} not found`)
    }
    if (!warehouse.warehouseStatus.isActive) {
      throw new Error(`Cannot assign inactive warehouse "${warehouse.name}"`)
    }

    // 3. Check for existing assignment (reject active duplicates; reactivate inactive links)
    const existing = await prisma.storeWarehouse.findUnique({
      where: {
        storeId_warehouseId: {
          storeId: input.storeId,
          warehouseId: warehouseBigInt,
        },
      },
    })
    if (existing && existing.isActive) {
      throw new Error(`Warehouse "${warehouse.name}" is already assigned to this store`)
    }

    // 4. Validate Priority & Dates
    const priority = input.priority !== undefined ? input.priority : 1
    if (priority <= 0) {
      throw new Error('Priority must be a positive integer greater than 0')
    }

    const effectiveFrom = input.effectiveFrom ? new Date(input.effectiveFrom) : new Date()
    const effectiveTo = input.effectiveTo ? new Date(input.effectiveTo) : null
    if (effectiveTo && effectiveTo < effectiveFrom) {
      throw new Error('Effective end date cannot precede effective start date')
    }

    // 5. Determine Approval Workflow Status
    // Same-branch warehouse -> Auto-Approved
    // Central or Cross-Branch warehouse -> Requires Approval (PENDING)
    const isSameBranch = warehouse.branchId === store.branchId
    const approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' = isSameBranch ? 'APPROVED' : 'PENDING'

    // If Central Warehouse, verify service authorization for this branch
    if (warehouse.isCentral && !isSameBranch) {
      const serviceAuth = await prisma.warehouseServiceBranch.findUnique({
        where: {
          warehouseId_branchId: {
            warehouseId: warehouseBigInt,
            branchId: store.branchId,
          },
        },
      })

      if (!serviceAuth || serviceAuth.approvalStatus !== 'APPROVED' || !serviceAuth.isActive) {
        throw new Error(
          `Central warehouse "${warehouse.name}" is not authorized to serve branch "${store.branch.name}"`
        )
      }
    }

    // 6. Persist or reactivate assignment in database
    const assignment = await prisma.$transaction(async (tx) => {
      if (existing) {
        const reactivated = await tx.storeWarehouse.update({
          where: { id: existing.id },
          data: {
            canSell: input.canSell ?? true,
            canFulfill: input.canFulfill ?? true,
            canReplenish: input.canReplenish ?? true,
            canReceiveReturns: input.canReceiveReturns ?? true,
            isDefaultSalesSource: false,
            isDefaultFulfillmentSource: false,
            isDefaultReplenishmentSource: false,
            priority,
            approvalStatus,
            approvedById: isSameBranch && actorEmployeeId ? actorEmployeeId : null,
            approvedAt: isSameBranch ? new Date() : null,
            rejectionReason: null,
            effectiveFrom,
            effectiveTo,
            isActive: true,
            updatedById: actorEmployeeId || null,
          },
          include: {
            store: { include: { branch: true } },
            warehouse: { include: { branch: true } },
            approvedBy: true,
          },
        })

        await tx.securityAuditLog.create({
          data: {
            actorEmployeeId: actorEmployeeId || null,
            eventType: 'STORE_WAREHOUSE_REACTIVATED',
            targetEntityType: 'STORE_WAREHOUSE',
            targetEntityId: reactivated.id,
            oldValues: {
              isActive: existing.isActive,
              approvalStatus: existing.approvalStatus,
              priority: existing.priority,
            },
            newValues: {
              storeId: reactivated.storeId,
              warehouseId: reactivated.warehouseId.toString(),
              approvalStatus: reactivated.approvalStatus,
              priority: reactivated.priority,
              isActive: true,
            },
            reason: isSameBranch
              ? 'Deactivated local branch warehouse assignment reactivated and auto-approved'
              : 'Deactivated cross-branch warehouse assignment reactivated and submitted for approval',
          },
        })

        return reactivated
      }

      const created = await tx.storeWarehouse.create({
        data: {
          storeId: input.storeId,
          warehouseId: warehouseBigInt,
          canSell: input.canSell ?? true,
          canFulfill: input.canFulfill ?? true,
          canReplenish: input.canReplenish ?? true,
          canReceiveReturns: input.canReceiveReturns ?? true,
          isDefaultSalesSource: false, // Defaults are set explicitly via promotion
          isDefaultFulfillmentSource: false,
          isDefaultReplenishmentSource: false,
          priority,
          approvalStatus,
          approvedById: isSameBranch && actorEmployeeId ? actorEmployeeId : null,
          approvedAt: isSameBranch ? new Date() : null,
          effectiveFrom,
          effectiveTo,
          isActive: true,
          createdById: actorEmployeeId || null,
        },
        include: {
          store: { include: { branch: true } },
          warehouse: { include: { branch: true } },
          approvedBy: true,
        },
      })

      // Security Audit Log
      await tx.securityAuditLog.create({
        data: {
          actorEmployeeId: actorEmployeeId || null,
          eventType: 'STORE_WAREHOUSE_ASSIGNED',
          targetEntityType: 'STORE_WAREHOUSE',
          targetEntityId: created.id,
          newValues: {
            storeId: created.storeId,
            warehouseId: created.warehouseId.toString(),
            approvalStatus: created.approvalStatus,
            priority: created.priority,
          },
          reason: isSameBranch
            ? 'Local branch warehouse assignment auto-approved'
            : 'Cross-branch warehouse assignment submitted for approval',
        },
      })

      return created
    })

    return this.mapToAssignmentDTO(assignment)
  }

  /**
   * Update assignment capabilities, priority, and date bounds
   */
  static async updateAssignmentCapabilities(
    id: string,
    input: UpdateAssignmentCapabilitiesInput,
    actorEmployeeId?: bigint
  ): Promise<StoreWarehouseAssignmentDTO> {
    const existing = await prisma.storeWarehouse.findUnique({
      where: { id },
      include: {
        store: { include: { branch: true } },
        warehouse: { include: { branch: true } },
      },
    })
    if (!existing) {
      throw new Error(`Store-warehouse assignment with ID ${id} not found`)
    }

    if (input.priority !== undefined && input.priority <= 0) {
      throw new Error('Priority must be a positive integer greater than 0')
    }

    const effectiveFrom = input.effectiveFrom ? new Date(input.effectiveFrom) : existing.effectiveFrom
    const effectiveTo =
      input.effectiveTo !== undefined
        ? input.effectiveTo
          ? new Date(input.effectiveTo)
          : null
        : existing.effectiveTo

    if (effectiveTo && effectiveTo < effectiveFrom) {
      throw new Error('Effective end date cannot precede effective start date')
    }

    // If removing canSell capability on default sales source, reject
    if (existing.isDefaultSalesSource && input.canSell === false) {
      throw new Error('Cannot disable sell capability on the current default sales warehouse')
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.storeWarehouse.update({
        where: { id },
        data: {
          ...(input.canSell !== undefined ? { canSell: input.canSell } : {}),
          ...(input.canFulfill !== undefined ? { canFulfill: input.canFulfill } : {}),
          ...(input.canReplenish !== undefined ? { canReplenish: input.canReplenish } : {}),
          ...(input.canReceiveReturns !== undefined ? { canReceiveReturns: input.canReceiveReturns } : {}),
          ...(input.priority !== undefined ? { priority: input.priority } : {}),
          ...(input.effectiveFrom !== undefined ? { effectiveFrom } : {}),
          ...(input.effectiveTo !== undefined ? { effectiveTo } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedById: actorEmployeeId || null,
        },
        include: {
          store: { include: { branch: true } },
          warehouse: { include: { branch: true } },
          approvedBy: true,
        },
      })

      // Security Audit Log
      await tx.securityAuditLog.create({
        data: {
          actorEmployeeId: actorEmployeeId || null,
          eventType: 'STORE_WAREHOUSE_UPDATED',
          targetEntityType: 'STORE_WAREHOUSE',
          targetEntityId: res.id,
          oldValues: {
            canSell: existing.canSell,
            canFulfill: existing.canFulfill,
            canReplenish: existing.canReplenish,
            canReceiveReturns: existing.canReceiveReturns,
            priority: existing.priority,
            isActive: existing.isActive,
          },
          newValues: input as unknown as Prisma.InputJsonValue,
          reason: 'Store-warehouse capabilities or priority updated',
        },
      })

      return res
    })

    return this.mapToAssignmentDTO(updated)
  }

  /**
   * Deactivate a warehouse assignment
   */
  static async deactivateAssignment(
    id: string,
    actorEmployeeId?: bigint
  ): Promise<StoreWarehouseAssignmentDTO> {
    const existing = await prisma.storeWarehouse.findUnique({
      where: { id },
      include: {
        store: { include: { branch: true } },
        warehouse: { include: { branch: true } },
      },
    })
    if (!existing) {
      throw new Error(`Store-warehouse assignment with ID ${id} not found`)
    }

    const deactivated = await prisma.$transaction(async (tx) => {
      const res = await tx.storeWarehouse.update({
        where: { id },
        data: {
          isActive: false,
          isDefaultSalesSource: false,
          isDefaultFulfillmentSource: false,
          isDefaultReplenishmentSource: false,
          updatedById: actorEmployeeId || null,
        },
        include: {
          store: { include: { branch: true } },
          warehouse: { include: { branch: true } },
          approvedBy: true,
        },
      })

      // Security Audit Log
      await tx.securityAuditLog.create({
        data: {
          actorEmployeeId: actorEmployeeId || null,
          eventType: 'STORE_WAREHOUSE_DEACTIVATED',
          targetEntityType: 'STORE_WAREHOUSE',
          targetEntityId: res.id,
          newValues: { isActive: false },
          reason: 'Store-warehouse assignment deactivated',
        },
      })

      return res
    })

    return this.mapToAssignmentDTO(deactivated)
  }

  /**
   * Retrieve all warehouse assignments for a store
   */
  static async getStoreWarehouses(storeId: string): Promise<StoreWarehouseAssignmentDTO[]> {
    const records = await prisma.storeWarehouse.findMany({
      where: { storeId },
      include: {
        store: { include: { branch: true } },
        warehouse: { include: { branch: true } },
        approvedBy: true,
      },
      orderBy: [{ isDefaultSalesSource: 'desc' }, { priority: 'asc' }],
    })

    return records.map((r) => this.mapToAssignmentDTO(r))
  }

  /**
   * Atomically promote / switch default operational sources (User Story 3)
   */
  static async setDefaultSources(
    input: SetDefaultSourcesInput,
    actorEmployeeId?: bigint
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      // 1. Promote Default Sales Warehouse
      if (input.defaultSalesWarehouseId) {
        const whId = BigInt(input.defaultSalesWarehouseId)
        const target = await tx.storeWarehouse.findUnique({
          where: {
            storeId_warehouseId: { storeId: input.storeId, warehouseId: whId },
          },
        })

        if (!target) {
          throw new Error('Target warehouse is not assigned to this store')
        }
        if (!target.canSell) {
          throw new Error('Default sales warehouse must have "canSell" capability enabled')
        }
        if (target.approvalStatus !== 'APPROVED') {
          throw new Error('Default sales warehouse must be approved')
        }
        if (!target.isActive) {
          throw new Error('Cannot designate an inactive warehouse assignment as default')
        }

        // Atomically clear current default sales source for this store
        await tx.storeWarehouse.updateMany({
          where: { storeId: input.storeId, isDefaultSalesSource: true },
          data: { isDefaultSalesSource: false },
        })

        // Promote new default sales source
        await tx.storeWarehouse.update({
          where: { id: target.id },
          data: { isDefaultSalesSource: true, updatedById: actorEmployeeId || null },
        })
      }

      // 2. Promote Default Fulfillment Warehouse
      if (input.defaultFulfillmentWarehouseId) {
        const whId = BigInt(input.defaultFulfillmentWarehouseId)
        const target = await tx.storeWarehouse.findUnique({
          where: {
            storeId_warehouseId: { storeId: input.storeId, warehouseId: whId },
          },
        })

        if (!target || !target.canFulfill || target.approvalStatus !== 'APPROVED' || !target.isActive) {
          throw new Error('Default fulfillment warehouse must be approved, active, and canFulfill=true')
        }

        await tx.storeWarehouse.updateMany({
          where: { storeId: input.storeId, isDefaultFulfillmentSource: true },
          data: { isDefaultFulfillmentSource: false },
        })

        await tx.storeWarehouse.update({
          where: { id: target.id },
          data: { isDefaultFulfillmentSource: true, updatedById: actorEmployeeId || null },
        })
      }

      // 3. Promote Default Replenishment Warehouse
      if (input.defaultReplenishmentWarehouseId) {
        const whId = BigInt(input.defaultReplenishmentWarehouseId)
        const target = await tx.storeWarehouse.findUnique({
          where: {
            storeId_warehouseId: { storeId: input.storeId, warehouseId: whId },
          },
        })

        if (!target || !target.canReplenish || target.approvalStatus !== 'APPROVED' || !target.isActive) {
          throw new Error('Default replenishment warehouse must be approved, active, and canReplenish=true')
        }

        await tx.storeWarehouse.updateMany({
          where: { storeId: input.storeId, isDefaultReplenishmentSource: true },
          data: { isDefaultReplenishmentSource: false },
        })

        await tx.storeWarehouse.update({
          where: { id: target.id },
          data: { isDefaultReplenishmentSource: true, updatedById: actorEmployeeId || null },
        })
      }

      // 4. Security Audit Log
      await tx.securityAuditLog.create({
        data: {
          actorEmployeeId: actorEmployeeId || null,
          eventType: 'STORE_DEFAULT_SOURCES_CHANGED',
          targetEntityType: 'STORE',
          targetEntityId: input.storeId,
          newValues: input as unknown as Prisma.InputJsonValue,
          reason: 'Default operational supply sources promoted',
        },
      })
    })
  }

  /**
   * Review assignment request (User Story 4) with anti-self-approval enforcement
   */
  static async reviewAssignment(
    input: ReviewAssignmentInput,
    reviewerEmployeeId: bigint
  ): Promise<StoreWarehouseAssignmentDTO> {
    const assignment = await prisma.storeWarehouse.findUnique({
      where: { id: input.assignmentId },
      include: {
        store: { include: { branch: true } },
        warehouse: { include: { branch: true } },
      },
    })
    if (!assignment) {
      throw new Error(`Assignment with ID ${input.assignmentId} not found`)
    }

    // Anti-self-approval check: requester cannot approve their own assignment
    if (
      input.action === 'APPROVE' &&
      assignment.createdById &&
      assignment.createdById === reviewerEmployeeId
    ) {
      throw new Error('Anti-Self-Approval Policy: Requester cannot approve their own warehouse assignment')
    }

    if (input.action === 'REJECT' && !input.rejectionReason?.trim()) {
      throw new Error('A formal rejection reason is required when denying an assignment')
    }

    const reviewed = await prisma.$transaction(async (tx) => {
      const res = await tx.storeWarehouse.update({
        where: { id: input.assignmentId },
        data: {
          approvalStatus: input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          approvedById: reviewerEmployeeId,
          approvedAt: new Date(),
          rejectionReason: input.action === 'REJECT' ? input.rejectionReason?.trim() : null,
          updatedById: reviewerEmployeeId,
        },
        include: {
          store: { include: { branch: true } },
          warehouse: { include: { branch: true } },
          approvedBy: true,
        },
      })

      // Security Audit Log
      await tx.securityAuditLog.create({
        data: {
          actorEmployeeId: reviewerEmployeeId,
          eventType:
            input.action === 'APPROVE'
              ? 'STORE_ASSIGNMENT_APPROVED'
              : 'STORE_ASSIGNMENT_REJECTED',
          targetEntityType: 'STORE_WAREHOUSE',
          targetEntityId: res.id,
          newValues: {
            approvalStatus: res.approvalStatus,
            rejectionReason: res.rejectionReason,
          },
          reason: `Warehouse assignment ${input.action.toLowerCase()}d by manager`,
        },
      })

      return res
    })

    return this.mapToAssignmentDTO(reviewed)
  }

  /**
   * Get pending assignments awaiting cross-branch approval
   */
  static async getPendingApprovals(): Promise<StoreWarehouseAssignmentDTO[]> {
    const pending = await prisma.storeWarehouse.findMany({
      where: { approvalStatus: 'PENDING', isActive: true },
      include: {
        store: { include: { branch: true } },
        warehouse: { include: { branch: true } },
        approvedBy: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    return pending.map((r) => this.mapToAssignmentDTO(r))
  }

  /**
   * Map raw StoreWarehouse entity to StoreWarehouseAssignmentDTO
   */
  private static mapToAssignmentDTO(
    item: Prisma.StoreWarehouseGetPayload<{
      include: {
        store: { include: { branch: true } }
        warehouse: { include: { branch: true } }
        approvedBy: true
      }
    }>
  ): StoreWarehouseAssignmentDTO {
    return {
      id: item.id,
      storeId: item.storeId,
      storeCode: item.store?.storeCode,
      storeName: item.store?.name,
      warehouseId: item.warehouseId.toString(),
      warehouseCode: item.warehouse.warehouseCode,
      warehouseName: item.warehouse.name,
      isCentral: item.warehouse.isCentral,
      branchId: item.warehouse.branchId.toString(),
      branchName: item.warehouse.branch.name,
      canSell: item.canSell,
      canFulfill: item.canFulfill,
      canReplenish: item.canReplenish,
      canReceiveReturns: item.canReceiveReturns,
      isDefaultSalesSource: item.isDefaultSalesSource,
      isDefaultFulfillmentSource: item.isDefaultFulfillmentSource,
      isDefaultReplenishmentSource: item.isDefaultReplenishmentSource,
      priority: item.priority,
      approvalStatus: item.approvalStatus,
      approvedById: item.approvedById ? item.approvedById.toString() : null,
      approvedByName: item.approvedBy
        ? `${item.approvedBy.firstName} ${item.approvedBy.lastName}`.trim()
        : null,
      approvedAt: item.approvedAt ? item.approvedAt.toISOString() : null,
      rejectionReason: item.rejectionReason,
      effectiveFrom: item.effectiveFrom.toISOString(),
      effectiveTo: item.effectiveTo ? item.effectiveTo.toISOString() : null,
      isActive: item.isActive,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    }
  }
}
