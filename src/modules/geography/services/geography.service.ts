import { prisma } from '@/lib/db/prisma'
import {
  CreateCountryInput,
  CreateRegionInput,
  CreateAddressInput,
  AssignEntityAddressInput,
} from '../schemas/geography.schema'
import { RegionTreeNode } from '../types/geography.types'

export class GeographyService {
  /**
   * Create standard country
   */
  static async createCountry(input: CreateCountryInput) {
    return prisma.country.create({
      data: input,
    })
  }

  /**
   * List countries
   */
  static async listCountries(isActive: boolean = true) {
    return prisma.country.findMany({
      where: { isActive },
      orderBy: { name: 'asc' },
    })
  }

  /**
   * Create Region with parent validation (ensuring same country)
   */
  static async createRegion(input: CreateRegionInput) {
    if (input.parentRegionId) {
      const parent = await prisma.region.findUnique({
        where: { id: input.parentRegionId },
      })
      if (!parent) {
        throw new Error(`Parent region ${input.parentRegionId} not found`)
      }
      if (parent.countryId !== input.countryId) {
        throw new Error('Parent region must belong to the identical country')
      }
    }

    return prisma.region.create({
      data: {
        countryId: input.countryId,
        parentRegionId: input.parentRegionId,
        code: input.code,
        name: input.name,
        regionType: input.regionType,
        isActive: input.isActive,
      },
    })
  }

  /**
   * Retrieve hierarchical region tree for a country
   */
  static async getRegionTree(countryId: number): Promise<RegionTreeNode[]> {
    const regions = await prisma.region.findMany({
      where: { countryId },
      orderBy: { name: 'asc' },
    })

    const regionMap = new Map<string, RegionTreeNode>()
    const rootNodes: RegionTreeNode[] = []

    for (const r of regions) {
      regionMap.set(r.id.toString(), {
        id: r.id.toString(),
        countryId: r.countryId,
        parentRegionId: r.parentRegionId?.toString() ?? null,
        code: r.code,
        name: r.name,
        regionType: r.regionType,
        isActive: r.isActive,
        children: [],
      })
    }

    for (const node of regionMap.values()) {
      if (node.parentRegionId && regionMap.has(node.parentRegionId)) {
        regionMap.get(node.parentRegionId)!.children.push(node)
      } else {
        rootNodes.push(node)
      }
    }

    return rootNodes
  }

  /**
   * Create normalized Address with geographic consistency check
   */
  static async createAddress(input: CreateAddressInput) {
    if (input.regionId) {
      const region = await prisma.region.findUnique({
        where: { id: input.regionId },
      })
      if (!region) {
        throw new Error(`Region ID ${input.regionId} not found`)
      }
      if (region.countryId !== input.countryId) {
        throw new Error('Selected region does not belong to the selected country')
      }
    }

    return prisma.address.create({
      data: {
        countryId: input.countryId,
        regionId: input.regionId,
        cityName: input.cityName,
        district: input.district,
        street: input.street,
        buildingNumber: input.buildingNumber,
        floorNumber: input.floorNumber,
        apartmentNumber: input.apartmentNumber,
        postalCode: input.postalCode,
        latitude: input.latitude,
        longitude: input.longitude,
        additionalInformation: input.additionalInformation,
      },
    })
  }

  /**
   * Link address to branch with single primary address per type
   */
  static async assignBranchAddress(input: AssignEntityAddressInput) {
    return prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.branchAddress.updateMany({
          where: {
            branchId: input.entityId,
            addressTypeId: input.addressTypeId,
            isPrimary: true,
          },
          data: { isPrimary: false },
        })
      }

      return tx.branchAddress.upsert({
        where: {
          branchId_addressId_addressTypeId: {
            branchId: input.entityId,
            addressId: input.addressId,
            addressTypeId: input.addressTypeId,
          },
        },
        update: { isPrimary: input.isPrimary },
        create: {
          branchId: input.entityId,
          addressId: input.addressId,
          addressTypeId: input.addressTypeId,
          isPrimary: input.isPrimary,
        },
      })
    })
  }

  /**
   * Link address to warehouse with single primary address per type
   */
  static async assignWarehouseAddress(input: AssignEntityAddressInput) {
    return prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.warehouseAddress.updateMany({
          where: {
            warehouseId: input.entityId,
            addressTypeId: input.addressTypeId,
            isPrimary: true,
          },
          data: { isPrimary: false },
        })
      }

      return tx.warehouseAddress.upsert({
        where: {
          warehouseId_addressId_addressTypeId: {
            warehouseId: input.entityId,
            addressId: input.addressId,
            addressTypeId: input.addressTypeId,
          },
        },
        update: { isPrimary: input.isPrimary },
        create: {
          warehouseId: input.entityId,
          addressId: input.addressId,
          addressTypeId: input.addressTypeId,
          isPrimary: input.isPrimary,
        },
      })
    })
  }

  /**
   * List Address Types
   */
  static async listAddressTypes(isActive?: boolean) {
    return prisma.addressType.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: 'asc' },
    })
  }

  /**
   * Create Address Type
   */
  static async createAddressType(input: { code: string; name: string; description?: string | null; isActive?: boolean }) {
    return prisma.addressType.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * List Addresses with relation labels
   */
  static async listAddresses() {
    const addresses = await prisma.address.findMany({
      include: {
        country: true,
        region: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    return addresses.map((addr) => ({
      id: addr.id.toString(),
      countryId: addr.countryId,
      countryName: addr.country.name,
      countryCode: addr.country.iso2,
      regionId: addr.regionId?.toString() ?? null,
      regionName: addr.region?.name ?? null,
      cityName: addr.cityName,
      district: addr.district,
      street: addr.street,
      buildingNumber: addr.buildingNumber,
      floorNumber: addr.floorNumber,
      apartmentNumber: addr.apartmentNumber,
      postalCode: addr.postalCode,
      latitude: addr.latitude ? Number(addr.latitude) : null,
      longitude: addr.longitude ? Number(addr.longitude) : null,
      additionalInformation: addr.additionalInformation,
      createdAt: addr.createdAt.toISOString(),
      updatedAt: addr.updatedAt.toISOString(),
    }))
  }
}

