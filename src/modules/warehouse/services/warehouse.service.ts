import { prisma } from '@/lib/db/prisma'
import {
  CreateWarehouseInput,
  UpdateWarehouseStatusInput,
  CreateWarehouseZoneInput,
  CreateWarehouseLocationInput,
  ConfigureStorageConditionInput,
} from '../schemas/warehouse.schema'
import { WarehouseLocationTreeNode } from '../types/warehouse.types'

export class WarehouseService {
  /**
   * Create physical warehouse
   */
  static async createWarehouse(input: CreateWarehouseInput) {
    const branch = await prisma.branch.findUnique({
      where: { id: input.branchId },
    })
    if (!branch || !branch.isActive) {
      throw new Error(`Branch ID ${input.branchId} is invalid or inactive`)
    }

    return prisma.warehouse.create({
      data: {
        branchId: input.branchId,
        warehouseTypeId: input.warehouseTypeId,
        warehouseStatusId: input.warehouseStatusId,
        warehouseCode: input.warehouseCode,
        name: input.name,
        description: input.description,
        allowNegativeStock: input.allowNegativeStock ?? false,
      },
    })
  }

  /**
   * Update warehouse operational status
   */
  static async updateWarehouseStatus(input: UpdateWarehouseStatusInput) {
    const status = await prisma.warehouseStatus.findUnique({
      where: { id: input.warehouseStatusId },
    })
    if (!status || !status.isActive) {
      throw new Error(`Warehouse status ID ${input.warehouseStatusId} not found or inactive`)
    }

    return prisma.warehouse.update({
      where: { id: input.warehouseId },
      data: { warehouseStatusId: input.warehouseStatusId },
    })
  }

