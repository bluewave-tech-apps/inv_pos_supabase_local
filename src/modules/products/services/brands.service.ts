import { prisma } from '@/lib/db/prisma'
import type { CreateBrandInput, UpdateBrandInput } from '../schemas/brand.schema'
import type { BrandDto } from '../types/products.types'

export class BrandsService {
  /**
   * Create brand
   */
  static async createBrand(companyId: bigint, input: CreateBrandInput): Promise<BrandDto> {
    const brand = await prisma.brand.create({
      data: {
        companyId,
        code: input.code.trim().toUpperCase(),
        name: input.name.trim(),
        nameAr: input.nameAr?.trim() || null,
        description: input.description?.trim() || null,
        logoUrl: input.logoUrl || null,
        website: input.website || null,
        isActive: input.isActive ?? true,
      },
    })

    return {
      id: brand.id.toString(),
      companyId: brand.companyId.toString(),
      code: brand.code,
      name: brand.name,
      nameAr: brand.nameAr,
      description: brand.description,
      logoUrl: brand.logoUrl,
      website: brand.website,
      isActive: brand.isActive,
      productCount: 0,
      createdAt: brand.createdAt.toISOString(),
      updatedAt: brand.updatedAt.toISOString(),
    }
  }

  /**
   * Update brand
   */
  static async updateBrand(companyId: bigint, input: UpdateBrandInput): Promise<BrandDto> {
    const brandId = BigInt(input.id)
    const existing = await prisma.brand.findUnique({
      where: { id: brandId },
    })

    if (!existing || existing.companyId !== companyId || existing.deletedAt !== null) {
      throw new Error(`Brand ID ${input.id} not found`)
    }

    const updated = await prisma.brand.update({
      where: { id: brandId },
      data: {
        code: input.code ? input.code.trim().toUpperCase() : undefined,
        name: input.name ? input.name.trim() : undefined,
        nameAr: input.nameAr !== undefined ? input.nameAr?.trim() || null : undefined,
        description: input.description !== undefined ? input.description?.trim() || null : undefined,
        logoUrl: input.logoUrl !== undefined ? input.logoUrl || null : undefined,
        website: input.website !== undefined ? input.website || null : undefined,
        isActive: input.isActive !== undefined ? input.isActive : undefined,
      },
      include: {
        _count: {
          select: { products: { where: { deletedAt: null } } },
        },
      },
    })

    return {
      id: updated.id.toString(),
      companyId: updated.companyId.toString(),
      code: updated.code,
      name: updated.name,
      nameAr: updated.nameAr,
      description: updated.description,
      logoUrl: updated.logoUrl,
      website: updated.website,
      isActive: updated.isActive,
      productCount: updated._count.products,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    }
  }

  /**
   * List brands for company
   */
  static async listBrands(companyId: bigint, includeInactive = false): Promise<BrandDto[]> {
    const brands = await prisma.brand.findMany({
      where: {
        companyId,
        deletedAt: null,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        _count: {
          select: { products: { where: { deletedAt: null } } },
        },
      },
      orderBy: { name: 'asc' },
    })

    return brands.map((b) => ({
      id: b.id.toString(),
      companyId: b.companyId.toString(),
      code: b.code,
      name: b.name,
      nameAr: b.nameAr,
      description: b.description,
      logoUrl: b.logoUrl,
      website: b.website,
      isActive: b.isActive,
      productCount: b._count.products,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    }))
  }

  /**
   * Delete brand
   */
  static async deleteBrand(companyId: bigint, id: string): Promise<{ success: boolean; message: string }> {
    const brandId = BigInt(id)
    const existing = await prisma.brand.findUnique({
      where: { id: brandId },
    })

    if (!existing || existing.companyId !== companyId || existing.deletedAt !== null) {
      throw new Error(`Brand ID ${id} not found`)
    }

    const productCount = await prisma.product.count({
      where: { brandId, deletedAt: null },
    })
    if (productCount > 0) {
      throw new Error(`Cannot delete brand assigned to ${productCount} active products. Reassign products first.`)
    }

    await prisma.brand.update({
      where: { id: brandId },
      data: {
        deletedAt: new Date(),
        isActive: false,
      },
    })

    return { success: true, message: 'Brand deleted successfully' }
  }
}

