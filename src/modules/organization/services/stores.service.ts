/**
 * Store Management Core Business Service
 * Feature: 005-store-warehouse-assignment
 */

import { prisma } from '@/lib/db/prisma'
import { Prisma } from '@/generated/prisma/client'
import type {
  CreateStoreInput,
  UpdateStoreInput,
  StoreFilterInput,
  StoreSummaryDTO,
  StoreDetailDTO,
  PaginatedStoresDTO,
} from '../types/store.types'

export class StoresService {
  /**
   * Create a new store bound to an active branch
   */
  static async createStore(
    input: CreateStoreInput,
    actorEmployeeId?: bigint
  ): Promise<StoreSummaryDTO> {
    const branchBigInt = BigInt(input.branchId)

    // 1. Verify branch exists and is active
    const branch = await prisma.branch.findUnique({
      where: { id: branchBigInt },
    })

    if (!branch) {
      throw new Error(`Branch with ID ${input.branchId} not found`)
    }

    if (!branch.isActive) {
      throw new Error('Cannot create store under inactive branch')
    }

    // 2. Check store code uniqueness within this branch
    const existingCode = await prisma.store.findUnique({
      where: {
        branchId_storeCode: {
          branchId: branchBigInt,
          storeCode: input.storeCode.trim(),
        },
      },
    })

    if (existingCode) {
      throw new Error(`Store with code "${input.storeCode}" already exists in this branch`)
    }

    // 3. Verify currency exists and is active
    const currency = await prisma.currency.findUnique({
      where: { id: input.currencyId },
    })
    if (!currency || !currency.isActive) {
      throw new Error(`Active currency with ID ${input.currencyId} not found`)
    }

    // 4. Verify address if provided
    let addressBigInt: bigint | undefined = undefined
    if (input.addressId) {
      addressBigInt = BigInt(input.addressId)
      const address = await prisma.address.findUnique({
        where: { id: addressBigInt },
      })
      if (!address) {
        throw new Error(`Address with ID ${input.addressId} not found`)
      }
    }

    // 5. Execute creation within transaction (handling isDefault clearing)
    const store = await prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.store.updateMany({
          where: { branchId: branchBigInt, isDefault: true },
          data: { isDefault: false },
        })
      }

      const created = await tx.store.create({
        data: {
          branchId: branchBigInt,
          storeCode: input.storeCode.trim(),
          name: input.name.trim(),
          storeType: input.storeType || 'RETAIL',
          description: input.description?.trim() || null,
          addressId: addressBigInt || null,
          phone: input.phone?.trim() || null,
          email: input.email?.trim() || null,
          currencyId: input.currencyId,
          allowPosSales: input.allowPosSales ?? true,
          allowOnlineOrders: input.allowOnlineOrders ?? false,
          allowReturns: input.allowReturns ?? true,
          allowNegativeStock: input.allowNegativeStock ?? false,
          isDefault: input.isDefault ?? false,
          isActive: input.isActive ?? true,
          createdByEmployeeId: actorEmployeeId || null,
        },
        include: {
          branch: true,
          currency: true,
          warehouses: {
            include: { warehouse: true },
          },
        },
      })

      // 6. Security Audit Log
      await tx.securityAuditLog.create({
        data: {
          actorEmployeeId: actorEmployeeId || null,
          eventType: 'STORE_CREATED',
          targetEntityType: 'STORE',
          targetEntityId: created.id,
          newValues: {
            storeId: created.id,
            storeCode: created.storeCode,
            branchId: branchBigInt.toString(),
            name: created.name,
            storeType: created.storeType,
            currencyId: created.currencyId,
          },
          reason: 'Store master record created',
        },
      })

