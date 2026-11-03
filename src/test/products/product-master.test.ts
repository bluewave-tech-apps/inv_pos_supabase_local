import { describe, it, expect } from 'vitest'
import {
  CreateProductInputSchema,
  UpdateProductInputSchema,
  ProductFilterSchema,
  ProductTypeEnum,
  ProductStatusEnum,
} from '@/modules/products/schemas/product.schema'
import {
  CreateCategoryInputSchema,
  UpdateCategoryInputSchema,
} from '@/modules/products/schemas/category.schema'
import {
  CreateBrandInputSchema,
  UpdateBrandInputSchema,
} from '@/modules/products/schemas/brand.schema'

describe('Product Master Validation Schemas (User Story 1)', () => {
  it('should validate a valid simple product creation input', () => {
    const input = {
      productCode: 'PRD-ESP-01',
      name: 'Espresso Whole Beans 1kg',
      nameAr: 'حبوب قهوة إسبريسو 1 كجم',
      description: 'Single origin premium coffee beans',
      categoryId: '1',
      brandId: '2',
      productType: 'STOCKABLE',
      hasVariants: false,
      baseUomId: '10',
      defaultTaxId: '5',
      primarySku: 'SKU-ESP-1KG',
      isFragile: false,
      requiresRefrigeration: false,
      trackExpiration: true,
      trackBatchLot: true,
      trackSerialNumber: false,
    }

    const parsed = CreateProductInputSchema.parse(input)
    expect(parsed.productCode).toBe('PRD-ESP-01')
    expect(parsed.productType).toBe('STOCKABLE')
    expect(parsed.hasVariants).toBe(false)
  })

  it('should reject invalid product code and missing primary SKU', () => {
    const invalidInput = {
      productCode: 'P', // Too short
      name: 'Invalid Product',
      categoryId: '1',
      baseUomId: '10',
      primarySku: '', // Empty
    }

    expect(() => CreateProductInputSchema.parse(invalidInput)).toThrow()
  })

  it('should validate all supported product types', () => {
    const types = ['STOCKABLE', 'CONSUMABLE', 'SERVICE', 'DIGITAL', 'BUNDLE', 'KIT'] as const
    types.forEach((type) => {
      expect(ProductTypeEnum.parse(type)).toBe(type)
    })
  })

  it('should validate all supported product statuses', () => {
    const statuses = [
      'DRAFT',
      'PENDING_APPROVAL',
      'ACTIVE',
      'INACTIVE',
      'ARCHIVED',
      'REJECTED',
    ] as const
    statuses.forEach((status) => {
      expect(ProductStatusEnum.parse(status)).toBe(status)
    })
  })

  it('should validate category creation input and defaults', () => {
    const categoryInput = {
      code: 'CAT-BEV',
      name: 'Beverages',
      nameAr: 'مشروبات',
    }

    const parsed = CreateCategoryInputSchema.parse(categoryInput)
    expect(parsed.code).toBe('CAT-BEV')
    expect(parsed.sortOrder).toBe(0)
    expect(parsed.isActive).toBe(true)
  })

  it('should validate brand creation input', () => {
    const brandInput = {
      code: 'BRD-NESPRESSO',
      name: 'Nespresso',
      website: 'https://www.nespresso.com',
    }

    const parsed = CreateBrandInputSchema.parse(brandInput)
    expect(parsed.code).toBe('BRD-NESPRESSO')
    expect(parsed.isActive).toBe(true)
  })

  it('should validate product filter defaults and pagination boundaries', () => {
    const parsed = ProductFilterSchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(50)
    expect(parsed.sortBy).toBe('createdAt')
    expect(parsed.sortOrder).toBe('desc')
  })
})

