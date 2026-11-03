import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { ProductsService } from '@/modules/products/services/products.service'
import { LifecycleService, AntiSelfApprovalError } from '@/modules/products/services/lifecycle.service'
import { VariantsService } from '@/modules/products/services/variants.service'
import { SkuGovernanceService, SkuCollisionError } from '@/modules/products/services/sku-governance.service'
import { BarcodesService } from '@/modules/products/services/barcodes.service'
import { UnitConversionsService } from '@/modules/products/services/unit-conversions.service'

describe('Products Module Full E2E Lifecycle & Operations (T071)', () => {
  let companyId: bigint
  let creatorEmpId: bigint
  let approverEmpId: bigint
  let categoryId: bigint
  let baseUomId: bigint
  let cartonUomId: bigint
  let productId: string
  let initialSku: string

  beforeAll(async () => {
    const branch = await prisma.branch.findFirst({ where: { isActive: true, company: { code: { not: 'TEST-ORG-CO' } } } })
    if (!branch) throw new Error('No branch found for E2E test')
    companyId = branch.companyId

    // Employees for Anti-Self-Approval
    const employees = await prisma.employee.findMany({
      where: { primaryBranchId: branch.id },
      take: 2,
    })
    if (employees.length >= 2) {
      creatorEmpId = employees[0].id
      approverEmpId = employees[1].id
    } else {
      const e1 = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-E2E-1-${Date.now()}`,
          firstName: 'Alice',
          lastName: 'Creator',
          email: `alice.${Date.now()}@example.com`,
          primaryBranchId: branch.id,
          status: 'ACTIVE',
        },
      })
      const e2 = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-E2E-2-${Date.now()}`,
          firstName: 'Bob',
          lastName: 'Manager',
          email: `bob.${Date.now()}@example.com`,
          primaryBranchId: branch.id,
          status: 'ACTIVE',
        },
      })
      creatorEmpId = e1.id
      approverEmpId = e2.id
    }

    const cat = await prisma.productCategory.create({
      data: {
        companyId,
        code: `CAT-E2E-${Date.now()}`,
        name: 'E2E Master Category',
      },
    })
    categoryId = cat.id

    const uoms = await prisma.unitOfMeasure.findMany({ where: { isActive: true }, take: 2 })
    if (uoms.length >= 2) {
      baseUomId = uoms[0].id
      cartonUomId = uoms[1].id
    } else {
      let unitCat = await prisma.unitCategory.findFirst()
      if (!unitCat) {
        unitCat = await prisma.unitCategory.create({ data: { code: 'COUNT', name: 'Count' } })
      }
      const u1 = await prisma.unitOfMeasure.create({
        data: { categoryId: unitCat.id, code: `U1-${Date.now()}`, name: 'Piece', factorToBase: 1 },
      })
      const u2 = await prisma.unitOfMeasure.create({
        data: { categoryId: unitCat.id, code: `U2-${Date.now()}`, name: 'Carton', factorToBase: 12 },
      })
      baseUomId = u1.id
      cartonUomId = u2.id
    }
  })

  afterAll(async () => {
    if (productId) {
      await prisma.productBarcode.deleteMany({ where: { productId: BigInt(productId) } })
      await prisma.productUnitConversion.deleteMany({ where: { productId: BigInt(productId) } })
      await prisma.productSkuHistory.deleteMany({ where: { productId: BigInt(productId) } })
      await prisma.productApprovalHistory.deleteMany({ where: { productId: BigInt(productId) } })
      await prisma.productVariantAttributeValue.deleteMany({
        where: { variant: { productId: BigInt(productId) } },
      })
      await prisma.productVariant.deleteMany({ where: { productId: BigInt(productId) } })
      await prisma.product.deleteMany({ where: { id: BigInt(productId) } })
    }
    if (categoryId) {
      await prisma.productCategory.deleteMany({ where: { id: categoryId } })
    }
  })

  it('Step 1: Create master product in DRAFT state', async () => {
    initialSku = `SKU-E2E-ROOT-${Date.now()}`
    const product = await ProductsService.createProduct(companyId, creatorEmpId, {
      productCode: `PRD-E2E-${Date.now()}`,
      name: 'Premium Espresso Beans',
      categoryId: categoryId.toString(),
      baseUomId: baseUomId.toString(),
      primarySku: initialSku,
      productType: 'STOCKABLE',
      hasVariants: true,
      requiresRefrigeration: false,
    })

    expect(product.id).toBeDefined()
    expect(product.status).toBe('DRAFT')
    productId = product.id
  })

  it('Step 2: Add packaging unit conversion (Carton -> Piece)', async () => {
    const conversion = await UnitConversionsService.addUnitConversion(companyId, {
      productId,
      fromUomId: cartonUomId.toString(),
      toUomId: baseUomId.toString(),
      conversionFactor: '12.000000000000',
    })

    expect(conversion.conversionFactor).toBe('12')

    // Test conversion calculation
    const calc = await UnitConversionsService.calculateBaseQuantity(companyId, {
      productId,
      fromUomId: cartonUomId.toString(),
      quantity: '5.000000000000',
    })
    expect(calc.baseQuantity).toBe('60.000000000000')
  })

  it('Step 3: Define attributes and generate permutation matrix', async () => {
    const sizeAttr = await VariantsService.createAttribute(companyId, {
      code: `SZ-E2E-${Date.now()}`,
      name: 'Roast Size',
      displayType: 'BUTTON_GROUP',
      values: [
        { code: '250G', value: '250 grams', sortOrder: 1 },
        { code: '1KG', value: '1 kilogram', sortOrder: 2 },
      ],
    })

    const preview = await VariantsService.generateMatrixPreview(companyId, {
      productId,
      selectedAttributeValueIds: sizeAttr.values.map((v) => v.id),
    })

    expect(preview).toHaveLength(2)

    const createdVariants = await VariantsService.bulkCreateVariants(companyId, {
      productId,
      variants: preview.map((p) => ({
        variantCode: p.variantCode,
        variantName: p.variantName,
        sku: p.suggestedSku,
        attributeValueIds: p.attributeValueIds,
      })),
    })

    expect(createdVariants).toHaveLength(2)
  })

  it('Step 4: Register scannable barcode and resolve via scanner (< 200ms)', async () => {
    const barcodeCode = `7891234${Date.now().toString().slice(-6)}`

    const barcode = await BarcodesService.addBarcode(companyId, {
      productId,
      barcode: barcodeCode,
      barcodeType: 'EAN13',
      isPrimary: true,
    })

    expect(barcode.isPrimary).toBe(true)

    const startTime = performance.now()
    const resolved = await BarcodesService.resolveBarcode(companyId, barcodeCode)
    const duration = performance.now() - startTime

    expect(resolved.matched).toBe(true)
    expect(resolved.productId).toBe(productId)
    expect(duration).toBeLessThan(200)
  })

  it('Step 5: Change SKU, verify immutable history, and block retired SKU reuse', async () => {
    const newSku = `SKU-E2E-UPDATED-${Date.now()}`
    const result = await SkuGovernanceService.changeSku(companyId, creatorEmpId, {
      productId,
      newSku,
      changeReason: 'Package barcode realignment',
    })

    expect(result.success).toBe(true)
    expect(result.newSku).toBe(newSku)

    // Cannot reissue old initialSku
    await expect(
      SkuGovernanceService.changeSku(companyId, creatorEmpId, {
        productId,
        newSku: initialSku,
        changeReason: 'Attempting to reuse initial retired SKU',
      })
    ).rejects.toThrow(SkuCollisionError)
  })

  it('Step 6: Submit for approval and enforce Anti-Self-Approval', async () => {
    await LifecycleService.submitForApproval(companyId, creatorEmpId, {
      productId,
      notes: 'Ready for manager review',
    })

    // Creator self-approval must fail
    await expect(
      LifecycleService.approveProduct(companyId, creatorEmpId, {
        productId,
        notes: 'Self approval attempt',
      })
    ).rejects.toThrow(AntiSelfApprovalError)

    // Manager approval succeeds
    const approved = await LifecycleService.approveProduct(companyId, approverEmpId, {
      productId,
      notes: 'Approved by authorized manager',
    })

    expect(approved.status).toBe('ACTIVE')
  })

  it('Step 7: Lifecycle transition ACTIVE -> INACTIVE -> ARCHIVED', async () => {
    const deactivated = await LifecycleService.deactivateProduct(companyId, approverEmpId, {
      productId,
      reason: 'Temporarily out of season',
    })
    expect(deactivated.status).toBe('INACTIVE')

    const archived = await LifecycleService.archiveProduct(companyId, approverEmpId, {
      productId,
      reason: 'Product discontinued permanently',
    })
    expect(archived.status).toBe('ARCHIVED')
  })
})
