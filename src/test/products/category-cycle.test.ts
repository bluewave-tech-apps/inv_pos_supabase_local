import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  CategoriesService,
  CategoryCycleError,
  CategoryDeleteConstraintError,
} from '@/modules/products/services/categories.service'

describe('Hierarchical Category Cycle & Deletion Guard (User Story 1)', () => {
  let testCompanyId: bigint

  beforeAll(async () => {
    // Find or create test company
    const company = await prisma.company.findFirst()
    if (!company) {
      throw new Error('No company found for test')
    }
    testCompanyId = company.id
  })

  afterAll(async () => {
    // Clean up created test categories
    await prisma.productCategory.deleteMany({
      where: {
        companyId: testCompanyId,
        code: { startsWith: 'TEST-CYCLE-' },
      },
    })
  })

  it('should create a multi-tier category hierarchy (Root -> Child -> SubChild)', async () => {
    const root = await CategoriesService.createCategory(testCompanyId, {
      code: 'TEST-CYCLE-ROOT',
      name: 'Root Category',
    })
    expect(root.id).toBeDefined()
    expect(root.parentCategoryId).toBeNull()

    const child = await CategoriesService.createCategory(testCompanyId, {
      code: 'TEST-CYCLE-CHILD',
      name: 'Child Category',
      parentCategoryId: root.id,
    })
    expect(child.parentCategoryId).toBe(root.id)

    const subChild = await CategoriesService.createCategory(testCompanyId, {
      code: 'TEST-CYCLE-SUB',
      name: 'Sub Child Category',
      parentCategoryId: child.id,
    })
    expect(subChild.parentCategoryId).toBe(child.id)
  })

  it('should prevent category from setting itself as its own parent', async () => {
    const cat = await CategoriesService.createCategory(testCompanyId, {
      code: 'TEST-CYCLE-SELF',
      name: 'Self Parent Category',
    })

    await expect(
      CategoriesService.updateCategory(testCompanyId, {
        id: cat.id,
        parentCategoryId: cat.id,
      })
    ).rejects.toThrow(CategoryCycleError)
  })

  it('should prevent circular loop where root parent is set to its own descendant', async () => {
    const root = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: testCompanyId, code: 'TEST-CYCLE-ROOT' },
    })
    const subChild = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: testCompanyId, code: 'TEST-CYCLE-SUB' },
    })

    // Setting root's parent to subChild creates a loop
    await expect(
      CategoriesService.updateCategory(testCompanyId, {
        id: root.id.toString(),
        parentCategoryId: subChild.id.toString(),
      })
    ).rejects.toThrow(CategoryCycleError)
  })

  it('should prevent deleting a category with active subcategories', async () => {
    const root = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: testCompanyId, code: 'TEST-CYCLE-ROOT' },
    })

    await expect(
      CategoriesService.deleteCategory(testCompanyId, root.id.toString())
    ).rejects.toThrow(CategoryDeleteConstraintError)
  })
})

