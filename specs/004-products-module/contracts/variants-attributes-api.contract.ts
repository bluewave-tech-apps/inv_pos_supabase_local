/**
 * Products Module API Contract — Attributes & Variant Matrix
 * Feature: 004-products-module
 * @module specs/004-products-module/contracts/variants-attributes-api.contract
 */

import { z } from 'zod'

// =============================================================================
// ATTRIBUTE SCHEMAS & TYPES
// =============================================================================

export const AttributeDisplayTypeEnum = z.enum([
  'SELECT',
  'COLOR_SWATCH',
  'RADIO',
  'BUTTON_GROUP',
])
export type AttributeDisplayType = z.infer<typeof AttributeDisplayTypeEnum>

export const CreateAttributeInputSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(100),
  nameAr: z.string().max(100).optional().nullable(),
  displayType: AttributeDisplayTypeEnum.default('BUTTON_GROUP'),
  values: z
    .array(
      z.object({
        code: z.string().min(1).max(40),
        value: z.string().min(1).max(100),
        valueAr: z.string().max(100).optional().nullable(),
        colorHex: z
          .string()
          .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid hex color (e.g. #FF0000)')
          .optional()
          .nullable(),
        sortOrder: z.number().int().default(0),
      })
    )
    .min(1, 'At least one attribute value is required'),
})
export type CreateAttributeInput = z.infer<typeof CreateAttributeInputSchema>

export interface AttributeValueDto {
  id: string
  attributeId: string
  code: string
  value: string
  valueAr?: string | null
  colorHex?: string | null
  sortOrder: number
  isActive: boolean
}

export interface AttributeDto {
  id: string
  companyId: string
  code: string
  name: string
  nameAr?: string | null
  displayType: AttributeDisplayType
  isActive: boolean
  values: AttributeValueDto[]
}

// =============================================================================
// VARIANT MATRIX & CRUD SCHEMAS
// =============================================================================

export const GenerateMatrixInputSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  selectedAttributeValueIds: z.array(z.string().regex(/^\d+$/)).min(1),
})
export type GenerateMatrixInput = z.infer<typeof GenerateMatrixInputSchema>

export interface MatrixCombinationPreviewDto {
  variantCode: string
  variantName: string
  suggestedSku: string
  attributeValueIds: string[]
  attributesSummary: { attributeName: string; value: string; colorHex?: string | null }[]
}

export const CreateVariantInputSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  variantCode: z.string().min(2).max(40),
  variantName: z.string().min(2).max(200),
  variantNameAr: z.string().max(200).optional().nullable(),
  sku: z.string().min(2).max(50),
  taxId: z.string().regex(/^\d+$/).optional().nullable(),
  baseUomId: z.string().regex(/^\d+$/).optional().nullable(),
  imageUrl: z.string().url().max(500).optional().nullable(),
  attributeValueIds: z.array(z.string().regex(/^\d+$/)).min(1),
  isActive: z.boolean().default(true),
})
export type CreateVariantInput = z.infer<typeof CreateVariantInputSchema>

export const BulkCreateVariantsInputSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  variants: z.array(
    z.object({
      variantCode: z.string().min(2).max(40),
      variantName: z.string().min(2).max(200),
      variantNameAr: z.string().max(200).optional().nullable(),
      sku: z.string().min(2).max(50),
      attributeValueIds: z.array(z.string().regex(/^\d+$/)).min(1),
    })
  ),
})
export type BulkCreateVariantsInput = z.infer<typeof BulkCreateVariantsInputSchema>

export interface ProductVariantDto {
  id: string
  productId: string
  companyId: string
  variantCode: string
  variantName: string
  variantNameAr?: string | null
  sku: string
  taxId?: string | null
  taxRate?: string | null
  baseUomId?: string | null
  baseUomName?: string | null
  imageUrl?: string | null
  isActive: boolean
  attributes: {
    attributeId: string
    attributeCode: string
    attributeName: string
    valueId: string
    valueCode: string
    value: string
    colorHex?: string | null
  }[]
  createdAt: string
  updatedAt: string
}

// =============================================================================
// SERVICE INTERFACE CONTRACT
// =============================================================================

export interface IVariantsAttributesApiService {
  /** Create standard attribute with values */
  createAttribute(input: CreateAttributeInput): Promise<AttributeDto>

  /** List all defined attributes and their allowable values */
  listAttributes(): Promise<AttributeDto[]>

  /** Generate permutation matrix combinations preview before creation */
  generateMatrixPreview(input: GenerateMatrixInput): Promise<MatrixCombinationPreviewDto[]>

  /** Bulk persist generated variant matrix combinations */
  bulkCreateVariants(input: BulkCreateVariantsInput): Promise<ProductVariantDto[]>

  /** Retrieve all variants for a parent product */
  getProductVariants(productId: string): Promise<ProductVariantDto[]>

  /** Toggle individual variant active state */
  toggleVariantStatus(variantId: string, isActive: boolean): Promise<ProductVariantDto>
}

