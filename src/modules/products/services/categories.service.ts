import { prisma } from '@/lib/db/prisma'
import type { CreateCategoryInput, UpdateCategoryInput } from '../schemas/category.schema'
import type { ProductCategoryDto } from '../types/products.types'

export class CategoryCycleError extends Error {
  constructor(message = 'Circular category hierarchy detected') {
    super(message)
    this.name = 'CategoryCycleError'
  }
}

export class CategoryDeleteConstraintError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CategoryDeleteConstraintError'
  }
}

export class CategoriesService {
  /**
   * Recursive check to prevent circular reference in category tree
   */
  static async assertNoHierarchyCycle(categoryId: bigint, targetParentId: bigint): Promise<void> {
    if (categoryId === targetParentId) {
      throw new CategoryCycleError('Category cannot be its own parent')
    }

    let currentParentId: bigint | null = targetParentId
    const visited = new Set<string>([categoryId.toString()])

    while (currentParentId !== null) {
      const parentStr = currentParentId.toString()
      if (visited.has(parentStr)) {
        throw new CategoryCycleError(
          `Circular reference detected: target parent category ID ${targetParentId} is a descendant of category ID ${categoryId}`
        )
      }
      visited.add(parentStr)

      const parentNode: { parentCategoryId: bigint | null } | null = await prisma.productCategory.findUnique({
        where: { id: currentParentId },
        select: { parentCategoryId: true },
      })

      if (!parentNode) {
        break
      }
      currentParentId = parentNode.parentCategoryId
    }
  }

  /**
   * Create category with company tenant isolation and loop prevention
   */
  static async createCategory(companyId: bigint, input: CreateCategoryInput): Promise<ProductCategoryDto> {
    if (input.parentCategoryId) {
      const parentId = BigInt(input.parentCategoryId)
      const parent = await prisma.productCategory.findUnique({
        where: { id: parentId },
      })
      if (!parent || parent.companyId !== companyId || parent.deletedAt !== null) {
        throw new Error(`Parent category ID ${input.parentCategoryId} does not exist in this company`)
      }
    }

    const category = await prisma.productCategory.create({
      data: {
        companyId,
        parentCategoryId: input.parentCategoryId ? BigInt(input.parentCategoryId) : null,
        code: input.code.trim().toUpperCase(),
        name: input.name.trim(),
        nameAr: input.nameAr?.trim() || null,
        description: input.description?.trim() || null,
        imageUrl: input.imageUrl || null,
        sortOrder: input.sortOrder ?? 0,
        isActive: input.isActive ?? true,
      },
      include: {
        parentCategory: { select: { name: true } },
      },
    })

    return {
      id: category.id.toString(),
      companyId: category.companyId.toString(),
      parentCategoryId: category.parentCategoryId?.toString() || null,
      parentCategoryName: category.parentCategory?.name || null,
      code: category.code,
      name: category.name,
      nameAr: category.nameAr,
      description: category.description,
      imageUrl: category.imageUrl,
      sortOrder: category.sortOrder,
      isActive: category.isActive,
      productCount: 0,
      createdAt: category.createdAt.toISOString(),
      updatedAt: category.updatedAt.toISOString(),
    }
  }

  /**
   * Update category with cycle detection
   */
  static async updateCategory(companyId: bigint, input: UpdateCategoryInput): Promise<ProductCategoryDto> {
    const categoryId = BigInt(input.id)
    const existing = await prisma.productCategory.findUnique({
      where: { id: categoryId },
    })

    if (!existing || existing.companyId !== companyId || existing.deletedAt !== null) {
      throw new Error(`Category ID ${input.id} not found`)
    }

    if (input.parentCategoryId !== undefined) {
      if (input.parentCategoryId !== null) {
        const targetParentId = BigInt(input.parentCategoryId)
        await this.assertNoHierarchyCycle(categoryId, targetParentId)
      }
    }

    const updated = await prisma.productCategory.update({
      where: { id: categoryId },
      data: {
        code: input.code ? input.code.trim().toUpperCase() : undefined,
        name: input.name ? input.name.trim() : undefined,
        nameAr: input.nameAr !== undefined ? input.nameAr?.trim() || null : undefined,
        description: input.description !== undefined ? input.description?.trim() || null : undefined,
        parentCategoryId:
          input.parentCategoryId !== undefined
            ? input.parentCategoryId ? BigInt(input.parentCategoryId) : null
            : undefined,
        imageUrl: input.imageUrl !== undefined ? input.imageUrl || null : undefined,
        sortOrder: input.sortOrder !== undefined ? input.sortOrder : undefined,
        isActive: input.isActive !== undefined ? input.isActive : undefined,
      },
      include: {
        parentCategory: { select: { name: true } },
      },
    })

    return {
      id: updated.id.toString(),
      companyId: updated.companyId.toString(),
      parentCategoryId: updated.parentCategoryId?.toString() || null,
      parentCategoryName: updated.parentCategory?.name || null,
      code: updated.code,
      name: updated.name,
      nameAr: updated.nameAr,
      description: updated.description,
      imageUrl: updated.imageUrl,
      sortOrder: updated.sortOrder,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    }
  }

  /**
   * Delete category with protection against orphaned subcategories and products
   */
  static async deleteCategory(companyId: bigint, id: string): Promise<{ success: boolean; message: string }> {
    const categoryId = BigInt(id)

    const existing = await prisma.productCategory.findUnique({
      where: { id: categoryId },
    })
    if (!existing || existing.companyId !== companyId || existing.deletedAt !== null) {
      throw new Error(`Category ID ${id} not found`)
    }

    // Check child categories
    const childCount = await prisma.productCategory.count({
      where: {
        parentCategoryId: categoryId,
        deletedAt: null,
      },
    })
    if (childCount > 0) {
      throw new CategoryDeleteConstraintError(
        `Cannot delete category with ${childCount} active child subcategories. Reassign or delete subcategories first.`
      )
    }

    // Check assigned products
    const productCount = await prisma.product.count({
      where: {
        categoryId,
        deletedAt: null,
      },
    })
    if (productCount > 0) {
      throw new CategoryDeleteConstraintError(
        `Cannot delete category with ${productCount} assigned products. Reassign or delete products first.`
      )
    }

    // Soft delete
    await prisma.productCategory.update({
      where: { id: categoryId },
      data: {
        deletedAt: new Date(),
        isActive: false,
      },
    })

    return { success: true, message: 'Category deleted successfully' }
  }

  /**
   * Retrieve hierarchical category tree
   */
  static async getCategoryTree(companyId: bigint, includeInactive = false): Promise<ProductCategoryDto[]> {
    const categories = await prisma.productCategory.findMany({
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
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    })

    const nodeMap = new Map<string, ProductCategoryDto>()
    const rootNodes: ProductCategoryDto[] = []

    categories.forEach((cat) => {
      const node: ProductCategoryDto = {
        id: cat.id.toString(),
        companyId: cat.companyId.toString(),
        parentCategoryId: cat.parentCategoryId?.toString() || null,
        code: cat.code,
        name: cat.name,
        nameAr: cat.nameAr,
        description: cat.description,
        imageUrl: cat.imageUrl,
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        productCount: cat._count.products,
        children: [],
        createdAt: cat.createdAt.toISOString(),
        updatedAt: cat.updatedAt.toISOString(),
      }
      nodeMap.set(node.id, node)
    })

    nodeMap.forEach((node) => {
      if (node.parentCategoryId && nodeMap.has(node.parentCategoryId)) {
        nodeMap.get(node.parentCategoryId)!.children!.push(node)
      } else {
        rootNodes.push(node)
      }
    })

    return rootNodes
  }
}

