import { z } from 'zod'

export const AttributeDisplayTypeEnum = z.enum([
  'SELECT',
  'COLOR_SWATCH',
  'RADIO',
  'BUTTON_GROUP',
])
export type AttributeDisplayType = z.infer<typeof AttributeDisplayTypeEnum>

export const CreateAttributeValueInputSchema = z.object({
  code: z.string().trim().min(1, 'Value code is required').max(40),
  value: z.string().trim().min(1, 'Display value is required').max(100),
  valueAr: z.string().trim().max(100).optional().nullable(),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid 6-character hex color (e.g. #FF0000)')
    .optional()
    .nullable(),
  sortOrder: z.number().int().default(0),
})
export type CreateAttributeValueInput = z.infer<typeof CreateAttributeValueInputSchema>

export const CreateAttributeInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Attribute code must be at least 2 characters')
    .max(40)
    .regex(/^[A-Z0-9_-]+$/i, 'Code can only contain letters, numbers, hyphens, and underscores'),
  name: z.string().trim().min(2, 'Attribute name must be at least 2 characters').max(100),
  nameAr: z.string().trim().max(100).optional().nullable(),
  displayType: AttributeDisplayTypeEnum.default('BUTTON_GROUP'),
  uomCategoryId: z.number().int().optional().nullable(),
  values: z
    .array(CreateAttributeValueInputSchema)
    .min(1, 'At least one attribute value is required'),
})
export type CreateAttributeInput = z.infer<typeof CreateAttributeInputSchema>

export const UpdateAttributeInputSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Invalid attribute ID'),
  name: z.string().trim().min(2).max(100).optional(),
  nameAr: z.string().trim().max(100).optional().nullable(),
  displayType: AttributeDisplayTypeEnum.optional(),
  uomCategoryId: z.number().int().optional().nullable(),
  isActive: z.boolean().optional(),
  values: z.array(CreateAttributeValueInputSchema).optional(),
})
export type UpdateAttributeInput = z.infer<typeof UpdateAttributeInputSchema>

export const DeleteAttributeInputSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Invalid attribute ID'),
})
export type DeleteAttributeInput = z.infer<typeof DeleteAttributeInputSchema>

export const ConfigureProductAttributesSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  configuredAttributes: z.array(
    z.object({
      attributeId: z.string().regex(/^\d+$/),
      sortOrder: z.number().int().default(0),
      attributeValueIds: z.array(z.string().regex(/^\d+$/)),
    })
  ),
})
export type ConfigureProductAttributes = z.infer<typeof ConfigureProductAttributesSchema>

export const GenerateMatrixInputSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid product ID'),
  selectedAttributeValueIds: z
    .array(z.string().regex(/^\d+$/))
    .min(1, 'Select at least one attribute value to generate combinations'),
})
export type GenerateMatrixInput = z.infer<typeof GenerateMatrixInputSchema>

export const CreateVariantInputSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  variantCode: z.string().trim().min(2).max(40),
  variantName: z.string().trim().min(2).max(200),
  variantNameAr: z.string().trim().max(200).optional().nullable(),
  sku: z.string().trim().min(2).max(50),
  taxId: z.string().regex(/^\d+$/).optional().nullable(),
  baseUomId: z.string().regex(/^\d+$/).optional().nullable(),
  imageUrl: z.string().url().max(500).optional().nullable(),
  attributeValueIds: z.array(z.string().regex(/^\d+$/)).min(1),
  isActive: z.boolean().default(true),
})
export type CreateVariantInput = z.infer<typeof CreateVariantInputSchema>

export const BulkCreateVariantsInputSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  variants: z
    .array(
      z.object({
        variantCode: z.string().trim().min(2).max(40),
        variantName: z.string().trim().min(2).max(200),
        variantNameAr: z.string().trim().max(200).optional().nullable(),
        sku: z.string().trim().min(2).max(50),
        attributeValueIds: z.array(z.string().regex(/^\d+$/)).min(1),
      })
    )
    .min(1, 'At least one variant must be specified'),
})
export type BulkCreateVariantsInput = z.infer<typeof BulkCreateVariantsInputSchema>

export const ToggleVariantStatusInputSchema = z.object({
  variantId: z.string().regex(/^\d+$/, 'Invalid variant ID'),
  isActive: z.boolean(),
})
export type ToggleVariantStatusInput = z.infer<typeof ToggleVariantStatusInputSchema>