  /**
   * Create functional zone within warehouse
   */
  static async createWarehouseZone(input: CreateWarehouseZoneInput) {
    const warehouse = await prisma.warehouse.findUnique({
      where: { id: input.warehouseId },
    })
    if (!warehouse) {
      throw new Error(`Warehouse ID ${input.warehouseId} not found`)
    }

    return prisma.warehouseZone.create({
      data: {
        warehouseId: input.warehouseId,
        zoneTypeId: input.zoneTypeId,
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * Create hierarchical warehouse location with boundary verification
   */
  static async createWarehouseLocation(input: CreateWarehouseLocationInput) {
    if (input.parentLocationId) {
      const parent = await prisma.warehouseLocation.findUnique({
        where: { id: input.parentLocationId },
      })
      if (!parent) {
        throw new Error(`Parent location ID ${input.parentLocationId} not found`)
      }
      if (parent.warehouseId !== input.warehouseId) {
        throw new Error('Parent location must belong to the identical warehouse')
      }
    }

    if (input.zoneId) {
      const zone = await prisma.warehouseZone.findUnique({
        where: { id: input.zoneId },
      })
      if (!zone) {
        throw new Error(`Warehouse zone ID ${input.zoneId} not found`)
      }
      if (zone.warehouseId !== input.warehouseId) {
        throw new Error('Zone must belong to the identical warehouse')
      }
    }

    return prisma.warehouseLocation.create({
      data: {
        warehouseId: input.warehouseId,
        zoneId: input.zoneId,
        parentLocationId: input.parentLocationId,
        locationTypeId: input.locationTypeId,
        locationCode: input.locationCode,
        name: input.name,
        maxWeight: input.maxWeight != null ? input.maxWeight.toString() : null,
        maxVolume: input.maxVolume != null ? input.maxVolume.toString() : null,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * Retrieve location hierarchy tree for a warehouse
   */
  static async getLocationTree(
    warehouseId: bigint | string,
    zoneId?: bigint | string
  ): Promise<WarehouseLocationTreeNode[]> {
    const whereClause: { warehouseId: bigint; zoneId?: bigint } = {
      warehouseId: BigInt(warehouseId),
    }
    if (zoneId) {
      whereClause.zoneId = BigInt(zoneId)
    }

    const locations = await prisma.warehouseLocation.findMany({
      where: whereClause,
      orderBy: { locationCode: 'asc' },
    })

    const locMap = new Map<string, WarehouseLocationTreeNode>()
    const rootNodes: WarehouseLocationTreeNode[] = []

    for (const loc of locations) {
      locMap.set(loc.id.toString(), {
        id: loc.id.toString(),
        warehouseId: loc.warehouseId.toString(),
        zoneId: loc.zoneId?.toString() ?? null,
        parentLocationId: loc.parentLocationId?.toString() ?? null,
        locationTypeId: loc.locationTypeId,
        locationCode: loc.locationCode,
        name: loc.name,
        maxWeight: loc.maxWeight ? Number(loc.maxWeight) : null,
        maxVolume: loc.maxVolume ? Number(loc.maxVolume) : null,
        isActive: loc.isActive,
        createdAt: loc.createdAt.toISOString(),
        updatedAt: loc.updatedAt.toISOString(),
        children: [],
      })
    }

    for (const node of locMap.values()) {
      if (node.parentLocationId && locMap.has(node.parentLocationId)) {
        locMap.get(node.parentLocationId)!.children.push(node)
      } else {
        rootNodes.push(node)
      }
    }

    return rootNodes
  }

  /**
   * Configure warehouse storage condition limits
   */
  static async configureStorageCondition(input: ConfigureStorageConditionInput) {
    return prisma.warehouseStorageCondition.upsert({
      where: {
        warehouseId_storageConditionId: {
          warehouseId: input.warehouseId,
          storageConditionId: input.storageConditionId,
        },
      },
      update: {
        minTemperature: input.minTemperature != null ? input.minTemperature.toString() : null,
        maxTemperature: input.maxTemperature != null ? input.maxTemperature.toString() : null,
        minHumidity: input.minHumidity != null ? input.minHumidity.toString() : null,
        maxHumidity: input.maxHumidity != null ? input.maxHumidity.toString() : null,
        notes: input.notes,
      },
      create: {
        warehouseId: input.warehouseId,
        storageConditionId: input.storageConditionId,
        minTemperature: input.minTemperature != null ? input.minTemperature.toString() : null,
        maxTemperature: input.maxTemperature != null ? input.maxTemperature.toString() : null,
        minHumidity: input.minHumidity != null ? input.minHumidity.toString() : null,
        maxHumidity: input.maxHumidity != null ? input.maxHumidity.toString() : null,
        notes: input.notes,
      },
    })
  }

  /**
   * List Warehouse Types
   */
  static async listWarehouseTypes(isActive?: boolean) {
    return prisma.warehouseType.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: 'asc' },
    })
  }

  static async createWarehouseType(input: { code: string; name: string; description?: string | null; isActive?: boolean }) {
    return prisma.warehouseType.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * List Warehouse Statuses
   */
  static async listWarehouseStatuses() {
    return prisma.warehouseStatus.findMany({
      orderBy: { id: 'asc' },
    })
  }

  static async createWarehouseStatus(input: { code: string; name: string; isActive?: boolean }) {
    return prisma.warehouseStatus.create({
      data: {
        code: input.code,
        name: input.name,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * List Warehouses with branch & status info
   */
  static async listWarehouses(branchId?: string | bigint) {
    const warehouses = await prisma.warehouse.findMany({
      where: branchId ? { branchId: BigInt(branchId) } : undefined,
      include: {
        branch: true,
        warehouseType: true,
        warehouseStatus: true,
      },
      orderBy: { name: 'asc' },
    })

    return warehouses.map((w) => ({
      id: w.id.toString(),
      branchId: w.branchId.toString(),
      branchName: w.branch?.name ?? 'Branch',
      warehouseCode: w.warehouseCode,
      name: w.name,
      description: w.description,
      warehouseTypeId: w.warehouseTypeId,
      warehouseTypeName: w.warehouseType?.name ?? 'Type',
      warehouseStatusId: w.warehouseStatusId,
      warehouseStatusName: w.warehouseStatus?.name ?? 'Status',
      isOperational: w.warehouseStatus?.isActive ?? true,
      allowNegativeStock: w.allowNegativeStock,
      createdAt: w.createdAt.toISOString(),
      updatedAt: w.updatedAt.toISOString(),
    }))
  }

  /**
   * List Zone Types
   */
  static async listZoneTypes(isActive?: boolean) {
    return prisma.warehouseZoneType.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: 'asc' },
    })
  }

  static async createZoneType(input: { code: string; name: string; description?: string | null; isActive?: boolean }) {
    return prisma.warehouseZoneType.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * List Zones
   */
  static async listZones(warehouseId?: string | bigint) {
    const zones = await prisma.warehouseZone.findMany({
      where: warehouseId ? { warehouseId: BigInt(warehouseId) } : undefined,
      include: {
        warehouse: true,
        zoneType: true,
      },
      orderBy: { name: 'asc' },
    })

    return zones.map((z) => ({
      id: z.id.toString(),
      warehouseId: z.warehouseId.toString(),
      warehouseName: z.warehouse?.name ?? 'Warehouse',
      zoneTypeId: z.zoneTypeId,
      zoneTypeName: z.zoneType?.name ?? 'Zone Type',
      code: z.code,
      name: z.name,
      description: z.description,
      isActive: z.isActive,
      createdAt: z.createdAt.toISOString(),
      updatedAt: z.updatedAt.toISOString(),
    }))
  }

  /**
   * List Location Types
   */
  static async listLocationTypes(isActive?: boolean) {
    return prisma.locationType.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: 'asc' },
    })
  }

  static async createLocationType(input: { code: string; name: string; description?: string | null; isActive?: boolean }) {
    return prisma.locationType.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * List Storage Locations
   */
  static async listLocations(warehouseId?: string | bigint) {
    const locations = await prisma.warehouseLocation.findMany({
      where: warehouseId ? { warehouseId: BigInt(warehouseId) } : undefined,
      include: {
        warehouse: true,
        zone: true,
        locationType: true,
        parentLocation: true,
      },
      orderBy: { locationCode: 'asc' },
    })

    return locations.map((loc: any) => ({
      id: loc.id.toString(),
      warehouseId: loc.warehouseId.toString(),
      warehouseName: loc.warehouse?.name ?? 'Warehouse',
      zoneId: loc.zoneId?.toString() ?? null,
      zoneName: loc.zone?.name ?? null,
      parentLocationId: loc.parentLocationId?.toString() ?? null,
      parentLocationCode: loc.parentLocation?.locationCode ?? null,
      locationTypeId: loc.locationTypeId,
      locationTypeName: loc.locationType?.name ?? 'Location Type',
      locationCode: loc.locationCode,
      name: loc.name,
      maxWeight: loc.maxWeight ? Number(loc.maxWeight) : null,
      maxVolume: loc.maxVolume ? Number(loc.maxVolume) : null,
      isActive: loc.isActive,
      createdAt: loc.createdAt.toISOString(),
      updatedAt: loc.updatedAt.toISOString(),
    }))
  }

  /**
   * List Storage Conditions
   */
  static async listStorageConditions(isActive?: boolean) {
    return prisma.storageCondition.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: 'asc' },
    })
  }

  static async createStorageCondition(input: { code: string; name: string; description?: string | null; isActive?: boolean }) {
    return prisma.storageCondition.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * List Warehouse Storage Conditions
   */
  static async listWarehouseStorageConditions(warehouseId: string | bigint) {
    const wscs = await prisma.warehouseStorageCondition.findMany({
      where: { warehouseId: BigInt(warehouseId) },
      include: { storageCondition: true },
    })

    return wscs.map((wsc) => ({
      warehouseId: wsc.warehouseId.toString(),
      storageConditionId: wsc.storageConditionId,
      storageConditionCode: wsc.storageCondition.code,
      storageConditionName: wsc.storageCondition.name,
      minTemperature: wsc.minTemperature ? Number(wsc.minTemperature) : null,
      maxTemperature: wsc.maxTemperature ? Number(wsc.maxTemperature) : null,
      minHumidity: wsc.minHumidity ? Number(wsc.minHumidity) : null,
      maxHumidity: wsc.maxHumidity ? Number(wsc.maxHumidity) : null,
      notes: wsc.notes,
    }))
  }
}