      return created
    })

    return this.mapToSummaryDTO(store)
  }

  /**
   * Update store profile and operational configurations
   */
  static async updateStore(
    id: string,
    input: UpdateStoreInput,
    actorEmployeeId?: bigint
  ): Promise<StoreSummaryDTO> {
    const existing = await prisma.store.findUnique({
      where: { id },
      include: { branch: true },
    })

    if (!existing || existing.deletedAt) {
      throw new Error(`Store with ID ${id} not found`)
    }

    // Address verification if updating addressId
    let addressBigInt: bigint | null | undefined = undefined
    if (input.addressId !== undefined) {
      if (input.addressId) {
        addressBigInt = BigInt(input.addressId)
        const address = await prisma.address.findUnique({
          where: { id: addressBigInt },
        })
        if (!address) {
          throw new Error(`Address with ID ${input.addressId} not found`)
        }
      } else {
        addressBigInt = null
      }
    }

    // Currency verification if updating currencyId
    if (input.currencyId !== undefined) {
      const currency = await prisma.currency.findUnique({
        where: { id: input.currencyId },
      })
      if (!currency || !currency.isActive) {
        throw new Error(`Active currency with ID ${input.currencyId} not found`)
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.store.updateMany({
          where: { branchId: existing.branchId, isDefault: true, id: { not: id } },
          data: { isDefault: false },
        })
      }

      const store = await tx.store.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.storeType !== undefined ? { storeType: input.storeType } : {}),
          ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
          ...(addressBigInt !== undefined ? { addressId: addressBigInt } : {}),
          ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
          ...(input.email !== undefined ? { email: input.email?.trim() || null } : {}),
          ...(input.currencyId !== undefined ? { currencyId: input.currencyId } : {}),
          ...(input.allowPosSales !== undefined ? { allowPosSales: input.allowPosSales } : {}),
          ...(input.allowOnlineOrders !== undefined ? { allowOnlineOrders: input.allowOnlineOrders } : {}),
          ...(input.allowReturns !== undefined ? { allowReturns: input.allowReturns } : {}),
          ...(input.allowNegativeStock !== undefined ? { allowNegativeStock: input.allowNegativeStock } : {}),
          ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedByEmployeeId: actorEmployeeId || null,
        },
        include: {
          branch: true,
          currency: true,
          warehouses: {
            include: { warehouse: true },
          },
        },
      })

      // Security Audit Log
      await tx.securityAuditLog.create({
        data: {
          actorEmployeeId: actorEmployeeId || null,
          eventType: 'STORE_UPDATED',
          targetEntityType: 'STORE',
          targetEntityId: store.id,
          oldValues: {
            name: existing.name,
            storeType: existing.storeType,
            description: existing.description,
            allowPosSales: existing.allowPosSales,
            allowOnlineOrders: existing.allowOnlineOrders,
            allowReturns: existing.allowReturns,
            allowNegativeStock: existing.allowNegativeStock,
            isDefault: existing.isDefault,
            isActive: existing.isActive,
          },
          newValues: input as unknown as Prisma.InputJsonValue,
          reason: 'Store master record updated',
        },
      })

      return store
    })

    return this.mapToSummaryDTO(updated)
  }

  /**
   * Paginated list and filter stores
   */
  static async getStores(filter: StoreFilterInput = {}): Promise<PaginatedStoresDTO> {
    const page = Math.max(1, filter.page || 1)
    const pageSize = Math.min(100, Math.max(1, filter.pageSize || 20))
    const skip = (page - 1) * pageSize

    const where: Prisma.StoreWhereInput = {
      deletedAt: null,
    }

    if (filter.branchId) {
      where.branchId = BigInt(filter.branchId)
    }

    if (filter.storeType) {
      where.storeType = filter.storeType
    }

    if (filter.isActive !== undefined) {
      where.isActive = filter.isActive
    }

    if (filter.search) {
      const q = filter.search.trim()
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { storeCode: { contains: q, mode: 'insensitive' } },
      ]
    }

    let orderBy: Prisma.StoreOrderByWithRelationInput = { storeCode: 'asc' }
    if (filter.sortBy === 'name') {
      orderBy = { name: filter.sortOrder || 'asc' }
    } else if (filter.sortBy === 'createdAt') {
      orderBy = { createdAt: filter.sortOrder || 'desc' }
    } else if (filter.sortBy === 'branch') {
      orderBy = { branch: { name: filter.sortOrder || 'asc' } }
    } else {
      orderBy = { storeCode: filter.sortOrder || 'asc' }
    }

    const [items, total] = await Promise.all([
      prisma.store.findMany({
        where,
        skip,
        take: pageSize,
        orderBy,
        include: {
          branch: true,
          currency: true,
          warehouses: {
            where: { isActive: true },
            include: { warehouse: true },
          },
        },
      }),
      prisma.store.count({ where }),
    ])

    return {
      items: items.map((s) => this.mapToSummaryDTO(s)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    }
  }

  /**
   * Retrieve store detail by ID including address & assigned warehouses
   */
  static async getStoreById(id: string): Promise<StoreDetailDTO> {
    const store = await prisma.store.findUnique({
      where: { id },
      include: {
        branch: true,
        currency: true,
        address: true,
        warehouses: {
          where: { isActive: true },
          include: { warehouse: true },
          orderBy: { priority: 'asc' },
        },
      },
    })

    if (!store || store.deletedAt) {
      throw new Error(`Store with ID ${id} not found`)
    }

    const summary = this.mapToSummaryDTO(store)

    return {
      ...summary,
      description: store.description,
      address: store.address
        ? {
            id: store.address.id.toString(),
            cityName: store.address.cityName,
            district: store.address.district,
            street: store.address.street,
            buildingNumber: store.address.buildingNumber,
          }
        : null,
      assignedWarehouses: store.warehouses.map((sw) => ({
        id: sw.id,
        warehouseId: sw.warehouseId.toString(),
        warehouseCode: sw.warehouse.warehouseCode,
        warehouseName: sw.warehouse.name,
        isCentral: sw.warehouse.isCentral,
        canSell: sw.canSell,
        canFulfill: sw.canFulfill,
        canReplenish: sw.canReplenish,
        canReceiveReturns: sw.canReceiveReturns,
        isDefaultSalesSource: sw.isDefaultSalesSource,
        isDefaultFulfillmentSource: sw.isDefaultFulfillmentSource,
        isDefaultReplenishmentSource: sw.isDefaultReplenishmentSource,
        priority: sw.priority,
        approvalStatus: sw.approvalStatus,
        isActive: sw.isActive,
      })),
    }
  }

  /**
   * Pre-flight dependency check for store deactivation
   */
  static async validateStoreDeactivation(
    storeId: string
  ): Promise<{ canDeactivate: boolean; blockers: string[] }> {
    const blockers: string[] = []

    // 1. Check for open restaurant tables or orders
    const openOrders = await prisma.order.count({
      where: {
        storeId,
        status: { in: ['PENDING', 'PREPARING', 'READY'] },
      },
    })

    if (openOrders > 0) {
      blockers.push(`Store has ${openOrders} pending/active customer orders in progress`)
    }

    return {
      canDeactivate: blockers.length === 0,
      blockers,
    }
  }

  /**
   * Update store operational status (activation/deactivation) with pre-flight check and audit logging
   */
  static async updateStoreStatus(
    id: string,
    input: { isActive: boolean; reason: string },
    actorEmployeeId?: bigint
  ): Promise<StoreSummaryDTO> {
    const store = await prisma.store.findUnique({
      where: { id },
      include: { branch: true },
    })
    if (!store || store.deletedAt) {
      throw new Error(`Store with ID ${id} not found`)
    }

    if (!input.isActive) {
      const validation = await this.validateStoreDeactivation(id)
      if (!validation.canDeactivate) {
        throw new Error(`Cannot deactivate store: ${validation.blockers.join('; ')}`)
      }
    } else {
      // Cannot reactivate store under inactive branch
      if (!store.branch.isActive) {
        throw new Error(
          `Cannot activate store because parent branch "${store.branch.name}" is inactive`
        )
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.store.update({
        where: { id },
        data: {
          isActive: input.isActive,
          updatedByEmployeeId: actorEmployeeId,
        },
        include: {
          branch: true,
          currency: true,
          warehouses: { include: { warehouse: true } },
        },
      })

      await tx.securityAuditLog.create({
        data: {
          actorEmployeeId: actorEmployeeId || null,
          eventType: input.isActive ? 'STORE_REACTIVATED' : 'STORE_DEACTIVATED',
          targetEntityType: 'STORE',
          targetEntityId: res.id,
          newValues: { isActive: res.isActive },
          reason: input.reason || (input.isActive ? 'Store reactivated' : 'Store deactivated'),
        },
      })

      return res
    })

    return this.mapToSummaryDTO(updated)
  }

  /**
   * Validate store readiness for operational sales transaction (POS / Online) (BR-017, VAL-017)
   */
  static async validateStoreForSales(
    storeId: string,
    channel: 'POS' | 'ONLINE'
  ): Promise<{ isValid: boolean; reason?: string }> {
    const store = await prisma.store.findUnique({
      where: { id: storeId },
      include: {
        branch: true,
        warehouses: {
          where: { isActive: true, canSell: true, approvalStatus: 'APPROVED' },
        },
      },
    })

    if (!store || store.deletedAt) {
      return { isValid: false, reason: 'Store does not exist or has been deleted' }
    }

    if (!store.isActive) {
      return {
        isValid: false,
        reason: `Store "${store.name}" is inactive and cannot process sales transactions`,
      }
    }

    if (!store.branch.isActive) {
      return { isValid: false, reason: `Parent branch "${store.branch.name}" is inactive` }
    }

    if (channel === 'POS' && !store.allowPosSales) {
      return { isValid: false, reason: `Store "${store.name}" does not allow POS sales` }
    }

    if (channel === 'ONLINE' && !store.allowOnlineOrders) {
      return { isValid: false, reason: `Store "${store.name}" does not allow online orders` }
    }

    if (store.warehouses.length === 0) {
      return {
        isValid: false,
        reason: `Store "${store.name}" has no approved sellable warehouse routing configured`,
      }
    }

    return { isValid: true }
  }

  /**
   * Helper query for sellable warehouses linked to a store (ordered by priority)
   */
  static async getSellableWarehousesForStore(storeId: string) {
    const assignments = await prisma.storeWarehouse.findMany({
      where: {
        storeId,
        isActive: true,
        canSell: true,
        approvalStatus: 'APPROVED',
      },
      include: {
        warehouse: true,
      },
      orderBy: [
        { isDefaultSalesSource: 'desc' },
        { priority: 'asc' },
      ],
    })

    return assignments.map((a) => ({
      warehouseId: a.warehouseId.toString(),
      warehouseCode: a.warehouse.warehouseCode,
      name: a.warehouse.name,
      isCentral: a.warehouse.isCentral,
      isDefaultSalesSource: a.isDefaultSalesSource,
      priority: a.priority,
    }))
  }

  /**
   * Helper query for store security audit history
   */
  static async getStoreAuditHistory(storeId: string, limit = 100) {
    const assignments = await prisma.storeWarehouse.findMany({
      where: { storeId },
      select: { id: true },
    })
    const assignmentIds = assignments.map((a) => a.id)

    return prisma.securityAuditLog.findMany({
      where: {
        OR: [
          { targetEntityType: 'STORE', targetEntityId: storeId },
          { targetEntityType: 'STORE_WAREHOUSE', targetEntityId: { in: assignmentIds } },
        ],
      },
      include: {
        actorEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    })
  }

  /**
   * Map raw Store entity to StoreSummaryDTO
   */
  private static mapToSummaryDTO(
    store: Prisma.StoreGetPayload<{
      include: {
        branch: true
        currency: true
        warehouses: { include: { warehouse: true } }
      }
    }>
  ): StoreSummaryDTO {
    const defaultSalesWh = store.warehouses.find(
      (w) => w.isDefaultSalesSource && w.isActive
    )

    return {
      id: store.id,
      branchId: store.branchId.toString(),
      branchCode: store.branch.branchCode,
      branchName: store.branch.name,
      storeCode: store.storeCode,
      name: store.name,
      storeType: store.storeType,
      description: store.description,
      phone: store.phone,
      email: store.email,
      currencyId: store.currencyId,
      currencyCode: store.currency.code,
      allowPosSales: store.allowPosSales,
      allowOnlineOrders: store.allowOnlineOrders,
      allowReturns: store.allowReturns,
      allowNegativeStock: store.allowNegativeStock,
      isDefault: store.isDefault,
      isActive: store.isActive,
      assignedWarehousesCount: store.warehouses.filter((w) => w.isActive).length,
      defaultSalesWarehouseName: defaultSalesWh ? defaultSalesWh.warehouse.name : null,
      createdAt: store.createdAt.toISOString(),
      updatedAt: store.updatedAt.toISOString(),
    }
  }
}
