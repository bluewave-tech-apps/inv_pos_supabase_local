import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  LifecycleService,
  LifecycleTransitionError,
  AntiSelfApprovalError,
  VariantCompletenessError,
} from '@/modules/products/services/lifecycle.service'
import { ProductsService } from '@/modules/products/services/products.service'

describe('Product Lifecycle Governance & Approval State Machine (User Story 2)', () => {
  let testCompanyId: bigint
  let authorEmployeeId: bigint
  let approverEmployeeId: bigint
  let testCategoryId: bigint
  let testUomId: bigint

  beforeAll(async () => {
    const branch = await prisma.branch.findFirst({ where: { isActive: true, company: { code: { not: 'TEST-ORG-CO' } } } })
    if (!branch) throw new Error('No branch found for test')
    testCompanyId = branch.companyId

    // Find or create test employees for SoD verification
    const employees = await prisma.employee.findMany({
      where: { primaryBranchId: branch.id },
      take: 2,
    })

    if (employees.length >= 2) {
      authorEmployeeId = employees[0].id
      approverEmployeeId = employees[1].id
    } else {
      const emp1 = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-TEST-${Date.now()}-1`,
          firstName: 'Creator',
          lastName: 'User',
          email: `creator.${Date.now()}@example.com`,
          primaryBranchId: branch.id,
          status: 'ACTIVE',
        },
      })
      const emp2 = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-TEST-${Date.now()}-2`,
          firstName: 'Approver',
          lastName: 'Manager',
          email: `approver.${Date.now()}@example.com`,
          primaryBranchId: branch.id,
          status: 'ACTIVE',
        },
      })
      authorEmployeeId = emp1.id
      approverEmployeeId = emp2.id
    }

    const cat = await prisma.productCategory.create({
      data: {
        companyId: testCompanyId,
        code: `CAT-LC-${Date.now()}`,
        name: 'Lifecycle Category',
      },
    })
    testCategoryId = cat.id

    const uom = await prisma.unitOfMeasure.findFirst({ where: { isActive: true } })
    if (!uom) throw new Error('No active UOM found')
    testUomId = uom.id
  })

  afterAll(async () => {
    await prisma.product.deleteMany({
      where: {
        companyId: testCompanyId,
        productCode: { startsWith: 'PRD-LC-' },
      },
    })
    await prisma.productCategory.deleteMany({
      where: { id: testCategoryId },
    })
  })

  it('should create product in DRAFT status', async () => {
    const product = await ProductsService.createProduct(testCompanyId, authorEmployeeId, {
      productCode: `PRD-LC-01-${Date.now()}`,
      name: 'Lifecycle Test Item 1',
      categoryId: testCategoryId.toString(),
      baseUomId: testUomId.toString(),
      primarySku: `SKU-LC-01-${Date.now()}`,
      productType: 'STOCKABLE',
      hasVariants: false,
    })

    expect(product.status).toBe('DRAFT')
  })

  it('should transition DRAFT -> PENDING_APPROVAL on submission', async () => {
    const product = await ProductsService.createProduct(testCompanyId, authorEmployeeId, {
      productCode: `PRD-LC-02-${Date.now()}`,
      name: 'Lifecycle Test Item 2',
      categoryId: testCategoryId.toString(),
      baseUomId: testUomId.toString(),
      primarySku: `SKU-LC-02-${Date.now()}`,
      productType: 'STOCKABLE',
      hasVariants: false,
    })

    const submitted = await LifecycleService.submitForApproval(testCompanyId, authorEmployeeId, {
      productId: product.id,
      notes: 'Ready for catalog review',
    })

    expect(submitted.status).toBe('PENDING_APPROVAL')
  })

  it('should block self-approval by the creator when anti-self-approval is enforced', async () => {
    const product = await ProductsService.createProduct(testCompanyId, authorEmployeeId, {
      productCode: `PRD-LC-03-${Date.now()}`,
      name: 'Lifecycle Test Item 3',
      categoryId: testCategoryId.toString(),
      baseUomId: testUomId.toString(),
      primarySku: `SKU-LC-03-${Date.now()}`,
      productType: 'STOCKABLE',
      hasVariants: false,
    })

    await LifecycleService.submitForApproval(testCompanyId, authorEmployeeId, {
      productId: product.id,
    })

    // Author attempts to approve their own product
    await expect(
      LifecycleService.approveProduct(testCompanyId, authorEmployeeId, {
        productId: product.id,
      })
    ).rejects.toThrow(AntiSelfApprovalError)

    // Author with allowSelfApproval: true (e.g. holding products.approval.bypass_sod or super_admin) succeeds
    const selfApproved = await LifecycleService.approveProduct(
      testCompanyId,
      authorEmployeeId,
      { productId: product.id, notes: 'Self-approved with bypass_sod privilege' },
      { allowSelfApproval: true }
    )
    expect(selfApproved.status).toBe('ACTIVE')
  })

  it('should permit approval by an authorized different employee', async () => {
    const product = await ProductsService.createProduct(testCompanyId, authorEmployeeId, {
      productCode: `PRD-LC-04-${Date.now()}`,
      name: 'Lifecycle Test Item 4',
      categoryId: testCategoryId.toString(),
      baseUomId: testUomId.toString(),
      primarySku: `SKU-LC-04-${Date.now()}`,
      productType: 'STOCKABLE',
      hasVariants: false,
    })

    await LifecycleService.submitForApproval(testCompanyId, authorEmployeeId, {
      productId: product.id,
    })

    const approved = await LifecycleService.approveProduct(
      testCompanyId,
      approverEmployeeId,
      { productId: product.id, notes: 'Catalog approved by manager' }
    )

    expect(approved.status).toBe('ACTIVE')
  })

  it('should block activation of a variant-enabled product with zero variants', async () => {
    const product = await ProductsService.createProduct(testCompanyId, authorEmployeeId, {
      productCode: `PRD-LC-05-${Date.now()}`,
      name: 'Variant Enabled Item Without Variants',
      categoryId: testCategoryId.toString(),
      baseUomId: testUomId.toString(),
      primarySku: `SKU-LC-05-${Date.now()}`,
      productType: 'STOCKABLE',
      hasVariants: true, // Enabled variants but none created!
    })

    await expect(
      LifecycleService.activateProduct(testCompanyId, authorEmployeeId, {
        productId: product.id,
      })
    ).rejects.toThrow(VariantCompletenessError)
  })

  it('should execute full state lifecycle: ACTIVE -> INACTIVE -> ARCHIVED', async () => {
    const product = await ProductsService.createProduct(testCompanyId, authorEmployeeId, {
      productCode: `PRD-LC-06-${Date.now()}`,
      name: 'Full Lifecycle Test Item',
      categoryId: testCategoryId.toString(),
      baseUomId: testUomId.toString(),
      primarySku: `SKU-LC-06-${Date.now()}`,
      productType: 'STOCKABLE',
      hasVariants: false,
    })

    // Direct activate
    await LifecycleService.activateProduct(testCompanyId, authorEmployeeId, {
      productId: product.id,
    })

    // Deactivate
    const deactivated = await LifecycleService.deactivateProduct(testCompanyId, authorEmployeeId, {
      productId: product.id,
      reason: 'Seasonal item discontinued',
    })
    expect(deactivated.status).toBe('INACTIVE')

    // Archive
    const archived = await LifecycleService.archiveProduct(testCompanyId, authorEmployeeId, {
      productId: product.id,
      reason: 'Permanently retiring product record',
    })
    expect(archived.status).toBe('ARCHIVED')

    // Cannot reactivate archived item
    await expect(
      LifecycleService.activateProduct(testCompanyId, authorEmployeeId, {
        productId: product.id,
      })
    ).rejects.toThrow(LifecycleTransitionError)
  })
})
